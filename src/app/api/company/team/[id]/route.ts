import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { getAppOrigin } from "@/lib/url"
import { hasAnyPermission, normalizePermissions } from "@/lib/teamPermissions"
import { getSession, isAdminEmail } from "@/lib/session"
import { isRateLimited, recordRateEvent } from "@/lib/rateLimit"
import {
  MEMBER_COLUMNS,
  INVITES_PER_COMPANY_PER_DAY,
  INVITES_PER_EMAIL_PER_DAY,
  INVITE_TTL_DAYS,
  deleteAuthUserIfOrphan,
  logCompanyActivity,
  cleanName,
  forbidden,
  generateTempPassword,
  getTeamLimit,
  seatHolders,
  seatLimitMessage,
  getCompanyName,
  getOwnerCompanyId,
  loginUrl,
  sendInviteEmail,
  tempPasswordExpiry,
  toClientMember,
  type CompanyMemberRow,
} from "@/lib/teamServer"

type Params = { params: Promise<{ id: string }> }

const notFound = () => NextResponse.json({ error: "Гишүүн олдсонгүй." }, { status: 404 })

async function loadMember(companyId: string, id: string): Promise<CompanyMemberRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data, error } = await supabase
    .from("mt_company_member")
    .select(MEMBER_COLUMNS)
    .eq("id", id)
    .eq("company_id", companyId)
    .maybeSingle()
  if (error) throw error
  return (data as CompanyMemberRow | null) ?? null
}

// Эрх, нэр, төлөв (идэвхтэй ↔ түр хаасан) өөрчлөх
export async function PATCH(req: Request, { params }: Params) {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()
    const { id } = await params
    const member = await loadMember(companyId, id)
    if (!member) return notFound()

    const body = await req.json().catch(() => null)
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() }

    if (body && "permissions" in body) {
      const permissions = normalizePermissions(body.permissions)
      if (!hasAnyPermission(permissions)) {
        return NextResponse.json({ error: "Дор хаяж нэг модулийн эрх сонгоно уу." }, { status: 400 })
      }
      update.permissions = permissions
    }
    if (body && "fullName" in body) update.full_name = cleanName(body.fullName)
    if (body && "status" in body) {
      if (body.status !== "active" && body.status !== "disabled") {
        return NextResponse.json({ error: "Төлөв буруу байна." }, { status: 400 })
      }
      if (body.status === "active" && member.status !== "disabled") {
        return NextResponse.json({ error: "Гишүүн аль хэдийн идэвхтэй байна." }, { status: 400 })
      }
      if (body.status === "active") {
        // Дахин идэвхжүүлэхэд багцын хэрэглэгчийн хязгаарыг шалгана
        const [{ data: rows, error: rowsError }, limit] = await Promise.all([
          supabase.from("mt_company_member").select("status").eq("company_id", companyId),
          getTeamLimit(companyId),
        ])
        if (rowsError) throw rowsError
        if (seatHolders(rows ?? []).length >= limit.extra) {
          return NextResponse.json({ error: seatLimitMessage(limit), code: "SEAT_LIMIT" }, { status: 403 })
        }
      }
      // Дахин идэвхжүүлэхэд нэг ч удаа нэвтэрч ороогүй гишүүн «урилга хүлээж буй» төлөвтөө буцна
      update.status = body.status === "active" && !member.joined_at ? "invited" : body.status
    }

    const { data, error } = await supabase
      .from("mt_company_member")
      .update(update)
      .eq("id", id)
      .eq("company_id", companyId)
      .select(MEMBER_COLUMNS)
      .single()
    if (error) throw error
    const row = data as CompanyMemberRow

    // Зэрэг идэвхжүүлсэн хүсэлтээр хязгаар давсан бол энэ өөрчлөлтийг буцаана
    if (update.status && update.status !== "disabled") {
      const [{ data: after }, limit] = await Promise.all([
        supabase.from("mt_company_member").select("status").eq("company_id", companyId),
        getTeamLimit(companyId),
      ])
      if (after && seatHolders(after).length > limit.extra) {
        await supabase.from("mt_company_member").update({ status: "disabled" }).eq("id", id).eq("company_id", companyId)
        return NextResponse.json({ error: seatLimitMessage(limit), code: "SEAT_LIMIT" }, { status: 403 })
      }
    }

    await logCompanyActivity(await getSession(), "team.update", id, {
      email: row.email,
      ...(update.status ? { status: update.status } : {}),
      ...(update.permissions ? { permissions: true } : {}),
    })
    return NextResponse.json({ member: toClientMember(row) })
  } catch (err) {
    console.error("TEAM_UPDATE_ERROR:", err)
    return NextResponse.json({ error: "Гишүүний мэдээллийг хадгалж чадсангүй." }, { status: 500 })
  }
}

