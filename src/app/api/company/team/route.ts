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
  findAuthUserIdByEmail,
  excessMembers,
  forbidden,
  generateTempPassword,
  getTeamLimit,
  seatHolders,
  seatLimitMessage,
  getCompanyName,
  getOwnerCompanyId,
  isCompanyOwnerEmail,
  loginUrl,
  tempPasswordExpiry,
  sendInviteEmail,
  type CompanyMemberRow,
} from "@/lib/teamServer"

// Багийн гишүүдийн жагсаалт (зөвхөн эзэн)
export async function GET() {
  try {
    const companyId = await getOwnerCompanyId()
    if (!companyId) return forbidden()

    const [{ data, error }, limit] = await Promise.all([
      supabase
        .from("mt_company_member")
        .select(MEMBER_COLUMNS)
        .eq("company_id", companyId)
        .order("created_at", { ascending: true }),
      getTeamLimit(companyId),
    ])
    if (error) throw error

    const rows = data as CompanyMemberRow[]
    return NextResponse.json({
      members: rows.map(toClientMember),
      limit: { ...limit, used: seatHolders(rows).length },
      // Багц багассан бол идэвхгүй болгох шаардлагатай гишүүд (сүүлд нэмсэнээс нь)
      excessIds: excessMembers(rows, limit.extra).map((r) => r.id),
    })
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

    const [{ data: companyRows, error: countError }, { data: existingRows, error: elsewhereError }, limit] = await Promise.all([
      supabase.from("mt_company_member").select("status").eq("company_id", companyId),
      supabase.from("mt_company_member").select("company_id").eq("email", email).limit(2),
      getTeamLimit(companyId),
    ])
    if (countError) throw countError
    const count = companyRows?.length ?? 0
    if (seatHolders(companyRows ?? []).length >= limit.extra) {
      return NextResponse.json({ error: seatLimitMessage(limit), code: "SEAT_LIMIT" }, { status: 403 })
    }
    if (elsewhereError) throw elsewhereError
    if (count >= MAX_TEAM_MEMBERS) {
      return NextResponse.json({ error: `Багт хамгийн ихдээ ${MAX_TEAM_MEMBERS} гишүүн нэмэх боломжтой.` }, { status: 400 })
    }
    if (existingRows?.some((r) => r.company_id === companyId)) {
      return NextResponse.json({ error: "Энэ имэйлтэй гишүүн аль хэдийн багт байна." }, { status: 409 })
    }
    if (existingRows?.length) {
      return NextResponse.json(
        { error: "Энэ имэйл өөр компанийн багийн гишүүн байна. Нэг хүн зөвхөн нэг компанийн багт байх боломжтой." },
        { status: 409 }
      )
    }

    // Энэ имэйлээр MStaffing-д бүртгэл байгаа эсэх (ж: ажил хайгч, багаас хасагдсан гишүүн).
    // Байгаа бүртгэлийн нууц үгт хүрэхгүй — тэр өөрийн нууц үгээрээ нэвтэрнэ.
    // Бүртгэлгүй бол нэг удаагийн нууц үгтэй бүртгэл үүсгэж, анх нэвтрэхэд солиулна.
    let userId = await findAuthUserIdByEmail(email)
    let tempPassword: string | null = null
    let createdUser = false

    if (!userId) {
      tempPassword = generateTempPassword()
      const { data: created, error: createError } = await supabase.auth.admin.createUser({
        email,
        password: tempPassword,
        // Нууц үг энэ имэйл рүү очдог тул түүгээр нэвтэрсэн нь имэйлийг баталгаажуулна
        email_confirm: true,
        user_metadata: { full_name: fullName, team_member: true },
      })
      if (createError || !created.user) {
        console.error("TEAM_INVITE_CREATE_USER_ERROR:", createError)
        return NextResponse.json({ error: "Гишүүний бүртгэл үүсгэж чадсангүй. Дахин оролдоно уу." }, { status: 500 })
      }
      userId = created.user.id
      createdUser = true
    }

    const { data, error } = await supabase
      .from("mt_company_member")
      .insert({
        company_id: companyId,
        email,
        full_name: fullName,
        permissions,
        status: "invited",
        user_id: userId,
        must_change_password: createdUser,
        invite_expires_at: createdUser ? tempPasswordExpiry() : null,
      })
      .select(MEMBER_COLUMNS)
      .single()

    if (error) {
      // Гишүүн болж чадаагүй тул шинээр үүсгэсэн бүртгэлийг буцааж устгана
      if (createdUser) {
        const { error: cleanupError } = await supabase.auth.admin.deleteUser(userId)
        if (cleanupError) console.error("TEAM_INVITE_CLEANUP_ERROR:", cleanupError)
      }
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "Энэ имэйлтэй гишүүн аль хэдийн байна, эсвэл өөр компанийн багт бүртгэлтэй байна." },
          { status: 409 }
        )
      }
      throw error
    }

    const origin = getAppOrigin(req)
    let emailSent = true
    try {
      await sendInviteEmail({
        email,
        fullName,
        companyName: await getCompanyName(companyId),
        permissions,
        loginUrl: loginUrl(origin),
        tempPassword,
        forgotUrl: origin ? `${origin}/forgot-password` : null,
      })
    } catch (mailErr) {
      console.error("TEAM_INVITE_MAIL_ERROR:", mailErr)
      emailSent = false
    }

    // Түр нууц үгийг эзэнд нэг л удаа харуулна (имэйл очоогүй үед гараар дамжуулах боломжтой).
    // DB-д хадгалагдахгүй.
    return NextResponse.json(
      { member: toClientMember(data as CompanyMemberRow), tempPassword, loginUrl: loginUrl(origin), emailSent },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    )
  } catch (err) {
    console.error("TEAM_INVITE_ERROR:", err)
    return NextResponse.json({ error: "Урилга үүсгэхэд алдаа гарлаа." }, { status: 500 })
  }
}
