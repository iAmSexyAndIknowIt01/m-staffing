import { NextResponse } from "next/server"
import { createAuthClient, supabase } from "@/lib/supabase"
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions } from "@/lib/session"
import { validateNewPassword } from "@/lib/password"
import { LOCK_WINDOW_MS, MAX_FAILS_PER_EMAIL_IP } from "@/lib/loginLock"
import { getClientIp } from "@/lib/clientIp"
import { normalizePermissions } from "@/lib/teamPermissions"
import { cleanName, getCompanyName, hashInviteToken, isCompanyOwnerEmail } from "@/lib/teamServer"

// Багийн гишүүний урилга хүлээн авах (нэвтрээгүй хэрэглэгч ашиглана)
//   GET  ?token=…  — урилгын мэдээлэл (компани, имэйл, бүртгэлтэй эсэх)
//   POST { token, password, fullName? } — шинэ бүртгэл үүсгэх эсвэл байгаа бүртгэлээр баталгаажуулж нэвтэрнэ

const INVALID_INVITE = "Урилгын холбоос хүчингүй эсвэл хугацаа нь дууссан байна. Компанийн эзнээс шинэ урилга авна уу."

interface InviteRow {
  id: string
  company_id: string
  email: string
  full_name: string | null
  permissions: unknown
  status: string
  invite_expires_at: string | null
}

async function findInvite(token: unknown): Promise<InviteRow | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 200) return null
  const { data, error } = await supabase
    .from("mt_company_member")
    .select("id, company_id, email, full_name, permissions, status, invite_expires_at")
    .eq("invite_token_hash", hashInviteToken(token))
    .maybeSingle()
  if (error) throw error
  const row = data as InviteRow | null
  if (!row || row.status !== "invited") return null
  if (!row.invite_expires_at || new Date(row.invite_expires_at) < new Date()) return null
  return row
}

// Энэ имэйлээр системд нэвтрэх бүртгэл (auth хэрэглэгч) аль хэдийн байгаа эсэх
async function hasExistingAccount(email: string): Promise<boolean> {
  const [staff, member] = await Promise.all([
    supabase.from("mt_staff").select("id").eq("email", email).limit(1),
    supabase.from("mt_company_member").select("id").eq("email", email).not("user_id", "is", null).limit(1),
  ])
  if (staff.error) throw staff.error
  if (member.error) throw member.error
  return (staff.data?.length ?? 0) > 0 || (member.data?.length ?? 0) > 0
}

