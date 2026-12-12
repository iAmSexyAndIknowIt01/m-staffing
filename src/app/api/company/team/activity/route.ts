import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { forbidden, getOwnerCompanyId } from "@/lib/teamServer"

// Компанийн нэрийн өмнөөс хийсэн сүүлийн үйлдлүүд (зөвхөн эзэн): хэн, юу, хэзээ
export async function GET(req: Request) {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()

    const url = new URL(req.url)
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit")) || 30))

    const [{ data, error }, { data: members }] = await Promise.all([
      supabase
        .from("mt_company_activity")
        .select("id, member_user_id, actor_email, action, target_id, details, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(limit),
      supabase.from("mt_company_member").select("user_id, full_name").eq("company_id", companyId),
    ])
    if (error) throw error

    const names = new Map((members ?? []).map((m) => [m.user_id, m.full_name]))
    return NextResponse.json({
      items: (data ?? []).map((a) => {
        const { by_member: byMember, ...details } = (a.details ?? {}) as Record<string, unknown>
        // Гишүүнийг хасахад member_user_id null болдог тул by_member-ээр давхар шалгана
        const isOwner = !a.member_user_id && !byMember
        return {
          id: a.id,
          // Багаас хасагдсан гишүүн нэрээр олдохгүй бол имэйлээр нь харуулна
          actor: isOwner ? "Админ" : (a.member_user_id && names.get(a.member_user_id)) || a.actor_email,
          actorEmail: a.actor_email,
          isOwner,
          action: a.action,
          targetId: a.target_id,
          details,
          createdAt: a.created_at,
        }
      }),
    })
  } catch (err) {
    console.error("TEAM_ACTIVITY_ERROR:", err)
    return NextResponse.json({ error: "Үйлдлийн түүхийг ачаалж чадсангүй." }, { status: 500 })
  }
}
