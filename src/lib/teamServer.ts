import { createHash, randomBytes } from "crypto"
import { NextResponse } from "next/server"
import { getSession } from "@/lib/session"
import { supabase } from "@/lib/supabase"
import { escapeHtml, sendEmail } from "@/lib/mailer"
import { TEAM_ACTION_LABELS, TEAM_ACTIONS, TEAM_MODULES, normalizePermissions, type TeamPermissions } from "@/lib/teamPermissions"

// Багийн гишүүдийн сервер талын туслахууд (зөвхөн API route-оос)

export const INVITE_TTL_DAYS = 7
export const MAX_TEAM_MEMBERS = 20

export const MEMBER_COLUMNS =
  "id, email, full_name, permissions, status, invited_at, joined_at, invite_expires_at, user_id"

export type MemberStatus = "invited" | "active" | "disabled"

export interface CompanyMemberRow {
  id: string
  email: string
  full_name: string | null
  permissions: unknown
  status: MemberStatus
  invited_at: string
  joined_at: string | null
  invite_expires_at: string | null
  user_id: string | null
}

// Клиентэд буцаах хэлбэр (token hash, user_id зэргийг ил гаргахгүй)
export function toClientMember(row: CompanyMemberRow) {
  const expired = row.status === "invited" && !!row.invite_expires_at && new Date(row.invite_expires_at) < new Date()
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    permissions: normalizePermissions(row.permissions),
    status: row.status,
    inviteExpired: expired,
    invitedAt: row.invited_at,
    joinedAt: row.joined_at,
  }
}

export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim().replace(/\s+/g, " ")
  return trimmed ? trimmed.slice(0, 80) : null
}

export const forbidden = (message = "Зөвхөн компанийн эзэн багийн гишүүдийг удирдана.") =>
  NextResponse.json({ error: message }, { status: 403 })

// Зөвхөн компанийн эзэн (багийн гишүүн биш) бол компанийн ID-г буцаана
export async function getOwnerCompanyId(): Promise<string | null> {
  const session = await getSession()
  if (!session || session.role !== "company" || session.memberId) return null
  return session.userId
}

export function createInviteToken(): { token: string; hash: string; expiresAt: string } {
  const token = randomBytes(32).toString("base64url")
  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString()
  return { token, hash: hashInviteToken(token), expiresAt }
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

export function inviteUrl(origin: string, token: string): string {
  return `${origin}/team-invite?token=${encodeURIComponent(token)}`
}

export async function getCompanyName(companyId: string): Promise<string> {
  const { data } = await supabase.from("mt_company").select("company_name").eq("id", companyId).maybeSingle()
  return data?.company_name || "Компани"
}

// Энэ имэйл аль нэг компанийн эзний бүртгэл эсэх (эзэн өөр компанийн гишүүн болж чадахгүй —
// нэвтрэхэд аль компани гэдэг нь тодорхойгүй болно)
export async function isCompanyOwnerEmail(email: string): Promise<boolean> {
  const { data, error } = await supabase.from("mt_company").select("id").eq("email", email).limit(1)
  if (error) throw new Error(error.message)
  return (data?.length ?? 0) > 0
}

function permissionSummary(perms: TeamPermissions): string[] {
  return TEAM_MODULES.filter((m) => perms[m.key].view).map((m) => {
    const actions = TEAM_ACTIONS.filter((a) => perms[m.key][a]).map((a) => TEAM_ACTION_LABELS[a].toLowerCase())
    return `${m.label}: ${actions.join(", ")}`
  })
}

export async function sendInviteEmail(params: {
  email: string
  fullName: string | null
  companyName: string
  permissions: TeamPermissions
  url: string | null
}) {
  const { email, fullName, companyName, permissions, url } = params
  const rows = permissionSummary(permissions)
    .map((line) => `<li style="margin: 4px 0;">${escapeHtml(line)}</li>`)
    .join("")
  const button = url
    ? `<div style="text-align: center; margin: 24px 0;">
        <a href="${escapeHtml(url)}" style="background-color: #f97316; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold;">Урилгыг хүлээн авах</a>
      </div>
      <p style="color: #6b7280; font-size: 12px;">Холбоос ${INVITE_TTL_DAYS} хоногийн дараа хүчингүй болно. Хэрэв та энэ урилгыг хүлээж аваагүй бол энэ имэйлийг үл тоомсорлоорой.</p>`
    : `<p>Компанийн эзнээс урилгын холбоосыг авна уу.</p>`

  await sendEmail({
    to: email,
    subject: `${companyName} таныг MStaffing дээрх багтаа урьж байна`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #f0f0f0; border-radius: 12px;">
        <h2 style="color: #f97316; text-align: center;">МSTAFFING</h2>
        <p>Сайн байна уу${fullName ? `, ${escapeHtml(fullName)}` : ""}?</p>
        <p><b>${escapeHtml(companyName)}</b> таныг MStaffing систем дээрх компанийн багтаа гишүүнээр урьлаа.
        Урилгыг хүлээн авч нууц үгээ үүсгэсний дараа <b>${escapeHtml(email)}</b> имэйлээрээ «Ажил олгогч» хэсгээс нэвтэрнэ.</p>
        ${rows ? `<p style="margin-bottom: 4px;">Танд олгосон эрх:</p><ul style="margin-top: 0; padding-left: 20px;">${rows}</ul>` : ""}
        ${button}
      </div>
    `,
  })
}
