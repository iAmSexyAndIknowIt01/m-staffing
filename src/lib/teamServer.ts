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

// Урилга / түр нууц үгийн хугацаа дууссан эсэх.
// - Түр нууц үгтэй (шинээр үүсгэсэн) бүртгэл: нууц үгээ солих хүртэл хугацаа үйлчилнэ.
// - Өөрийн бүртгэлтэй хүний урилга: анх нэвтрэх хүртэл адил 7 хоног үйлчилнэ —
//   ингэснээр эзэнд хоёр төрлийн урилга ялгаагүй харагдана (имэйл бүртгэлтэй эсэх ил гарахгүй).
export function isInviteExpired(
  row: Pick<CompanyMemberRow, "must_change_password" | "invite_expires_at"> & { status?: MemberStatus }
) {
  const expired = !!row.invite_expires_at && new Date(row.invite_expires_at) < new Date()
  if (row.must_change_password) return !row.invite_expires_at || expired
  return row.status === "invited" && expired
}

/** @deprecated isInviteExpired-г ашигла */
export const isTempPasswordExpired = isInviteExpired

// Клиентэд буцаах хэлбэр (user_id зэргийг ил гаргахгүй)
export function toClientMember(row: CompanyMemberRow) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    permissions: normalizePermissions(row.permissions),
    status: row.status,
    // Түр нууц үгээр нэвтэрч, өөрийн нууц үгээ тохируулаагүй байгаа.
    // Нэвтэрч амжаагүй (invited) үед ил гаргахгүй — эс бөгөөс имэйл MStaffing-д бүртгэлтэй эсэх мэдэгдэнэ.
    pendingPassword: row.status === "invited" ? false : row.must_change_password,
    inviteExpired: isInviteExpired(row),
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

// ---- Багц багассаны дараах хүлээх хугацаа ----
export const SEAT_GRACE_DAYS = 3

export interface TeamSeatState {
  limit: TeamLimit
  rows: CompanyMemberRow[]
  excess: CompanyMemberRow[]
  // Энэ хугацаанаас хойш илүүдэл гишүүд автоматаар идэвхгүй болно (илүүдэлгүй бол null)
  graceUntil: string | null
  autoDisabledIds: string[]
}

// Компанийн гишүүдийг багцын хязгаартай тулгана:
// - илүүдэлгүй бол хүлээх хугацааг цэвэрлэнэ;
// - анх илүүдэл илэрвэл хүлээх хугацааг эхлүүлж, эзэнд имэйлээр мэдэгдэнэ;
// - хугацаа өнгөрсөн бол хамгийн сүүлд нэмсэн илүүдэл гишүүдийг идэвхгүй болгоно.
export async function syncTeamSeats(companyId: string): Promise<TeamSeatState> {
  const [{ data, error }, limit, { data: company, error: companyError }] = await Promise.all([
    supabase.from("mt_company_member").select(MEMBER_COLUMNS).eq("company_id", companyId).order("created_at", { ascending: true }),
    getTeamLimit(companyId),
    supabase.from("mt_company").select("team_over_limit_since, email, company_name").eq("id", companyId).maybeSingle(),
  ])
  if (error) throw error
  // Migration ажиллаагүй үед (багана байхгүй) автомат хаалтыг алгасна
  if (companyError) console.error("TEAM_SEAT_SYNC_COMPANY_ERROR:", companyError)

  let rows = (data ?? []) as CompanyMemberRow[]
  const excess = excessMembers(rows, limit.extra)
  const since: string | null = company?.team_over_limit_since ?? null
  const now = Date.now()

  if (excess.length === 0) {
    if (since) await supabase.from("mt_company").update({ team_over_limit_since: null }).eq("id", companyId)
    return { limit, rows, excess, graceUntil: null, autoDisabledIds: [] }
  }
  if (companyError || !company) return { limit, rows, excess, graceUntil: null, autoDisabledIds: [] }

  if (!since) {
    const startedAt = new Date(now).toISOString()
    // Зэрэг ажилласан үед нэг л удаа эхлүүлж, нэг л удаа мэдэгдэнэ
    const { data: started } = await supabase
      .from("mt_company")
      .update({ team_over_limit_since: startedAt })
      .eq("id", companyId)
      .is("team_over_limit_since", null)
      .select("id")
    const graceUntil = new Date(now + SEAT_GRACE_DAYS * 864e5).toISOString()
    if (started?.length && company.email) {
      sendOverLimitEmail({ email: company.email, companyName: company.company_name || "Компани", limit, excess, graceUntil }).catch((e) =>
        console.error("TEAM_OVER_LIMIT_MAIL_ERROR:", e)
      )
    }
    return { limit, rows, excess, graceUntil, autoDisabledIds: [] }
  }

  const graceUntilMs = new Date(since).getTime() + SEAT_GRACE_DAYS * 864e5
  if (now < graceUntilMs) {
    return { limit, rows, excess, graceUntil: new Date(graceUntilMs).toISOString(), autoDisabledIds: [] }
  }

  const ids = excess.map((r) => r.id)
  const { error: disableError } = await supabase
    .from("mt_company_member")
    .update({ status: "disabled", updated_at: new Date().toISOString() })
    .eq("company_id", companyId)
    .in("id", ids)
  if (disableError) throw disableError
  await supabase.from("mt_company").update({ team_over_limit_since: null }).eq("id", companyId)
  rows = rows.map((r) => (ids.includes(r.id) ? { ...r, status: "disabled" as const } : r))
  return { limit, rows, excess: [], graceUntil: null, autoDisabledIds: ids }
}

