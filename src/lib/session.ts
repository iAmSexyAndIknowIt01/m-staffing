import { cache } from "react"
import { cookies } from "next/headers"
import type { UserRole } from "@/types/auth"
import { normalizePermissions, type TeamPermissions } from "@/lib/teamPermissions"

// Гарын үсэгтэй (HMAC-SHA256) session cookie.
// Cookie-г клиент талаас өөрчилбөл гарын үсэг таарахгүй тул хүчингүй болно.
// Web Crypto ашигласан тул proxy.ts болон Node runtime аль алинд ажиллана.

export const SESSION_COOKIE = "session"
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7 // 7 хоног

export interface Session {
  // Компанийн багийн гишүүн бол энэ нь компанийн (эзний) ID — бүх API компанийн нэрийн өмнөөс ажиллана
  userId: string
  // Багийн гишүүний өөрийн auth ID (эзэн бол байхгүй)
  memberId?: string
  role: UserRole
  email: string
  isAdmin: boolean
  jti?: string // token-ий давтагдашгүй ID (гарах үед тухайн token-ийг хүчингүй болгоно) — хуучин cookie-д байхгүй
  iat?: number // unix seconds — хуучин cookie-д байхгүй байж болно
  exp: number // unix seconds
}

// getSession()-ийн буцаах утга: багийн гишүүний эрхийг DB-ээс (хүсэлт бүрт шинээр) ачаална.
// Эрхийг cookie-д хадгалахгүй — эзэн өөрчилсөн даруйд хүчинтэй болно.
export interface ActiveSession extends Session {
  // null — компанийн эзэн эсвэл ажил хайгч (бүх эрхтэй)
  permissions: TeamPermissions | null
  memberName?: string | null
  // Багийн гишүүн түр нууц үгээр нэвтэрсэн — өөрийн нууц үгээ тохируулах хүртэл бусад хэсэг хаалттай
  mustChangePassword?: boolean
}

// Багийн гишүүний идэвхтэй гишүүнчлэлийг шалгаж эрхийг нь буцаана (идэвхгүй бол null)
export async function loadMemberAccess(
  companyId: string,
  memberId: string
): Promise<{ permissions: TeamPermissions; fullName: string | null; mustChangePassword: boolean } | null> {
  const { supabase } = await import("@/lib/supabase")
  // Багц багассаны дараах хүлээх хугацаа өнгөрсөн бол илүүдэл гишүүдийг идэвхгүй болгоно (10 мин тутам)
  const { syncTeamSeatsThrottled } = await import("@/lib/teamServer")
  await syncTeamSeatsThrottled(companyId)
  const { data, error } = await supabase
    .from("mt_company_member")
    .select("permissions, full_name, must_change_password")
    .eq("company_id", companyId)
    .eq("user_id", memberId)
    .eq("status", "active")
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    permissions: normalizePermissions(data.permissions),
    fullName: data.full_name ?? null,
    mustChangePassword: data.must_change_password === true,
  }
}

const encoder = new TextEncoder()

function getSecret(): string {
  const secret = process.env.SESSION_SECRET
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET орчны хувьсагч тохируулаагүй эсвэл хэт богино байна (32+ тэмдэгт)")
  }
  return secret
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ""
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(str: string): Uint8Array {
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/")
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

async function getKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  )
}

export function isAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false
  const admins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
  return admins.includes(email.toLowerCase())
}

