import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { MAX_DRAFTS, isDraftEmpty, parseDraft } from "@/lib/employeeContracts"
import { getCompanyId, serverError, unauthorized } from "@/lib/employeeContractServer"

export const revalidate = 0

// 1. Дуусаагүй гэрээнүүд (ноорог)
export async function GET() {
  try {
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const { data, error } = await supabase
      .from("mt_employee_contract_draft")
      .select("id, data, updated_at")
      .eq("company_id", companyId)
      .order("updated_at", { ascending: false })

    if (error) throw new Error(error.message)
    return NextResponse.json({ data: data ?? [] })
  } catch (error) {
    console.error("GET employee contract drafts error:", error)
    return serverError()
  }
}

// 2. Шинэ ноорог (анхны өөрчлөлт хийгдэхэд автоматаар үүснэ)
export async function POST(request: Request) {
  try {
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const parsed = parseDraft(await request.json().catch(() => null), companyId)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
    if (isDraftEmpty(parsed.data)) return NextResponse.json({ error: "Хадгалах мэдээлэл алга." }, { status: 400 })

    const { count } = await supabase
      .from("mt_employee_contract_draft")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
    if ((count ?? 0) >= MAX_DRAFTS) {
      return NextResponse.json(
        { error: `Дуусаагүй гэрээ ${MAX_DRAFTS}-оос хэтэрсэн байна. Хуучин ноорогуудаа дуусгах эсвэл устгана уу.` },
        { status: 400 }
      )
    }

    const { data, error } = await supabase
      .from("mt_employee_contract_draft")
      .insert({ company_id: companyId, data: parsed.data })
      .select("id, updated_at")
      .single()

    if (error) throw new Error(error.message)
    return NextResponse.json({ id: data.id, updated_at: data.updated_at }, { status: 201 })
  } catch (error) {
    console.error("POST employee contract draft error:", error)
    return serverError()
  }
}
