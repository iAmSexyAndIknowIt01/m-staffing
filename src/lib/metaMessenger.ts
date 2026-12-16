import { createHmac, timingSafeEqual } from "node:crypto"

// Meta (Facebook Messenger, Instagram) webhook-ийн туслах функцууд.

export type MetaPlatform = "messenger" | "instagram"

export interface IncomingMessage {
  platform: MetaPlatform
  senderId: string
  // Давхардлыг шүүх Meta-ийн мессежийн ID (дахин илгээсэн webhook-ийг алгасна)
  mid: string
  // Текстгүй (зураг, стикер г.м.) бол null
  text: string | null
}

// Meta webhook-ийн гарын үсгийг (X-Hub-Signature-256) шалгана
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex")
  const given = header.slice("sha256=".length)
  if (given.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(given, "utf8"), Buffer.from(expected, "utf8"))
}

type RawMessaging = {
  sender?: { id?: string }
  message?: { mid?: string; text?: string; is_echo?: boolean; attachments?: unknown[] }
}

type RawPayload = {
  object?: string
  entry?: { messaging?: RawMessaging[] }[]
}

// Webhook-ийн биеэс хэрэглэгчийн ирүүлсэн мессежүүдийг гаргана.
// Өөрсдийн илгээсэн (echo), уншсан/хүргэгдсэн гэх мэт үйл явдлыг алгасна.
export function parseIncoming(payload: unknown): IncomingMessage[] {
  const body = payload as RawPayload
  const platform: MetaPlatform | null =
    body?.object === "page" ? "messenger" : body?.object === "instagram" ? "instagram" : null
  if (!platform || !Array.isArray(body.entry)) return []

  const out: IncomingMessage[] = []
  for (const entry of body.entry) {
    for (const event of entry?.messaging ?? []) {
      const msg = event?.message
      const senderId = event?.sender?.id
      if (!msg || msg.is_echo || !senderId || !msg.mid) continue
      const text = typeof msg.text === "string" && msg.text.trim() ? msg.text.trim() : null
      out.push({ platform, senderId, mid: msg.mid, text })
    }
  }
  return out
}

// Messenger 2000, Instagram 1000 тэмдэгтээс урт мессежийг хүлээж авдаггүй
export const MESSAGE_LIMIT: Record<MetaPlatform, number> = { messenger: 2000, instagram: 1000 }

// Урт хариултыг мөр, өгүүлбэрийн заагаар хуваана
export function splitMessage(text: string, limit: number): string[] {
  const parts: string[] = []
  let rest = text.trim()
  while (rest.length > limit) {
    const window = rest.slice(0, limit)
    let cut = Math.max(window.lastIndexOf("\n"), window.lastIndexOf(". "))
    if (cut < limit / 2) cut = window.lastIndexOf(" ")
    if (cut < limit / 2) cut = limit - 1
    parts.push(rest.slice(0, cut + 1).trim())
    rest = rest.slice(cut + 1).trim()
  }
  if (rest) parts.push(rest)
  return parts
}

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || "v23.0"

async function callSendApi(body: Record<string, unknown>): Promise<void> {
  const token = process.env.META_PAGE_ACCESS_TOKEN
  if (!token) throw new Error("META_PAGE_ACCESS_TOKEN тохируулаагүй байна")

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/me/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    throw new Error(`META_SEND_FAILED ${res.status}: ${(await res.text()).slice(0, 300)}`)
  }
}

// "Бичиж байна..." тэмдэг — алдаа гарвал хариултад нөлөөлөхгүй
export async function sendTyping(recipientId: string): Promise<void> {
  try {
    await callSendApi({ recipient: { id: recipientId }, sender_action: "typing_on" })
  } catch {
    // ач холбогдолгүй
  }
}

export async function sendText(platform: MetaPlatform, recipientId: string, text: string): Promise<void> {
  for (const part of splitMessage(text, MESSAGE_LIMIT[platform])) {
    await callSendApi({ recipient: { id: recipientId }, messaging_type: "RESPONSE", message: { text: part } })
  }
}
