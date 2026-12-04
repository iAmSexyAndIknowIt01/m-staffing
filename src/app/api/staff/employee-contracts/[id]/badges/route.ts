import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { badgeSlots, parseBadgeGrant } from "@/lib/contractBadges"
import { getContractBadges, getStaffContract, getStaffUser, notFound, serverError, unauthorized } from "@/lib/employeeContractServer"

export const revalidate = 0

interface RouteParams {
  params: Promise<{ id: string }>
}

const NOT_ACKNOWLEDGED = "Гэрээтэй танилцаж баталгаажуулсны дараа badge өгнө."

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const user = await getStaffUser()
    if (!user) return unauthorized()

    const contract = await getStaffContract(id, user.email)
    if (!contract) return notFound()

    const [given, received] = await Promise.all([getContractBadges(id, "staff"), getContractBadges(id, "company")])
    return NextResponse.json({
      slots: badgeSlots(contract, given),
      received,
      blocked: contract.acknowledged_at ? null : NOT_ACKNOWLEDGED,
    })
  } catch (error) {
    console.error("Get staff contract badges error:", error)
    return serverError()
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const user = await getStaffUser()
    if (!user) return unauthorized()

    const contract = await getStaffContract(id, user.email)
    if (!contract) return notFound()
    if (!contract.acknowledged_at) return NextResponse.json({ error: NOT_ACKNOWLEDGED }, { status: 400 })

    const slots = badgeSlots(contract, await getContractBadges(id, "staff"))
    const parsed = parseBadgeGrant(await request.json().catch(() => null), "staff", slots)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const { error } = await supabase.from("mt_contract_badge").insert({
      contract_id: id,
      period: parsed.data.period,
      giver_role: "staff",
      company_id: contract.company_id,
      staff_id: user.id,
      badge: parsed.data.badge,
    })
    if (error?.code === "23505") return NextResponse.json({ error: "Энэ хугацаанд аль хэдийн badge өгсөн байна." }, { status: 409 })
    if (error) throw new Error(error.message)

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Give staff contract badge error:", error)
    return serverError()
  }
}