export async function createSessionToken(data: Omit<Session, "jti" | "iat" | "exp">): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const session: Session = { ...data, jti: crypto.randomUUID(), iat: now, exp: now + SESSION_MAX_AGE }
  const payload = toBase64Url(encoder.encode(JSON.stringify(session)))
  const signature = await crypto.subtle.sign("HMAC", await getKey(), encoder.encode(payload))
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`
}

export async function verifySessionToken(token: string | undefined | null): Promise<Session | null> {
  if (!token) return null
  const [payload, signature] = token.split(".")
  if (!payload || !signature) return null

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await getKey(),
      fromBase64Url(signature) as BufferSource,
      encoder.encode(payload)
    )
    if (!valid) return null

    const session = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as Session
    if (!session.userId || !session.role || session.exp < Math.floor(Date.now() / 1000)) return null
    return session
  } catch {
    return null
  }
}

// Гарын үсэг зөв ч session одоо хүчинтэй хэвээр эсэхийг DB-ээс шалгана:
// - админ эрх ADMIN_EMAILS-ээс хасагдсан бол хүчингүй
// - staff/company бүртгэл устсан бол хүчингүй
// - auth_session_revocations-д бүртгэгдсэнээс өмнө үүссэн бол хүчингүй (албадан гаргах)
// - auth_revoked_sessions-д jti нь бүртгэгдсэн бол хүчингүй (тухайн төхөөрөмжөөс гарсан)
const loggedRevocationErrors = new Set<string>()

// Хүснэгт хараахан үүсээгүй (migration ажиллаагүй) үед нэвтрэлтийг хаахгүй.
// Хүсэлт бүрт лог дүүргэхгүйн тулд процесс бүрт нэг л удаа анхааруулна.
function logRevocationErrorOnce(table: string, error: unknown) {
  if (loggedRevocationErrors.has(table)) return
  loggedRevocationErrors.add(table)
  console.error(`SESSION_REVOCATION_CHECK_ERROR (${table} migration ажилласан эсэхийг шалгана уу):`, error)
}

async function isSessionStillValid(session: Session): Promise<ActiveSession | null> {
  // proxy.ts энэ модулийг импортлодог тул supabase-г зөвхөн хэрэгтэй үед ачаална
  const { supabase } = await import("@/lib/supabase")

  const issuedAt = session.iat ?? session.exp - SESSION_MAX_AGE
  const accountTable = session.role === "staff" ? "mt_staff" : "mt_company"

  const [revocation, tokenRevocation, account] = await Promise.all([
    supabase
      .from("auth_session_revocations")
      .select("revoked_before")
      // багийн гишүүнийг өөрийнх нь (эзнийх биш) нууц үг солилтоор хүчингүй болгоно
      .eq("user_id", session.memberId ?? session.userId)
      .maybeSingle(),
    session.jti
      ? supabase.from("auth_revoked_sessions").select("jti").eq("jti", session.jti).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    session.isAdmin
      ? Promise.resolve({ data: { id: session.userId }, error: null })
      : supabase.from(accountTable).select("id").eq("id", session.userId).maybeSingle(),
  ])

  if (session.isAdmin && !isAdminEmail(session.email)) return null

  if (account.error) throw account.error
  if (!account.data) return null

  if (tokenRevocation.error) {
    logRevocationErrorOnce("auth_revoked_sessions", tokenRevocation.error)
  } else if (tokenRevocation.data) {
    return null
  }

  if (revocation.error) {
    logRevocationErrorOnce("auth_session_revocations", revocation.error)
  } else if (revocation.data) {
    const revokedBefore = Math.floor(new Date(revocation.data.revoked_before).getTime() / 1000)
    if (issuedAt < revokedBefore) return null
  }

  // Багийн гишүүн: эзэн хассан / идэвхгүй болгосон бол session шууд хүчингүй
  if (session.memberId) {
    if (session.role !== "company") return null
    const access = await loadMemberAccess(session.userId, session.memberId)
    if (!access) return null
    return {
      ...session,
      permissions: access.permissions,
      memberName: access.fullName,
      mustChangePassword: access.mustChangePassword,
    }
  }

  return { ...session, permissions: null }
}

// Гарах үед: cookie устгахаас гадна token-ийг сервер талд хүчингүй болгоно.
// Ингэснээр cookie хулгайлагдсан ч гарсны дараа ашиглах боломжгүй.
export async function revokeSessionToken(token: string | undefined | null) {
  const session = await verifySessionToken(token)
  if (!session) return

  const { supabase } = await import("@/lib/supabase")

  // jti-гүй хуучин cookie-г тусад нь хаах боломжгүй тул энэ хэрэглэгчийн бүх session-ийг хүчингүй болгоно
  const { error } = session.jti
    ? await supabase
        .from("auth_revoked_sessions")
        .upsert({ jti: session.jti, expires_at: new Date(session.exp * 1000).toISOString() }, { onConflict: "jti" })
    : await supabase
        .from("auth_session_revocations")
        .upsert({ user_id: session.userId, revoked_before: new Date().toISOString() }, { onConflict: "user_id" })

  if (error) console.error("SESSION_REVOKE_ERROR:", error)
}

// Server Component / Route Handler дотроос одоогийн хэрэглэгчийг авах.
// cache() — нэг render дотор олон дуудагдсан ч DB-г нэг л удаа шалгана.
export const getSession = cache(async (): Promise<ActiveSession | null> => {
  const cookieStore = await cookies()
  const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value)
  if (!session) return null

  try {
    return await isSessionStillValid(session)
  } catch (err) {
    console.error("SESSION_VALIDATION_ERROR:", err)
    return null
  }
})

export const sessionCookieOptions = {
  path: "/",
  httpOnly: true, // JavaScript-ээс унших боломжгүй
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  maxAge: SESSION_MAX_AGE,
}
