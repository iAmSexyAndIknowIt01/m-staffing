import { randomInt } from "crypto"
import { NextResponse } from "next/server"
import { getSession } from "@/lib/session"
import { supabase } from "@/lib/supabase"
import { escapeHtml, sendEmail } from "@/lib/mailer"
import { getEffectiveSubscription } from "@/lib/plans"
import { PLANS, extraMembersFor, type PlanType } from "@/lib/planCatalog"
import { TEAM_ACTION_LABELS, TEAM_ACTIONS, TEAM_MODULES, normalizePermissions, type TeamPermissions } from "@/lib/teamPermissions"

// Багийн гишүүдийн сервер талын туслахууд (зөвхөн API route-оос)

export const INVITE_TTL_DAYS = 7
export const MAX_TEAM_MEMBERS = 20

export const MEMBER_COLUMNS =
  "id, email, full_name, permissions, status, invited_at, joined_at, invite_expires_at, user_id, must_change_password, created_at"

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
  must_change_password: boolean
  created_at: string
}

export function isTempPasswordExpired(row: Pick<CompanyMemberRow, "must_change_password" | "invite_expires_at">) {
  return row.must_change_password && (!row.invite_expires_at || new Date(row.invite_expires_at) < new Date())
}

// Клиентэд буцаах хэлбэр (user_id зэргийг ил гаргахгүй)
export function toClientMember(row: CompanyMemberRow) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    permissions: normalizePermissions(row.permissions),
    status: row.status,
    // Түр нууц үгээр нэвтэрч, өөрийн нууц үгээ тохируулаагүй байгаа
    pendingPassword: row.must_change_password,
    inviteExpired: isTempPasswordExpired(row),
    invitedAt: row.invited_at,
    createdAt: row.created_at,
    joinedAt: row.joined_at,
  }
}

// ---- Багцаас хамаарах хэрэглэгчийн хязгаар ----
// М багц: зөвхөн админ, Стандарт: админ + 2, Премиум: админ + 4 (planCatalog.TEAM_SEATS).
// Багцын хугацаа дууссан бол «Туршилтын эрх» (зөвхөн админ) гэж үзнэ.

export interface TeamLimit {
  planType: PlanType
  planName: string
  // Админаас гадна нэмж болох гишүүний тоо
  extra: number
}

export async function getTeamLimit(companyId: string): Promise<TeamLimit> {
  const sub = await getEffectiveSubscription(companyId)
  const planType: PlanType = sub.status === "expired" ? "free" : sub.planType
  return { planType, planName: PLANS[planType].name, extra: extraMembersFor(planType) }
}

// Хэрэглэгчийн суудал эзэлж буй гишүүд (түр хаагдсан нь тооцогдохгүй, урилга хүлээж буй нь тооцогдоно)
export function seatHolders<T extends Pick<CompanyMemberRow, "status">>(rows: T[]): T[] {
  return rows.filter((r) => r.status !== "disabled")
}

// Багцын хязгаараас хэтэрсэн гишүүд: хамгийн сүүлд нэмсэнээс нь эхлэн
export function excessMembers<T extends Pick<CompanyMemberRow, "status" | "created_at">>(rows: T[], extra: number): T[] {
  const holders = seatHolders(rows).sort((a, b) => b.created_at.localeCompare(a.created_at))
  return holders.slice(0, Math.max(0, holders.length - extra))
}

export function seatLimitMessage(limit: TeamLimit): string {
  return limit.extra === 0
    ? `Таны ${limit.planName} зөвхөн админ эрхтэй. Стандарт багцад (админ + 2) эсвэл Премиум багцад (админ + 4) шилжиж хэрэглэгч нэмнэ үү.`
    : `Таны ${limit.planName} админаас гадна ${limit.extra} хэрэглэгч нэмэх боломжтой бөгөөд хязгаартаа хүрсэн байна. Илүү олон хэрэглэгч нэмэхийн тулд том багцад шилжинэ үү.`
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

// Нэг удаагийн нууц үг: андуурагдах тэмдэгтгүй (0/O, 1/l/I), үсэг + тоо заавал агуулна.
// Жишээ: «Kp7m-Xr4t-9Qwz» — имэйлээс хуулж, гараар бичихэд ч амар.
const TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"

export function generateTempPassword(): string {
  for (;;) {
    let raw = ""
    for (let i = 0; i < 12; i++) raw += TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]
    if (/[A-Za-z]/.test(raw) && /\d/.test(raw)) return raw.match(/.{4}/g)!.join("-")
  }
}

export function tempPasswordExpiry(): string {
  return new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString()
}

export function loginUrl(origin: string | null): string | null {
  return origin ? `${origin}/login?role=company` : null
}

