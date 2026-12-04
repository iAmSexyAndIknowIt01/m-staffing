import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { getStaffContract, getStaffEmail, notFound, serverError, unauthorized } from "@/lib/employeeContractServer"

export const revalidate = 0

interface RouteParams {
  params: Promise<{ id: string }>
}

// Ажилтан гэрээтэй танилцсанаа баталгаажуулна
export async function POST(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const email = await getStaffEmail()
    if (!email) return unauthorized()

    const contract = await getStaffContract(id, email)
    if (!contract) return notFound()
    if (contract.acknowledged_at) return NextResponse.json({ acknowledged_at: contract.acknowledged_at })

    const now = new Date().toISOString()
    // Компани энэ хооронд гэрээг өөрчилсөн бол (updated_at өөр) дахин харуулна
    const { data, error } = await supabase
      .from("mt_employee_contract")
      .update({ acknowledged_at: now })
      .eq("id", id)
      .eq("employee_email", email)
      .eq("updated_at", contract.updated_at)
      .is("acknowledged_at", null)
      .select("id")
    if (error) throw new Error(error.message)
    if (!data?.length) {
      return NextResponse.json({ error: "Гэрээ шинэчлэгдсэн байна. Хуудсаа шинэчлээд дахин танилцана уу." }, { status: 409 })
    }

    return NextResponse.json({ acknowledged_at: now })
  } catch (error) {
    console.error("Acknowledge employee contract error:", error)
    return serverError()
  }
}
