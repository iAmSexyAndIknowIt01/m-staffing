import { NextResponse } from "next/server"
import { CONTRACT_FILE_TYPES, MAX_CONTRACT_FILE_SIZE, contractFilePath } from "@/lib/employeeContracts"
import { getCompanyId, serverError, storage, unauthorized } from "@/lib/employeeContractServer"

export const revalidate = 0

// Гэрээний файл хуулах нэг удаагийн signed URL.
// Vercel-ийн хүсэлтийн хэмжээний хязгаараас (4.5MB) болж файл энэ сервэрээр дамжихгүй —
// хөтөч Supabase Storage руу шууд хуулна. Файлын төрөл, хэмжээг bucket бас хязгаарладаг.
export async function POST(request: Request) {
  try {
    const companyId = await getCompanyId()
    if (!companyId) return unauthorized()

    const body = (await request.json().catch(() => null)) as { type?: unknown; size?: unknown } | null
    const type = typeof body?.type === "string" ? body.type : ""
    if (!CONTRACT_FILE_TYPES[type]) {
      return NextResponse.json({ error: "Зөвхөн JPG, PNG, WEBP зураг эсвэл PDF хуулах боломжтой." }, { status: 400 })
    }
    if (typeof body?.size !== "number" || body.size <= 0 || body.size > MAX_CONTRACT_FILE_SIZE) {
      return NextResponse.json({ error: "Файлын хэмжээ 10MB-аас ихгүй байх ёстой." }, { status: 400 })
    }

    const path = contractFilePath(companyId, crypto.randomUUID(), type)!
    const { data, error } = await storage().createSignedUploadUrl(path)
    if (error || !data) throw new Error(error?.message ?? "signed upload url")

    return NextResponse.json({ path: data.path, signedUrl: data.signedUrl })
  } catch (error) {
    console.error("Employee contract upload url error:", error)
    return serverError()
  }
}