// Энэ имэйлээр auth бүртгэл байгаа бол id-г нь буцаана
export async function findAuthUserIdByEmail(email: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("auth_user_id_by_email", { p_email: email })
  if (error) throw new Error(error.message)
  return (data as string | null) ?? null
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

const box = (inner: string) =>
  `<div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:16px 20px;margin:20px 0;">${inner}</div>`

export async function sendInviteEmail(params: {
  email: string
  fullName: string | null
  companyName: string
  permissions: TeamPermissions
  loginUrl: string | null
  // null — имэйл аль хэдийн бүртгэлтэй тул өөрийн нууц үгээр нэвтэрнэ
  tempPassword: string | null
  forgotUrl: string | null
}) {
  const { email, fullName, companyName, permissions, loginUrl, tempPassword, forgotUrl } = params
  const rows = permissionSummary(permissions)
    .map((line) => `<li style="margin: 4px 0;">${escapeHtml(line)}</li>`)
    .join("")

  const credentials = tempPassword
    ? box(`
        <p style="margin:0 0 10px;font-weight:bold;">Таны нэвтрэх мэдээлэл</p>
        <p style="margin:4px 0;">Имэйл: <b>${escapeHtml(email)}</b></p>
        <p style="margin:4px 0;">Нэг удаагийн нууц үг:
          <span style="font-family:Consolas,Menlo,monospace;font-size:18px;font-weight:bold;letter-spacing:1px;background:#fff;border:1px dashed #f97316;border-radius:6px;padding:2px 8px;">${escapeHtml(tempPassword)}</span>
        </p>
        <p style="margin:10px 0 0;color:#9a3412;font-size:13px;">Анх нэвтрэхэд өөрийн нууц үгийг шинээр тохируулна. Түр нууц үг ${INVITE_TTL_DAYS} хоногийн дотор хүчинтэй.</p>`)
    : box(`
        <p style="margin:0 0 10px;font-weight:bold;">Таны нэвтрэх мэдээлэл</p>
        <p style="margin:4px 0;">Имэйл: <b>${escapeHtml(email)}</b></p>
        <p style="margin:4px 0;">Нууц үг: энэ имэйлээр MStaffing-д <b>өмнө нь бүртгүүлсэн нууц үгээ</b> ашиглана.</p>
        ${forgotUrl ? `<p style="margin:10px 0 0;font-size:13px;">Нууц үгээ мартсан бол <a href="${escapeHtml(forgotUrl)}" style="color:#ea580c;">энд дарж сэргээнэ үү</a>.</p>` : ""}`)

  const steps = `
    <ol style="padding-left:20px;margin:0;">
      <li style="margin:4px 0;">Доорх «Нэвтрэх» товч дээр дарна.</li>
      <li style="margin:4px 0;"><b>«Ажил олгогч»</b> сонголтыг идэвхжүүлнэ.</li>
      <li style="margin:4px 0;">Дээрх имэйл, нууц үгээ оруулж нэвтэрнэ.</li>
      ${tempPassword ? `<li style="margin:4px 0;">Өөрийн шинэ нууц үгийг тохируулна.</li>` : ""}
    </ol>`

  const button = loginUrl
    ? `<div style="text-align: center; margin: 24px 0;">
        <a href="${escapeHtml(loginUrl)}" style="background-color: #f97316; color: #fff; padding: 12px 28px; border-radius: 8px; text-decoration: none; font-weight: bold;">Нэвтрэх</a>
      </div>`
    : ""

  await sendEmail({
    to: email,
    subject: `${companyName} таныг MStaffing дээрх багтаа нэмлээ`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #f0f0f0; border-radius: 12px;">
        <h2 style="color: #f97316; text-align: center;">МSTAFFING</h2>
        <p>Сайн байна уу${fullName ? `, ${escapeHtml(fullName)}` : ""}?</p>
        <p><b>${escapeHtml(companyName)}</b> таныг MStaffing дээрх компанийн бүртгэлээ хамтран ашиглах багийн гишүүнээр нэмлээ.</p>
        ${credentials}
        <p style="margin-bottom:6px;font-weight:bold;">Хэрхэн нэвтрэх вэ?</p>
        ${steps}
        ${button}
        ${rows ? `<p style="margin-bottom: 4px;">Танд олгосон эрх:</p><ul style="margin-top: 0; padding-left: 20px;">${rows}</ul>` : ""}
        <p style="color: #6b7280; font-size: 12px; margin-top: 24px;">Хэрэв та энэ компанийг танихгүй бол энэ имэйлийг үл тоомсорлоорой. Нууц үгээ хэнд ч бүү дамжуулаарай.</p>
      </div>
    `,
  })
}
