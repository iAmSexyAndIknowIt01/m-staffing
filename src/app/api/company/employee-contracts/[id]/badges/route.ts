import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { badgeSlots, parseBadgeGrant } from "@/lib/contractBadges"
import type { EmployeeContract } from "@/lib/employeeContracts"
import {
  findStaffIdByEmail,
  getCompanyContract,
  getCompanyId,
  getContractBadges,
  notFound,
  serverError,
  unauthorized,
} from "@/lib/employeeContractServer"

export const revalidate = 0

interface RouteParams {
  params: Promise<{ id: string }>
}

// Компани ажилтанд badge өгөх нөхцөл: ажилтан бүртгэлтэй бөгөөд гэрээтэй танилцсан байх
async function giveState(contract: EmployeeContract) {
  if (!contract.employee_email) {
    return { staffId: null, blocked: "Ажилтны имэйл оруулаагүй тул badge өгөх боломжгүй. Гэрээг засаж имэйл нэмнэ үү." }
  }
  const staffId = await findStaffIdByEmail(contract.employee_email)
  if (!staffId) return { staffId: null, blocked: "Энэ имэйлээр MStaffing-д бүртгэлтэй ажилтан алга. Ажилтан бүртгүүлсний дараа badge өгнө." }
  if (!contract.acknowledged_at) return { staffId, blocked: "Ажилтан гэрээтэй танилцаж баталгаажуулсны дараа badge өгнө." }
  return { staffId, blocked: null }
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const contract = await getCompanyContract(id, companyId)
    if (!contract) return notFound()

    const [given, received, state] = await Promise.all([
      getContractBadges(id, "company"),
      getContractBadges(id, "staff"),
      giveState(contract),
    ])
    return NextResponse.json({ slots: badgeSlots(contract, given), received, blocked: state.blocked })
  } catch (error) {
    console.error("Get contract badges error:", error)
    return serverError()
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const contract = await getCompanyContract(id, companyId)
    if (!contract) return notFound()

    const state = await giveState(contract)
    if (state.blocked || !state.staffId) return NextResponse.json({ error: state.blocked }, { status: 400 })

    const slots = badgeSlots(contract, await getContractBadges(id, "company"))
    const parsed = parseBadgeGrant(await request.json().catch(() => null), "company", slots)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const { error } = await supabase.from("mt_contract_badge").insert({
      contract_id: id,
      period: parsed.data.period,
      giver_role: "company",
      company_id: companyId,
      staff_id: state.staffId,
      badge: parsed.data.badge,
    })
    if (error?.code === "23505") return NextResponse.json({ error: "Энэ хугацаанд аль хэдийн badge өгсөн байна." }, { status: 409 })
    if (error) throw new Error(error.message)

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Give contract badge error:", error)
    return serverError()
  }
}
