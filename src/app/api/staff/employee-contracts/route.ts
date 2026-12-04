import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import type { EmployeeContract } from "@/lib/employeeContracts"
import {
  STAFF_CONTRACT_COLUMNS,
  firstPageThumbs,
  getCompanies,
  getStaffEmail,
  serverError,
  stripExtensionNotes,
  unauthorized,
} from "@/lib/employeeContractServer"

export const revalidate = 0

type StaffContractRow = Omit<EmployeeContract, "note" | "employee_email"> & { company_id: string }

// Ажил олгогчид ажилтны имэйлээр бүртгэсэн гэрээнүүд
export async function GET() {
  try {
    const email = await getStaffEmail()
    if (!email) return unauthorized()

    const { data, error } = await supabase
      .from("mt_employee_contract")
      .select(STAFF_CONTRACT_COLUMNS)
      .eq("employee_email", email)
      .order("start_date", { ascending: false })
    if (error) throw new Error(error.message)

    const contracts = (data ?? []) as StaffContractRow[]
    const [thumbs, companies] = await Promise.all([
      firstPageThumbs(contracts as unknown as EmployeeContract[]).catch(() => new Map<string, string>()),
      getCompanies([...new Set(contracts.map((c) => c.company_id))]),
    ])

    return NextResponse.json({
      data: contracts.map((c) => ({
        ...c,
        extensions: stripExtensionNotes(c.extensions),
        thumb_url: thumbs.get(c.id) ?? null,
        company: companies.get(c.company_id) ?? null,
      })),
      email,
    })
  } catch (error) {
    console.error("GET staff employee contracts error:", error)
    return serverError()
  }
}
