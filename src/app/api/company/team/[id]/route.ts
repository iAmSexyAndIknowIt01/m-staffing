import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { getAppOrigin } from "@/lib/url"
import { hasAnyPermission, normalizePermissions } from "@/lib/teamPermissions"
import {
  MEMBER_COLUMNS,
  cleanName,
  createInviteToken,
  forbidden,
  getCompanyName,
  getOwnerCompanyId,
  inviteUrl,
  sendInviteEmail,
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
      if (!member.user_id) {
        return NextResponse.json({ error: "Урилгаа хүлээн аваагүй гишүүний төлөвийг өөрчлөх боломжгүй." }, { status: 400 })
      }
      update.status = body.status
    }

    const { data, error } = await supabase
      .from("mt_company_member")
      .update(update)
      .eq("id", id)
      .eq("company_id", companyId)
      .select(MEMBER_COLUMNS)
      .single()
    if (error) throw error

    return NextResponse.json({ member: toClientMember(data as CompanyMemberRow) })
  } catch (err) {
    console.error("TEAM_UPDATE_ERROR:", err)
    return NextResponse.json({ error: "Гишүүний мэдээллийг хадгалж чадсангүй." }, { status: 500 })
  }
}

// Урилгыг дахин илгээх (шинэ холбоос үүсгэж, хуучныг хүчингүй болгоно)
export async function POST(req: Request, { params }: Params) {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()
    const { id } = await params
    const member = await loadMember(companyId, id)
    if (!member) return notFound()
    if (member.status !== "invited") {
      return NextResponse.json({ error: "Энэ гишүүн урилгаа аль хэдийн хүлээн авсан." }, { status: 400 })
    }

    const invite = createInviteToken()
    const { data, error } = await supabase
      .from("mt_company_member")
      .update({
        invite_token_hash: invite.hash,
        invite_expires_at: invite.expiresAt,
        invited_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("company_id", companyId)
      .select(MEMBER_COLUMNS)
      .single()
    if (error) throw error

    const row = data as CompanyMemberRow
    const origin = getAppOrigin(req)
    const url = origin ? inviteUrl(origin, invite.token) : null
    let emailSent = true
    try {
      await sendInviteEmail({
        email: row.email,
        fullName: row.full_name,
        companyName: await getCompanyName(companyId),
        permissions: normalizePermissions(row.permissions),
        url,
      })
    } catch (mailErr) {
      console.error("TEAM_INVITE_MAIL_ERROR:", mailErr)
      emailSent = false
    }

    return NextResponse.json({ member: toClientMember(row), inviteUrl: url, emailSent })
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

    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("TEAM_DELETE_ERROR:", err)
    return NextResponse.json({ error: "Гишүүнийг хасаж чадсангүй." }, { status: 500 })
  }
}
