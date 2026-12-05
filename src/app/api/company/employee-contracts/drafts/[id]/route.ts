import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { parseDraft, type DraftData } from "@/lib/employeeContracts"
import { getCompanyId, removeFiles, serverError, unauthorized, withSignedUrls } from "@/lib/employeeContractServer"

export const revalidate = 0

interface RouteParams {
  params: Promise<{ id: string }>
}

const notFound = () => NextResponse.json({ error: "Ноорог олдсонгүй." }, { status: 404 })

async function getDraft(id: string, companyId: string): Promise<{ id: string; data: DraftData; updated_at: string } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data, error } = await supabase
    .from("mt_employee_contract_draft")
    .select("id, data, updated_at")
    .eq("id", id)
    .eq("company_id", companyId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return data as { id: string; data: DraftData; updated_at: string } | null
}

// 1. Ноорогийг үргэлжлүүлэхэд ачаалах (файлуудыг signed URL-тай)
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const draft = await getDraft(id, companyId)
    if (!draft) return notFound()
    const files = await withSignedUrls(draft.data.files ?? [])
    return NextResponse.json({ data: { ...draft, data: { ...draft.data, files } } })
  } catch (error) {
    console.error("GET employee contract draft error:", error)
    return serverError()
  }
}

// 2. Автомат хадгалалт — хасагдсан хуудсуудыг storage-оос устгана
export async function PUT(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const draft = await getDraft(id, companyId)
    if (!draft) return notFound()

    const parsed = parseDraft(await request.json().catch(() => null), companyId)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const updatedAt = new Date().toISOString()
    const { error } = await supabase
      .from("mt_employee_contract_draft")
      .update({ data: parsed.data, updated_at: updatedAt })
      .eq("id", id)
      .eq("company_id", companyId)
    if (error) throw new Error(error.message)

    const kept = new Set(parsed.data.files.map((f) => f.path))
    await removeFiles((draft.data.files ?? []).map((f) => f.path).filter((p) => !kept.has(p)))

    return NextResponse.json({ updated_at: updatedAt })
  } catch (error) {
    console.error("PUT employee contract draft error:", error)
    return serverError()
  }
}

// 3. Ноорог устгах (хуулсан хуудсуудтай нь)
export async function DELETE(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const draft = await getDraft(id, companyId)
    if (!draft) return notFound()

    const { error } = await supabase.from("mt_employee_contract_draft").delete().eq("id", id).eq("company_id", companyId)
    if (error) throw new Error(error.message)

    await removeFiles((draft.data.files ?? []).map((f) => f.path))
    return NextResponse.json({ message: "Ноорог устгагдлаа" })
  } catch (error) {
    console.error("DELETE employee contract draft error:", error)
    return serverError()
  }
}