export async function GET(req: Request) {
  try {
    const token = new URL(req.url).searchParams.get("token")
    const invite = await findInvite(token)
    if (!invite) return NextResponse.json({ error: INVALID_INVITE }, { status: 404 })

    if (await isCompanyOwnerEmail(invite.email)) {
      return NextResponse.json(
        { error: "Энэ имэйл ажил олгогчийн бүртгэлтэй тул багийн гишүүн болох боломжгүй." },
        { status: 409 }
      )
    }

    return NextResponse.json({
      companyName: await getCompanyName(invite.company_id),
      email: invite.email,
      fullName: invite.full_name,
      permissions: normalizePermissions(invite.permissions),
      hasAccount: await hasExistingAccount(invite.email),
    })
  } catch (err) {
    console.error("TEAM_INVITE_GET_ERROR:", err)
    return NextResponse.json({ error: "Урилгыг шалгахад алдаа гарлаа." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null)
    const invite = await findInvite(body?.token)
    if (!invite) return NextResponse.json({ message: INVALID_INVITE }, { status: 404 })

    const email = invite.email
    const password = typeof body?.password === "string" ? body.password : ""
    const fullName = cleanName(body?.fullName) ?? invite.full_name

    if (await isCompanyOwnerEmail(email)) {
      return NextResponse.json(
        { message: "Энэ имэйл ажил олгогчийн бүртгэлтэй тул багийн гишүүн болох боломжгүй." },
        { status: 409 }
      )
    }

    let userId: string
    const verifyExisting = async (): Promise<NextResponse | string> => {
      // Байгаа бүртгэлийн нууц үгийг шалгана — нууц үг таах оролдлогыг нэвтрэлтийн адил хязгаарлана
      const since = new Date(Date.now() - LOCK_WINDOW_MS).toISOString()
      const { count } = await supabase
        .from("auth_login_attempts")
        .select("id", { count: "exact", head: true })
        .eq("email", email)
        .gte("created_at", since)
      if ((count ?? 0) >= MAX_FAILS_PER_EMAIL_IP) {
        return NextResponse.json(
          { message: "Хэт олон удаа буруу оролдлоо. Түр хүлээгээд дахин оролдоно уу, эсвэл нууц үгээ сэргээнэ үү." },
          { status: 429 }
        )
      }
      const authClient = createAuthClient()
      const { data, error } = await authClient.auth.signInWithPassword({ email, password })
      await authClient.auth.signOut()
      if (error || !data.user) {
        await supabase.from("auth_login_attempts").insert({ email, ip: getClientIp(req) })
        return NextResponse.json(
          { message: "Энэ имэйлээр MStaffing-д бүртгэл байгаа тул тэр бүртгэлийн нууц үгийг оруулна уу.", needsExistingPassword: true },
          { status: 401 }
        )
      }
      await supabase.from("auth_login_attempts").delete().eq("email", email)
      return data.user.id
    }

    if (await hasExistingAccount(email)) {
      const result = await verifyExisting()
      if (typeof result !== "string") return result
      userId = result
    } else {
      const passwordError = validateNewPassword(password)
      if (passwordError) return NextResponse.json({ message: passwordError }, { status: 400 })

      // Урилгын холбоос имэйлээр очсон тул имэйл баталгаажсан гэж үзнэ
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, team_member: true },
      })
      if (error || !data.user) {
        // Өмнө нь үүссэн бүртгэл (ж: багаас хасагдсан гишүүн) — тэр нууц үгээр баталгаажуулна
        const exists = error?.code === "email_exists" || /already/i.test(error?.message ?? "")
        if (!exists) {
          console.error("TEAM_INVITE_CREATE_USER_ERROR:", error)
          return NextResponse.json({ message: "Бүртгэл үүсгэхэд алдаа гарлаа." }, { status: 500 })
        }
        const result = await verifyExisting()
        if (typeof result !== "string") return result
        userId = result
      } else {
        userId = data.user.id
      }
    }

    // Урилгыг идэвхжүүлнэ (token-ийг хүчингүй болгож давхар ашиглахаас сэргийлнэ)
    const { data: activated, error: activateError } = await supabase
      .from("mt_company_member")
      .update({
        user_id: userId,
        status: "active",
        full_name: fullName,
        joined_at: new Date().toISOString(),
        invite_token_hash: null,
        invite_expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", invite.id)
      .eq("status", "invited")
      .select("id")
      .maybeSingle()

    if (activateError) {
      if (activateError.code === "23505") {
        return NextResponse.json(
          { message: "Энэ бүртгэл өөр компанийн багийн гишүүн байна. Нэг хүн зөвхөн нэг компанийн багт байх боломжтой." },
          { status: 409 }
        )
      }
      throw activateError
    }
    if (!activated) return NextResponse.json({ message: INVALID_INVITE }, { status: 404 })

    // Компанийн нэрийн өмнөөс ажиллах session: userId = компани, memberId = гишүүн
    const response = NextResponse.json({ success: true, redirect: "/dashboard" })
    const token = await createSessionToken({
      userId: invite.company_id,
      memberId: userId,
      role: "company",
      email,
      isAdmin: false,
    })
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions)
    return response
  } catch (err) {
    console.error("TEAM_INVITE_ACCEPT_ERROR:", err)
    return NextResponse.json({ message: "Системийн алдаа гарлаа." }, { status: 500 })
  }
}
