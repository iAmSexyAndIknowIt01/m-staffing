import { after, NextResponse, type NextRequest } from "next/server"
import { supabase } from "@/lib/supabase"
import { FALLBACK_REPLY, generateReply, type ChatTurn } from "@/lib/metaChatbot"
import { parseIncoming, sendText, sendTyping, verifySignature, type IncomingMessage } from "@/lib/metaMessenger"

// Facebook Messenger, Instagram DM-ийн webhook.
// GET  — Meta-ийн webhook баталгаажуулалт (hub.challenge)
// POST — ирсэн мессежид AI туслахаар хариулна

// Claude-д дамжуулах өмнөх мессежийн дээд тоо (зардал, хурд)
const HISTORY_LIMIT = 12
// Нэг мессежийн урт — урт текстийг таслана
const MAX_INPUT_CHARS = 2000

const NON_TEXT_REPLY =
  "Одоогоор зөвхөн текст мессежид хариулах боломжтой. Асуултаа бичээд илгээгээрэй 🙂"

export const maxDuration = 60

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams
  const verifyToken = process.env.META_VERIFY_TOKEN
  if (
    verifyToken &&
    params.get("hub.mode") === "subscribe" &&
    params.get("hub.verify_token") === verifyToken
  ) {
    return new NextResponse(params.get("hub.challenge") ?? "", { status: 200 })
  }
  return new NextResponse("Forbidden", { status: 403 })
}

export async function POST(req: NextRequest) {
  const appSecret = process.env.META_APP_SECRET
  if (!appSecret) {
    console.error("META_APP_SECRET тохируулаагүй байна")
    return new NextResponse("Not configured", { status: 503 })
  }

  const rawBody = await req.text()
  if (!verifySignature(rawBody, req.headers.get("x-hub-signature-256"), appSecret)) {
    return new NextResponse("Invalid signature", { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return new NextResponse("Bad request", { status: 400 })
  }

  const messages = parseIncoming(payload)

  // Meta 20 секундэд хариу хүлээдэг — 200-г шууд буцааж, хариултыг дараа нь илгээнэ
  if (messages.length > 0) {
    after(async () => {
      for (const message of messages) {
        try {
          await handleMessage(message)
        } catch (error) {
          console.error("META_WEBHOOK_HANDLE_ERROR", error)
        }
      }
    })
  }

  return NextResponse.json({ ok: true })
}

async function handleMessage(message: IncomingMessage): Promise<void> {
  const { platform, senderId, mid } = message

  if (!message.text) {
    await sendText(platform, senderId, NON_TEXT_REPLY)
    return
  }

  const text = message.text.slice(0, MAX_INPUT_CHARS)

  // mid давхцвал (Meta дахин илгээсэн) — аль хэдийн хариулсан тул алгасна
  const { error: insertError } = await supabase
    .from("meta_chat_messages")
    .insert({ platform, sender_id: senderId, role: "user", content: text, mid })
  if (insertError) {
    if (insertError.code === "23505") return
    console.error("META_CHAT_SAVE_ERROR", insertError)
  }

  await sendTyping(senderId)

  const history = await loadHistory(platform, senderId, text)
  const reply = await generateReply(history)

  await sendText(platform, senderId, reply)

  if (reply !== FALLBACK_REPLY) {
    const { error } = await supabase
      .from("meta_chat_messages")
      .insert({ platform, sender_id: senderId, role: "assistant", content: reply })
    if (error) console.error("META_CHAT_SAVE_ERROR", error)
  }
}

// Сүүлийн мессежүүдийг Claude-ын шаардлагад нийцүүлж (хэрэглэгчээр эхэлж, дуусна) буцаана
async function loadHistory(platform: string, senderId: string, currentText: string): Promise<ChatTurn[]> {
  const { data, error } = await supabase
    .from("meta_chat_messages")
    .select("role, content")
    .eq("platform", platform)
    .eq("sender_id", senderId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT)

  if (error || !data?.length) {
    if (error) console.error("META_CHAT_HISTORY_ERROR", error)
    return [{ role: "user", content: currentText }]
  }

  const turns = (data as ChatTurn[]).reverse()
  // Эхний мессеж хэрэглэгчийнх байх ёстой
  while (turns.length && turns[0].role !== "user") turns.shift()
  // Сүүлийн мессеж нь одоогийн асуулт байх ёстой (хадгалалт амжилтгүй болсон тохиолдолд нэмнэ)
  const last = turns[turns.length - 1]
  if (!last || last.role !== "user" || last.content !== currentText) {
    turns.push({ role: "user", content: currentText })
  }
  return turns
}
