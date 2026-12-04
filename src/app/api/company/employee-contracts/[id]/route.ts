import { NextResponse } from "next/server"
import { supabase } from "@/lib/supabase"
import { parseEmployeeContract } from "@/lib/employeeContracts"
import {
  allContractPaths,
  filesExist,
  getCompanyContract,
  getCompanyId,
  notFound,
  staffAccountExists,
  removeFiles,
  serverError,
  unauthorized,
  withSignedUrls,
} from "@/lib/employeeContractServer"

export const revalidate = 0

interface RouteParams {
  params: Promise<{ id: string }>
}

// 1. Гэрээний дэлгэрэнгүй (файлуудыг 1 цагийн signed URL-тай)
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const contract = await getCompanyContract(id, companyId)
    if (!contract) return notFound()

    const extensions = contract.extensions ?? []
    // Үндсэн болон сунгалтын хуудсуудыг нэг хүсэлтээр signed URL болгоно
    const staffRegistered = contract.employee_email ? await staffAccountExists(contract.employee_email).catch(() => false) : false
    const signed = await withSignedUrls([...(contract.files ?? []), ...extensions.flatMap((e) => e.files ?? [])])
    const byPath = new Map(signed.map((f) => [f.path, f]))
    const sign = (files: typeof contract.files) => (files ?? []).map((f) => byPath.get(f.path) ?? { ...f, url: null })

    return NextResponse.json({
      data: {
        ...contract,
        files: sign(contract.files),
        extensions: extensions.map((e) => ({ ...e, files: sign(e.files) })),
        staff_registered: staffRegistered,
      },
    })
  } catch (error) {
    console.error("GET employee contract error:", error)
    return serverError()
  }
}

// 2. Гэрээ засах — хасагдсан файлуудыг storage-оос устгана
export async function PUT(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const existing = await getCompanyContract(id, companyId)
    if (!existing) return notFound()

    const parsed = parseEmployeeContract(await request.json().catch(() => null), companyId)
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

    const oldPaths = new Set((existing.files ?? []).map((f) => f.path))
    const added = parsed.data.files.filter((f) => !oldPaths.has(f.path))
    if (!(await filesExist(added))) {
      return NextResponse.json({ error: "Хуулсан файл олдсонгүй. Дахин хуулна уу." }, { status: 400 })
    }

    // Имэйл эсвэл гэрээний хуудас өөрчлөгдвөл ажилтан дахин танилцана
    const sameFiles =
      parsed.data.files.length === (existing.files ?? []).length && parsed.data.files.every((f, i) => existing.files[i]?.path === f.path)
    const reacknowledge = parsed.data.employee_email !== (existing.employee_email ?? null) || !sameFiles

    const { error } = await supabase
      .from("mt_employee_contract")
      .update({ ...parsed.data, ...(reacknowledge ? { acknowledged_at: null } : {}), updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("company_id", companyId)
    if (error) throw new Error(error.message)

    const kept = new Set(parsed.data.files.map((f) => f.path))
    await removeFiles([...oldPaths].filter((p) => !kept.has(p)))

    return NextResponse.json({ message: "Амжилттай хадгаллаа" })
  } catch (error) {
    console.error("PUT employee contract error:", error)
    return serverError()
  }
}

// 3. Гэрээ устгах (файлуудтай нь)
export async function DELETE(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const existing = await getCompanyContract(id, companyId)
    if (!existing) return notFound()

    const { error } = await supabase.from("mt_employee_contract").delete().eq("id", id).eq("company_id", companyId)
    if (error) throw new Error(error.message)

    await removeFiles(allContractPaths(existing))
    return NextResponse.json({ message: "Гэрээ устгагдлаа" })
  } catch (error) {
    console.error("DELETE employee contract error:", error)
    return serverError()
  }
}
