import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { normalizeEmail } from "@/lib/authCode"
import { getSession } from "@/lib/session"
import { getAppOrigin } from "@/lib/url"
import { hasAnyPermission, normalizePermissions } from "@/lib/teamPermissions"
import {
  MAX_TEAM_MEMBERS,
  cleanName,
  toClientMember,
  MEMBER_COLUMNS,
  createInviteToken,
  forbidden,
  getCompanyName,
  getOwnerCompanyId,
  inviteUrl,
  isCompanyOwnerEmail,
  sendInviteEmail,
  type CompanyMemberRow,
} from "@/lib/teamServer"

// Багийн гишүүдийн жагсаалт (зөвхөн эзэн)
export async function GET() {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()

    const { data, error } = await supabase
      .from("mt_company_member")
      .select(MEMBER_COLUMNS)
      .eq("company_id", companyId)
      .order("invited_at", { ascending: true })
    if (error) throw error

    return NextResponse.json({ members: (data as CompanyMemberRow[]).map(toClientMember), max: MAX_TEAM_MEMBERS })
  } catch (err) {
    console.error("TEAM_LIST_ERROR:", err)
    return NextResponse.json({ error: "Багийн гишүүдийг ачаалж чадсангүй." }, { status: 500 })
  }
}

// Шинэ гишүүн урих
export async function POST(req: Request) {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()
    const session = await getSession()

    const body = await req.json().catch(() => null)
    const email = normalizeEmail(body?.email)
    const fullName = cleanName(body?.fullName)
    const permissions = normalizePermissions(body?.permissions)

    if (!email) return NextResponse.json({ error: "Зөв имэйл хаяг оруулна уу." }, { status: 400 })
    if (!hasAnyPermission(permissions)) {
      return NextResponse.json({ error: "Дор хаяж нэг модулийн эрх сонгоно уу." }, { status: 400 })
    }
    if (email === session?.email?.toLowerCase()) {
      return NextResponse.json({ error: "Өөрийгөө гишүүнээр урих боломжгүй." }, { status: 400 })
    }
    if (await isCompanyOwnerEmail(email)) {
      return NextResponse.json(
        { error: "Энэ имэйл ажил олгогчийн бүртгэлтэй тул багийн гишүүнээр урих боломжгүй. Өөр имэйл ашиглана уу." },
        { status: 409 }
      )
    }

    const [{ count, error: countError }, { data: activeElsewhere, error: elsewhereError }] = await Promise.all([
      supabase.from("mt_company_member").select("id", { count: "exact", head: true }).eq("company_id", companyId),
      supabase
        .from("mt_company_member")
        .select("id")
        .eq("email", email)
        .neq("company_id", companyId)
        .not("user_id", "is", null)
        .limit(1),
    ])
    if (countError) throw countError
    if (elsewhereError) throw elsewhereError
    if ((count ?? 0) >= MAX_TEAM_MEMBERS) {
      return NextResponse.json({ error: `Багт хамгийн ихдээ ${MAX_TEAM_MEMBERS} гишүүн нэмэх боломжтой.` }, { status: 400 })
    }
    if (activeElsewhere?.length) {
      return NextResponse.json(
        { error: "Энэ имэйл өөр компанийн багийн гишүүн байна. Нэг хүн зөвхөн нэг компанийн багт байх боломжтой." },
        { status: 409 }
      )
    }

    const invite = createInviteToken()
    const { data, error } = await supabase
      .from("mt_company_member")
      .insert({
        company_id: companyId,
        email,
        full_name: fullName,
        permissions,
        status: "invited",
        invite_token_hash: invite.hash,
        invite_expires_at: invite.expiresAt,
      })
      .select(MEMBER_COLUMNS)
      .single()

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "Энэ имэйлтэй гишүүн аль хэдийн байна." }, { status: 409 })
      }
      throw error
    }

    const origin = getAppOrigin(req)
    const url = origin ? inviteUrl(origin, invite.token) : null
    let emailSent = true
    try {
      await sendInviteEmail({ email, fullName, companyName: await getCompanyName(companyId), permissions, url })
    } catch (mailErr) {
      console.error("TEAM_INVITE_MAIL_ERROR:", mailErr)
      emailSent = false
    }

    return NextResponse.json({ member: toClientMember(data as CompanyMemberRow), inviteUrl: url, emailSent }, { status: 201 })
  } catch (err) {
    console.error("TEAM_INVITE_ERROR:", err)
    return NextResponse.json({ error: "Урилга үүсгэхэд алдаа гарлаа." }, { status: 500 })
  }
}
