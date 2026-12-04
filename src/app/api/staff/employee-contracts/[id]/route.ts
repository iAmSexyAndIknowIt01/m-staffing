import { NextResponse } from "next/server"
import {
  getCompanies,
  getStaffContract,
  getStaffEmail,
  notFound,
  serverError,
  stripExtensionNotes,
  unauthorized,
  withSignedUrls,
} from "@/lib/employeeContractServer"

export const revalidate = 0

interface RouteParams {
  params: Promise<{ id: string }>
}

// Ажилтны гэрээний дэлгэрэнгүй — зөвхөн өөрийн имэйлээр бүртгэгдсэн гэрээ
export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const { id } = await params
    const email = await getStaffEmail()
    if (!email) return unauthorized()

    const contract = await getStaffContract(id, email)
    if (!contract) return notFound()

    const extensions = stripExtensionNotes(contract.extensions)
    const [signed, companies] = await Promise.all([
      withSignedUrls([...(contract.files ?? []), ...extensions.flatMap((e) => e.files ?? [])]),
      getCompanies([contract.company_id]),
    ])
    const byPath = new Map(signed.map((f) => [f.path, f]))
    const sign = (files: typeof contract.files) => (files ?? []).map((f) => byPath.get(f.path) ?? { ...f, url: null })

    return NextResponse.json({
      data: {
        ...contract,
        files: sign(contract.files),
        extensions: extensions.map((e) => ({ ...e, files: sign(e.files) })),
        company: companies.get(contract.company_id) ?? null,
      },
    })
  } catch (error) {
    console.error("GET staff employee contract error:", error)
    return serverError()
  }
}
