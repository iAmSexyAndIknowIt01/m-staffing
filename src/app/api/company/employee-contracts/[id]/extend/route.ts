import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { parseExtension, type ContractExtension } from "@/lib/employeeContracts"
import {
  filesExist,
  getCompanyContract,
  getCompanyId,
  notFound,
  serverError,
  unauthorized,
} from "@/lib/employeeContractServer"

export const revalidate = 0

interface RouteParams {
  params: Promise<{ id: string }>
}

// Гэрээ сунгах: дуусах огноог шинэчилж, өмнөх огноо, нэмэлт гэрээг түүхэнд хадгална
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const contract = await getCompanyContract(id, companyId)
    if (!contract) return notFound()

    const parsed = parseExtension(await request.json().catch(() => null), contract, companyId)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    if (!(await filesExist(parsed.data.files))) {
      return NextResponse.json({ error: "Хуулсан файл олдсонгүй. Дахин хуулна уу." }, { status: 400 })
    }

    const now = new Date().toISOString()
    const extension: ContractExtension = {
      id: crypto.randomUUID(),
      previous_end_date: contract.end_date as string,
      new_end_date: parsed.data.new_end_date,
      note: parsed.data.note,
      files: parsed.data.files,
      created_at: now,
    }

    // Зэрэг сунгахад давхардахгүйн тулд одоогийн дуусах огноо өөрчлөгдөөгүй үед л шинэчилнэ
    const { data, error } = await supabase
      .from("mt_employee_contract")
      .update({
        end_date: extension.new_end_date,
        extensions: [...(contract.extensions ?? []), extension],
        // Сунгалтын нөхцөлтэй ажилтан дахин танилцана
        acknowledged_at: null,
        updated_at: now,
      })
      .eq("id", id)
      .eq("company_id", companyId)
      .eq("end_date", contract.end_date as string)
      .select("id")

    if (error) throw new Error(error.message)
    if (!data?.length) {
      return NextResponse.json({ error: "Гэрээ өөрчлөгдсөн байна. Хуудсаа шинэчлээд дахин оролдоно уу." }, { status: 409 })
    }

    return NextResponse.json({ message: "Гэрээ сунгагдлаа", end_date: extension.new_end_date })
  } catch (error) {
    console.error("Extend employee contract error:", error)
    return serverError()
  }
}
