import { NextResponse, after } from "next/server"
import { getSession } from "@/lib/session"
import { supabase } from "@/lib/supabase"
import { chargeTokens, linkUsageToJob, refundUsage } from "@/lib/plans"
import { isPartTime, jobFormErrors, jobPostError } from "@/lib/jobPost"
import { compactSchedule, toSchedule } from "@/lib/weeklySchedule"
import { JOB_POST_DAYS } from "@/lib/jobLifecycle"
import { notifyJobOffer } from "@/lib/notifications"
import { logCompanyActivity } from "@/lib/teamServer"
import { parseJobAddress } from "@/lib/jobAddress"

// ==========================================
// 1. ШИНЭ АЖИЛ НЭМЭХ (POST)
// ==========================================
export async function POST(request: Request) {
  try {
    const session = await getSession()
    const userId = session?.userId
    const userRole = session?.role

    // 1. Хамгаалалт: Нэвтрээгүй эсвэл компани биш бол хандалтыг таслах
    if (!userId || userRole !== "company") {
      return NextResponse.json(
        { error: "Энэ үйлдлийг хийх эрх танд байхгүй байна." },
        { status: 403 }
      )
    }

    // 2. Формоос ирсэн датаг хүлээн авах (salaryType нэмэгдсэн)
    const body = await request.json()
    const { title, category, jobType, location, salary, salaryType, description, requirements, workSchedule } = body

    // 3. Талбаруудыг формтой ижил дүрмээр шалгана (заавал, урт, цалин, байршил)
    const str = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "")
    const fieldErrors = jobFormErrors({
      title: str(title), category: str(category), jobType: str(jobType), location: str(location),
      salary: str(salary), salaryType: str(salaryType), description: str(description), requirements: str(requirements),
      workSchedule: toSchedule(workSchedule),
    })
    const firstError = Object.values(fieldErrors)[0]
    if (firstError) {
      return NextResponse.json({ error: firstError, fieldErrors }, { status: 400 })
    }

    const inputError = jobPostError({ title, category, jobType, location, salary, salaryType, description, requirements })
    if (inputError) {
      return NextResponse.json({ error: inputError }, { status: 400 })
    }

    // Дэлгэрэнгүй хаяг, газрын зураг дээрх цэг (сонголттой)
    const addr = parseJobAddress(body)
    if (!addr.ok) {
      return NextResponse.json({ error: addr.error }, { status: 400 })
    }

    // 4. Зар нийтлэх M токен хасах (TOKEN_COSTS.post). Зар үүсэхгүй бол доор буцаана.
    const charge = await chargeTokens(userId, "post")
    if ("error" in charge) {
      return NextResponse.json({ error: charge.error }, { status: 403 })
    }

    // 5. ДАТАБЕЙС РҮҮ ХАДГАЛАХ ХЭСЭГ
    const { data, error } = await supabase
      .from("mt_openjob")
      .insert([
        {
          user_id: userId,
          title: title.trim(),
          category: category.trim(),
          job_type: jobType,
          location: location.trim(),
          ...addr.data,
          salary,                    // Жишээ нь: "2500000" эсвэл "Тохиролцоно"
          salary_type: salaryType || "monthly", // 'monthly' эсвэл 'hourly'
          description: description.trim(),
          requirements: requirements.trim(),
          // Хагас цагийн зарын долоо хоногийн ажлын цаг (бусад төрөлд хоосон)
          work_schedule: isPartTime(jobType) ? compactSchedule(toSchedule(workSchedule)) : null,
          status: "active",
          // Нийтэлснээс хойш JOB_POST_DAYS хоног идэвхтэй (pg_cron дараа нь expired болгоно)
          expires_at: new Date(Date.now() + JOB_POST_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        }
      ])
      .select()

    if (error) {
      await refundUsage(charge.usageId)
      throw error
    }

    // Зарцуулсан токеныг тухайн зартай холбоно (холбож чадаагүй ч токен зарцуулагдсан хэвээр)
    const createdId = data?.[0]?.id
    if (createdId) await linkUsageToJob(charge.usageId, String(createdId)).catch((e) => console.error("TOKEN_LINK_ERROR:", e))

    // Энэ ангиллын «Шинэ ажлын санал» авахаар тохируулсан ажил хайгчдад хариуны дараа имэйлээр мэдэгдэнэ
    const created = data?.[0]
    if (created) {
      after(() =>
        notifyJobOffer(request, {
          id: String(created.id),
          title: created.title,
          category: created.category,
          location: created.location,
          companyId: userId,
        })
      )
    }

    await logCompanyActivity(session, "job.create", created?.id ? String(created.id) : null, { title: created?.title })
    return NextResponse.json(
      { success: true, message: "Ажлын байр амжилттай зарлагдлаа.", data },
      { status: 201 }
    )

  } catch (error) {
    console.error("Жоб үүсгэхэд алдаа гарлаа:", error)
    return NextResponse.json(
      { error: "Серверт алдаа гарлаа. Дараа дахин оролдоно уу." },
      { status: 500 }
    )
  }
}

// ==========================================
// 2. АЖЛЫН ЖАГСААЛТ ТАТАХ (GET)
// ==========================================
export async function GET() {
  try {
    const session = await getSession()
    const userId = session?.userId
    const userRole = session?.role

    // Хамгаалалт: Эрхгүй бол буцаах
    if (!userId || userRole !== "company") {
      return NextResponse.json(
        { error: "Энэ мэдээллийг үзэх эрх танд байхгүй байна." },
        { status: 403 }
      )
    }

    // mt_openjob хүснэгтээс датагаа татах (Шинэ багана автоматаар * -оор орж ирнэ)
    const { data: jobs, error } = await supabase
      .from("mt_openjob")
      .select(`
        *,
        tr_job_request(count)
      `)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })

    if (error) throw error

    // Ирсэн датаг форматлах
     
    const formattedJobs = jobs?.map((job) => ({
      ...job,
      applicants_count: job.tr_job_request?.[0]?.count || 0
    }))

    return NextResponse.json({ success: true, data: formattedJobs }, { status: 200 })

  } catch (error) {
    console.error("Жагсаалт татахад алдаа гарлаа:", error)
    return NextResponse.json(
      { error: "Серверт алдаа гарлаа." },
      { status: 500 }
    )
  }
}