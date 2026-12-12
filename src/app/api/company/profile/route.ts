import { NextResponse, NextRequest } from "next/server"
import { getSession } from "@/lib/session"
import { supabase } from "@/lib/supabase"
import { parseCompanyProfile } from "@/lib/companyProfile"
import { getCompanyActiveJobs } from "@/lib/companyJobs"
import { logCompanyActivity } from "@/lib/teamServer"

// 1. Компанийн профайл мэдээллийг авах (GET)
export async function GET() {
  try {
    const session = await getSession()
    const companyId = session?.userId
    const userRole = session?.role

    if (!companyId || userRole !== "company") {
      return NextResponse.json({ error: "Хандах эрхгүй байна" }, { status: 401 })
    }

    // logo_url-ийг select хэсэгт нэмж оруулсан
    const { data, error } = await supabase
      .from("mt_company")
      .select("company_name, email, phone, website, tagline, description, industry, company_size, facebook_url, linkedin_url, logo_url, cover_style, address, address_lat, address_lng")
      .eq("id", companyId)
      .single()

    if (error) throw new Error(error.message)

    // Нээлттэй зарууд — татаж чадаагүй ч профайлыг харуулна
    const jobs = await getCompanyActiveJobs(companyId).catch((err) => {
      console.error("Company jobs error:", err)
      return []
    })

    return NextResponse.json({ data, jobs })
  } catch (error) {
    console.error("GET Company Profile Error:", error)
    return NextResponse.json({ error: "Датаг ачааллахад алдаа гарлаа." }, { status: 500 })
  }
}

// 2. Компанийн профайл мэдээллийг шинэчлэх (PUT)
export async function PUT(request: NextRequest) {
  try {
    const session = await getSession()
    const companyId = session?.userId
    const userRole = session?.role

    if (!companyId || userRole !== "company") {
      return NextResponse.json({ error: "Хандах эрхгүй байна" }, { status: 401 })
    }

    const parsed = parseCompanyProfile(await request.json())
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 })
    }

    const { error } = await supabase
      .from("mt_company")
      .update(parsed.data)
      .eq("id", companyId)

    if (error) throw new Error(error.message)

    await logCompanyActivity(session, "profile.update", null)
    return NextResponse.json({ message: "Амжилттай шинэчлэгдлээ" })
  } catch (error) {
    console.error("PUT Company Profile Error:", error)
    return NextResponse.json({ error: "Серверт алдаа гарлаа." }, { status: 500 })
  }
}