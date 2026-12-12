import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { getSession } from "@/lib/session"
import {
  MEMBER_COLUMNS,
  excessMembers,
  forbidden,
  getOwnerCompanyId,
  getTeamLimit,
  logCompanyActivity,
  seatHolders,
  toClientMember,
  type CompanyMemberRow,
} from "@/lib/teamServer"

// Багц багассаны дараа (ж: Премиум → Стандарт) эзэн зөвшөөрөхөд хязгаараас хэтэрсэн,
// хамгийн сүүлд нэмсэн гишүүдийг идэвхгүй (disabled) болгоно. Тэд дараагийн хүсэлтээс нэвтрэх эрхээ алдана.
// Том багцад шилжсэний дараа эзэн тэднийг дахин идэвхжүүлж болно.
export async function POST(req: Request) {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()

    const body = await req.json().catch(() => null)
    const confirmedIds: string[] = Array.isArray(body?.ids) ? body.ids.filter((x: unknown) => typeof x === "string") : []

    const [{ data, error }, limit] = await Promise.all([
      supabase.from("mt_company_member").select(MEMBER_COLUMNS).eq("company_id", companyId),
      getTeamLimit(companyId),
    ])
    if (error) throw error
    const rows = data as CompanyMemberRow[]
    const excess = excessMembers(rows, limit.extra)
    if (excess.length === 0) {
      return NextResponse.json({ members: rows.map(toClientMember), disabled: [] })
    }

    // Эзний харсан жагсаалт одоогийнхтой таарахгүй бол (хооронд нь өөрчлөгдсөн) дахин баталгаажуулуулна
    const ids = excess.map((r) => r.id)
    if (ids.length !== confirmedIds.length || ids.some((id) => !confirmedIds.includes(id))) {
      return NextResponse.json(
        { error: "Багийн жагсаалт өөрчлөгдсөн байна. Хуудсаа шинэчлээд дахин оролдоно уу.", code: "STALE" },
        { status: 409 }
      )
    }

    const { error: updateError } = await supabase
      .from("mt_company_member")
      .update({ status: "disabled", updated_at: new Date().toISOString() })
      .eq("company_id", companyId)
      .in("id", ids)
    if (updateError) throw updateError

    await supabase.from("mt_company").update({ team_over_limit_since: null }).eq("id", companyId)
    await logCompanyActivity(await getSession(), "team.update", null, { disabled: ids.length, reason: "plan_limit" })

    const updated = rows.map((r) => (ids.includes(r.id) ? { ...r, status: "disabled" as const } : r))
    return NextResponse.json({
      members: updated.map(toClientMember),
      disabled: ids,
      limit: { ...limit, used: seatHolders(updated).length },
    })
  } catch (err) {
    console.error("TEAM_ENFORCE_LIMIT_ERROR:", err)
    return NextResponse.json({ error: "Гишүүдийг идэвхгүй болгож чадсангүй." }, { status: 500 })
  }
}