// Хүсэлт бүрт (proxy) DB-г ачаалахгүйн тулд компани бүрт 10 минутад нэг л удаа шалгана
const seatSyncCheckedAt = new Map<string, number>()
const SEAT_SYNC_INTERVAL_MS = 10 * 60 * 1000

export async function syncTeamSeatsThrottled(companyId: string): Promise<void> {
  const last = seatSyncCheckedAt.get(companyId) ?? 0
  if (Date.now() - last < SEAT_SYNC_INTERVAL_MS) return
  seatSyncCheckedAt.set(companyId, Date.now())
  if (seatSyncCheckedAt.size > 5000) seatSyncCheckedAt.clear()
  try {
    await syncTeamSeats(companyId)
  } catch (err) {
    console.error("TEAM_SEAT_SYNC_ERROR:", err)
  }
}

function formatMnDate(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`
}

async function sendOverLimitEmail(params: {
  email: string
  companyName: string
  limit: TeamLimit
  excess: CompanyMemberRow[]
  graceUntil: string
}) {
  const { email, companyName, limit, excess, graceUntil } = params
  const list = excess.map((m) => `<li style="margin:4px 0;">${escapeHtml(m.full_name ? `${m.full_name} (${m.email})` : m.email)}</li>`).join("")
  await sendEmail({
    to: email,
    subject: "MStaffing: багийн гишүүд багцын хязгаараас хэтэрсэн байна",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #f0f0f0; border-radius: 12px;">
        <h2 style="color: #f97316; text-align: center;">МSTAFFING</h2>
        <p>Сайн байна уу?</p>
        <p><b>${escapeHtml(companyName)}</b>-ийн одоогийн багц (<b>${escapeHtml(limit.planName)}</b>) ${
          limit.extra === 0 ? "зөвхөн админ эрхтэй" : `админаас гадна ${limit.extra} хэрэглэгчийн эрхтэй`
        }. Багийн гишүүд хязгаараас ${excess.length}-оор илүү байна.</p>
        ${box(`<p style="margin:0 0 8px;">Багц ахиулахгүй бол <b>${formatMnDate(graceUntil)}</b>-нд хамгийн сүүлд нэмэгдсэн дараах гишүүд автоматаар идэвхгүй болно:</p><ul style="margin:0;padding-left:20px;">${list}</ul>`)}
        <p>Та «Тохиргоо → Багийн гишүүд» хэсгээс аль гишүүнийг үлдээхээ өөрөө сонгож болно, эсвэл багцаа ахиулж болно. Гишүүдийг устгахгүй — том багцад шилжсэний дараа дахин идэвхжүүлж болно.</p>
      </div>
    `,
  })
}