// Урилгыг дахин илгээх. Түр нууц үгтэй гишүүнд шинэ түр нууц үг үүсгэж (хуучин нь хүчингүй),
// өөрийн бүртгэлтэй гишүүнд нэвтрэх зааврыг дахин илгээнэ.
export async function POST(req: Request, { params }: Params) {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()
    const { id } = await params
    const member = await loadMember(companyId, id)
    if (!member) return notFound()
    if (!member.user_id || member.status === "disabled" || (member.status !== "invited" && !member.must_change_password)) {
      return NextResponse.json({ error: "Энэ гишүүн аль хэдийн нэвтэрч, нууц үгээ тохируулсан байна." }, { status: 400 })
    }

    const day = 24 * 60 * 60 * 1000
    if (
      (await isRateLimited("team_invite", companyId, INVITES_PER_COMPANY_PER_DAY, day)) ||
      (await isRateLimited("team_invite_email", member.email, INVITES_PER_EMAIL_PER_DAY, day))
    ) {
      return NextResponse.json(
        { error: "Өнөөдөр хэт олон урилга илгээсэн байна. Маргааш дахин оролдоно уу.", code: "RATE_LIMIT" },
        { status: 429 }
      )
    }

    let tempPassword: string | null = null
    if (member.must_change_password) {
      tempPassword = generateTempPassword()
      const { error: pwError } = await supabase.auth.admin.updateUserById(member.user_id, { password: tempPassword })
      if (pwError) throw pwError
    }

    const { data, error } = await supabase
      .from("mt_company_member")
      .update({
        invite_expires_at: tempPasswordExpiry(),
        invited_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("company_id", companyId)
      .select(MEMBER_COLUMNS)
      .single()
    if (error) throw error

    const row = data as CompanyMemberRow
    await Promise.all([recordRateEvent("team_invite", companyId), recordRateEvent("team_invite_email", member.email)])
    const origin = getAppOrigin(req)
    let emailSent = true
    try {
      await sendInviteEmail({
        email: row.email,
        fullName: row.full_name,
        companyName: await getCompanyName(companyId),
        permissions: normalizePermissions(row.permissions),
        loginUrl: loginUrl(origin),
        tempPassword,
        forgotUrl: origin ? `${origin}/forgot-password` : null,
      })
    } catch (mailErr) {
      console.error("TEAM_INVITE_MAIL_ERROR:", mailErr)
      emailSent = false
    }

    // Түр нууц үгийг эзэнд буцаахгүй (зөвхөн гишүүний имэйлд)
    return NextResponse.json(
      { member: toClientMember(row), emailSent, validDays: INVITE_TTL_DAYS },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (err) {
    console.error("TEAM_RESEND_ERROR:", err)
    return NextResponse.json({ error: "Урилгыг дахин илгээж чадсангүй." }, { status: 500 })
  }
}

// Гишүүнийг багаас хасах. Нэвтэрсэн session нь дараагийн хүсэлтээс хүчингүй болно.
export async function DELETE(_req: Request, { params }: Params) {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()
    const { id } = await params
    const member = await loadMember(companyId, id)
    if (!member) return notFound()

    const { error } = await supabase.from("mt_company_member").delete().eq("id", id).eq("company_id", companyId)
    if (error) throw error

    // Зөвхөн багийн гишүүнээр ашиглагдаж байсан auth бүртгэлийг устгана (нууц үгээ тохируулсан ч бай).
    // Ингэснээр тэр хүн дараа нь энэ имэйлээр ажил хайгч / ажил олгогчоор чөлөөтэй бүртгүүлнэ.
    // Ажил хайгч зэрэг өөр бүртгэлтэй хүнийх хэвээр үлдэнэ.
    if (member.user_id && !isAdminEmail(member.email)) await deleteAuthUserIfOrphan(member.user_id)

    await logCompanyActivity(await getSession(), "team.remove", id, { email: member.email })

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("TEAM_DELETE_ERROR:", err)
    return NextResponse.json({ error: "Гишүүнийг хасаж чадсангүй." }, { status: 500 })
  }
}
