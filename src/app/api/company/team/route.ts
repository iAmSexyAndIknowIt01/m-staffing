import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { normalizeEmail } from "@/lib/authCode"
import { getSession } from "@/lib/session"
import { getAppOrigin } from "@/lib/url"
import { hasAnyPermission, normalizePermissions } from "@/lib/teamPermissions"
import { isRateLimited, recordRateEvent } from "@/lib/rateLimit"
import {
  MAX_TEAM_MEMBERS,
  INVITES_PER_COMPANY_PER_DAY,
  INVITES_PER_EMAIL_PER_DAY,
  INVITE_TTL_DAYS,
  logCompanyActivity,
  syncTeamSeats,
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

    const { rows, limit, excess, graceUntil, autoDisabledIds } = await syncTeamSeats(companyId)
    return NextResponse.json({
      members: rows.map(toClientMember),
      limit: { ...limit, used: seatHolders(rows).length },
      // Багц багассан бол идэвхгүй болгох шаардлагатай гишүүд (сүүлд нэмсэнээс нь)
      excessIds: excess.map((r) => r.id),
      // Энэ хугацаанд эзэн шийдээгүй бол дээрх гишүүд автоматаар идэвхгүй болно
      graceUntil,
      autoDisabledIds,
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

    // Давтамжийн хязгаар: дурын хаяг руу спам, мөн имэйл бүртгэлтэй эсэхийг давтан тандахаас сэргийлнэ
    const day = 24 * 60 * 60 * 1000
    if (
      (await isRateLimited("team_invite", companyId, INVITES_PER_COMPANY_PER_DAY, day)) ||
      (await isRateLimited("team_invite_email", email, INVITES_PER_EMAIL_PER_DAY, day))
    ) {
      return NextResponse.json(
        { error: "Өнөөдөр хэт олон урилга илгээсэн байна. Маргааш дахин оролдоно уу.", code: "RATE_LIMIT" },
        { status: 429 }
      )
    }

    // Ажил олгогчийн бүртгэлтэй эсвэл өөр компанийн гишүүн бол ижил ерөнхий хариу өгнө —
    // аль нь болох нь (хэний бүртгэл ямар төрлийнх) ил гарахгүй.
    const unavailable = () =>
      NextResponse.json(
        { error: "Энэ имэйлийг багт нэмэх боломжгүй байна. Өөр имэйл ашиглана уу.", code: "EMAIL_UNAVAILABLE" },
        { status: 409 }
      )
    if (await isCompanyOwnerEmail(email)) {
      await recordRateEvent("team_invite", companyId)
      return unavailable()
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
      await recordRateEvent("team_invite", companyId)
      return unavailable()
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
        // Хоёр төрлийн урилгад ижил хугацаа (эзэнд ялгаагүй харагдана)
        invite_expires_at: tempPasswordExpiry(),
      })
      .select(MEMBER_COLUMNS)
      .single()

    if (!error) {
      // Зэрэг илгээсэн урилгаар хязгаар давсан эсэхийг нэмсний дараа дахин шалгана:
      // хамгийн сүүлд нэмэгдсэн мөр хязгаараас хэтэрвэл буцааж устгана.
      const { data: after } = await supabase.from("mt_company_member").select("id, status, created_at").eq("company_id", companyId)
      const inserted = data as CompanyMemberRow
      if (after && excessMembers(after, limit.extra).some((r) => r.id === inserted.id)) {
        await supabase.from("mt_company_member").delete().eq("id", inserted.id)
        if (createdUser) await supabase.auth.admin.deleteUser(userId)
        return NextResponse.json({ error: seatLimitMessage(limit), code: "SEAT_LIMIT" }, { status: 403 })
      }
    }

    if (error) {
      // Гишүүн болж чадаагүй тул шинээр үүсгэсэн бүртгэлийг буцааж устгана
      if (createdUser) {
        const { error: cleanupError } = await supabase.auth.admin.deleteUser(userId)
        if (cleanupError) console.error("TEAM_INVITE_CLEANUP_ERROR:", cleanupError)
      }
      if (error.code === "23505") return unavailable()
      throw error
    }

    await Promise.all([recordRateEvent("team_invite", companyId), recordRateEvent("team_invite_email", email)])
    await logCompanyActivity(session, "team.invite", (data as CompanyMemberRow).id, { email })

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

    // Түр нууц үгийг эзэнд буцаахгүй: зөвхөн гишүүний имэйлд очно.
    // - эзэн гишүүний нэрийн өмнөөс нэвтэрч нууц үгийг нь тохируулж чадахгүй;
    // - имэйл MStaffing-д бүртгэлтэй эсэх (түр нууц үг үүссэн эсэх) хариунаас мэдэгдэхгүй.
    return NextResponse.json(
      { member: toClientMember(data as CompanyMemberRow), emailSent, validDays: INVITE_TTL_DAYS },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    )
  } catch (err) {
    console.error("TEAM_INVITE_ERROR:", err)
    return NextResponse.json({ error: "Урилга үүсгэхэд алдаа гарлаа." }, { status: 500 })
  }
}