// ---- Урилгын давтамжийн хязгаар (spam, имэйл тандахаас сэргийлнэ) ----
export const INVITES_PER_COMPANY_PER_DAY = 10
export const INVITES_PER_EMAIL_PER_DAY = 3

// ---- Үйлдлийн бүртгэл ----
export type CompanyActivityAction =
  | "job.create"
  | "job.update"
  | "job.delete"
  | "job.renew"
  | "applicant.status"
  | "staff.contact"
  | "contract.create"
  | "contract.update"
  | "employee_contract.create"
  | "profile.update"
  | "billing.upgrade"
  | "team.invite"
  | "team.update"
  | "team.remove"

// Компанийн нэрийн өмнөөс хийсэн үйлдлийг хэн (эзэн эсвэл аль гишүүн) хийснийг бүртгэнэ.
// Бүртгэл амжилтгүй болсон ч үндсэн үйлдлийг саатуулахгүй.
export async function logCompanyActivity(
  session: { userId: string; memberId?: string; email: string; role: string } | null | undefined,
  action: CompanyActivityAction,
  targetId?: string | null,
  details?: Record<string, unknown>
): Promise<void> {
  if (!session || session.role !== "company") return
  try {
    const { error } = await supabase.from("mt_company_activity").insert({
      company_id: session.userId,
      member_user_id: session.memberId ?? null,
      actor_email: session.email,
      action,
      target_id: targetId ?? null,
      // Гишүүнийг хасахад auth бүртгэл устаж member_user_id null болдог — тэр үед ч гишүүний
      // үйлдэл «Админ»-д шилжихгүйн тулд хэн хийснийг энд давхар хадгална
      details: { ...(details ?? {}), ...(session.memberId ? { by_member: true } : {}) },
    })
    if (error) console.error("COMPANY_ACTIVITY_LOG_ERROR:", error.message)
  } catch (err) {
    console.error("COMPANY_ACTIVITY_LOG_ERROR:", err)
  }
}

// staff/company бүртгэлгүй, өөр багт ч хамааралгүй болсон (зөвхөн гишүүн байсан) auth бүртгэлийг устгана.
// Ингэснээр тэр хүн дараа нь тэр имэйлээрээ ажил хайгч / ажил олгогчоор чөлөөтэй бүртгүүлнэ.
export async function deleteAuthUserIfOrphan(userId: string): Promise<boolean> {
  const [staff, company, member] = await Promise.all([
    supabase.from("mt_staff").select("id").eq("id", userId).maybeSingle(),
    supabase.from("mt_company").select("id").eq("id", userId).maybeSingle(),
    supabase.from("mt_company_member").select("id").eq("user_id", userId).limit(1),
  ])
  if (staff.error || company.error || member.error) return false
  if (staff.data || company.data || member.data?.length) return false
  const { error } = await supabase.auth.admin.deleteUser(userId)
  if (error) {
    console.error("TEAM_DELETE_ORPHAN_USER_ERROR:", error)
    return false
  }
  return true
}

// Имэйлийн гарчигт оруулах компанийн нэр: мөр шилжилт, удирдлагын тэмдэгтийг хасаж богиносгоно
export function safeSubjectName(name: string): string {
  const clean = name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim()
  return clean.length > 60 ? clean.slice(0, 57) + "…" : clean || "Компани"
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
        <p style="margin:10px 0 0;color:#9a3412;font-size:13px;">Урилга ${INVITE_TTL_DAYS} хоногийн дотор хүчинтэй.</p>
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
    subject: `MStaffing: «${safeSubjectName(companyName)}» таныг багтаа нэмлээ`,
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
        <p style="color: #6b7280; font-size: 12px; margin-top: 24px;">Хэрэв та энэ компанийг танихгүй бол энэ имэйлийг үл тоомсорлоорой. Нууц үгээ хэнд ч бүү дамжуулаарай. MStaffing таны нууц үг, банкны мэдээллийг утсаар эсвэл имэйлээр хэзээ ч асуухгүй.</p>
      </div>
    `,
  })
}
