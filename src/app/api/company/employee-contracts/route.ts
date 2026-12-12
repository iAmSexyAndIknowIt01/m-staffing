import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { parseEmployeeContract, type EmployeeContract } from "@/lib/employeeContracts"
import {
  EMPLOYEE_CONTRACT_COLUMNS,
  filesExist,
  firstPageThumbs,
  getCompanyId,
  serverError,
  unauthorized,
} from "@/lib/employeeContractServer"
import { logCompanyActivity } from "@/lib/teamServer"
import { getSession } from "@/lib/session"

export const revalidate = 0

// 1. Компанийн гэрээний жагсаалт
export async function GET() {
  try {
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const { data, error } = await supabase
      .from("mt_employee_contract")
      .select(EMPLOYEE_CONTRACT_COLUMNS)
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })

    if (error) throw new Error(error.message)
    const contracts = (data ?? []) as EmployeeContract[]
    // Жижиг зураг татаж чадаагүй ч жагсаалтыг харуулна
    const thumbs = await firstPageThumbs(contracts).catch(() => new Map<string, string>())
    return NextResponse.json({ data: contracts.map((c) => ({ ...c, thumb_url: thumbs.get(c.id) ?? null })) })
  } catch (error) {
    console.error("GET employee contracts error:", error)
    return NextResponse.json({ error: "Гэрээнүүдийг ачааллахад алдаа гарлаа." }, { status: 500 })
  }
}

// 2. Шинэ гэрээ бүртгэх (файлууд upload-url-аар урьдчилан хуулагдсан байна)
export async function POST(request: Request) {
  try {
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const body = await request.json().catch(() => null)
    const parsed = parseEmployeeContract(body, companyId)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    if (!(await filesExist(parsed.data.files))) {
      return NextResponse.json({ error: "Хуулсан файл олдсонгүй. Дахин хуулна уу." }, { status: 400 })
    }

    const { data, error } = await supabase
      .from("mt_employee_contract")
      .insert({ ...parsed.data, company_id: companyId })
      .select("id")
      .single()

    if (error) throw new Error(error.message)

    // Ноорогоос үүсгэсэн бол ноорогийг устгана (файлууд гэрээнд шилжсэн тул storage-д хүрэхгүй)
    const draftId = (body as { draft_id?: unknown } | null)?.draft_id
    if (typeof draftId === "string" && /^[0-9a-f-]{36}$/i.test(draftId)) {
      const { error: draftError } = await supabase
        .from("mt_employee_contract_draft")
        .delete()
        .eq("id", draftId)
        .eq("company_id", companyId)
      if (draftError) console.error("Draft cleanup error:", draftError.message)
    }

    await logCompanyActivity(await getSession(), "employee_contract.create", String(data.id))
    return NextResponse.json({ id: data.id }, { status: 201 })
  } catch (error) {
    console.error("POST employee contract error:", error)
    return serverError()
  }
}
