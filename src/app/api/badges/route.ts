import { NextResponse } from "next/server"
import { getSession } from "@/lib/session"
import { supabase } from "@/lib/supabase"
import { countBadges } from "@/lib/contractBadges"

export const revalidate = 0

const UUID_RE = /^[0-9a-f-]{36}$/i

// Профайл дээрх badge-ууд (нэвтэрсэн хэрэглэгч бүр харна)
//   ?type=staff&id=<staff_id|me>     — ажил олгогчдоос авсан badge
//   ?type=company&id=<company_id|me> — ажилтнуудаас авсан badge
export async function GET(request: Request) {
  try {
    const session = await getSession()
    if (!session?.userId) return NextResponse.json({ error: "Хандах эрхгүй байна" }, { status: 401 })

    const { searchParams } = new URL(request.url)
    const type = searchParams.get("type")
    if (type !== "staff" && type !== "company") return NextResponse.json({ error: "Төрөл буруу байна." }, { status: 400 })

    let id = searchParams.get("id") ?? ""
    if (id === "me") {
      if (session.role !== type) return NextResponse.json({ error: "Хандах эрхгүй байна" }, { status: 403 })
      id = session.userId
    }
    if (!UUID_RE.test(id)) return NextResponse.json({ error: "ID буруу байна." }, { status: 400 })

    // Системийн badge (жишээ нь "Анхны алхам") эхэнд, дараа нь гэрээний badge
    const giver = type === "staff" ? "company" : "staff"
    const ownerColumn = type === "staff" ? "staff_id" : "company_id"
    const [contractRes, systemRes] = await Promise.all([
      supabase.from("mt_contract_badge").select("badge").eq(ownerColumn, id).eq("giver_role", giver).limit(5000),
      supabase.from("mt_system_badge").select("badge").eq(ownerColumn, id).order("created_at").limit(50),
    ])
    if (contractRes.error) throw new Error(contractRes.error.message)
    if (systemRes.error) throw new Error(systemRes.error.message)

    const badges = [...countBadges(systemRes.data ?? [], "system"), ...countBadges(contractRes.data ?? [], giver)]
    return NextResponse.json({ badges, total: badges.reduce((sum, b) => sum + b.count, 0) })
  } catch (error) {
    console.error("Get profile badges error:", error)
    return NextResponse.json({ error: "Серверт алдаа гарлаа." }, { status: 500 })
  }
}
