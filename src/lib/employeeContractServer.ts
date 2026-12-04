import { NextResponse } from "next/server"
import { getSession } from "@/lib/session"
import { supabase } from "@/lib/supabase"
import {
  EMPLOYEE_CONTRACT_BUCKET,
  normalizeEmail,
  type ContractExtension,
  type ContractFile,
  type EmployeeContract,
} from "@/lib/employeeContracts"
import type { BadgeGiver, GivenBadge } from "@/lib/contractBadges"

// Гэрээний архивын сервер талын туслахууд (зөвхөн API route-оос)

export const EMPLOYEE_CONTRACT_COLUMNS =
  "id, employee_name, gender, birth_date, position, employee_email, start_date, end_date, note, files, extensions, acknowledged_at, created_at, updated_at"

// Файл харах signed URL-ийн хугацаа (секунд)
const VIEW_URL_TTL = 60 * 60

export const unauthorized = () => NextResponse.json({ error: "Хандах эрхгүй байна" }, { status: 401 })
export const notFound = () => NextResponse.json({ error: "Гэрээ олдсонгүй." }, { status: 404 })
export const serverError = () => NextResponse.json({ error: "Серверт алдаа гарлаа." }, { status: 500 })

export async function getCompanyId(): Promise<string | null> {
  const session = await getSession()
  return session?.userId && session.role === "company" ? session.userId : null
}

// Ажилтны нэвтэрсэн (бүртгүүлэхдээ баталгаажуулсан) имэйл — профайлын засагдах имэйл биш
export async function getStaffEmail(): Promise<string | null> {
  const session = await getSession()
  if (!session?.userId || session.role !== "staff" || !session.email) return null
  return normalizeEmail(session.email)
}

export async function getStaffUser(): Promise<{ id: string; email: string } | null> {
  const session = await getSession()
  if (!session?.userId || session.role !== "staff" || !session.email) return null
  return { id: session.userId, email: normalizeEmail(session.email) }
}

// Ажилтанд харуулах багана: компанийн дотоод тэмдэглэлийг оруулахгүй
export const STAFF_CONTRACT_COLUMNS =
  "id, company_id, employee_name, gender, birth_date, position, start_date, end_date, files, extensions, acknowledged_at, created_at, updated_at"

export async function getStaffContract(id: string, email: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data, error } = await supabase
    .from("mt_employee_contract")
    .select(STAFF_CONTRACT_COLUMNS)
    .eq("id", id)
    .eq("employee_email", email)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as (Omit<EmployeeContract, "note" | "employee_email"> & { company_id: string }) | null) ?? null
}

// Сунгалтын тэмдэглэл компанийн дотоод мэдээлэл тул ажилтанд нуух
export function stripExtensionNotes(extensions: ContractExtension[] = []): ContractExtension[] {
  return extensions.map((e) => ({ ...e, note: null }))
}

// Энэ имэйлээр бүртгэлтэй ажилтан байгаа эсэх (компанид мэдээлэл болгон харуулна)
export async function staffAccountExists(email: string): Promise<boolean> {
  return (await findStaffIdByEmail(email)) !== null
}

export async function findStaffIdByEmail(email: string): Promise<string | null> {
  // ilike-ийн тусгай тэмдэгтийг (_ %) энгийн тэмдэгт болгоно — том, жижиг үсэг ялгахгүй тэнцүү харьцуулалт
  const pattern = email.replace(/[\\%_]/g, (c) => `\\${c}`)
  const { data, error } = await supabase.from("mt_staff").select("id").ilike("email", pattern).limit(1)
  if (error) throw new Error(error.message)
  return data?.[0]?.id ?? null
}

// Тухайн гэрээнд нэг талын өгсөн badge-ууд
export async function getContractBadges(contractId: string, giver: BadgeGiver): Promise<GivenBadge[]> {
  const { data, error } = await supabase
    .from("mt_contract_badge")
    .select("period, badge, created_at")
    .eq("contract_id", contractId)
    .eq("giver_role", giver)
    .order("period")
  if (error) throw new Error(error.message)
  return (data ?? []) as GivenBadge[]
}

export function storage() {
  return supabase.storage.from(EMPLOYEE_CONTRACT_BUCKET)
}

export async function getCompanyContract(id: string, companyId: string): Promise<EmployeeContract | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data, error } = await supabase
    .from("mt_employee_contract")
    .select(EMPLOYEE_CONTRACT_COLUMNS)
    .eq("id", id)
    .eq("company_id", companyId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as EmployeeContract | null) ?? null
}

// Хуулсан гэж мэдэгдсэн файлууд storage-д бодитоор байгаа эсэх
export async function filesExist(files: ContractFile[]): Promise<boolean> {
  if (files.length === 0) return true
  const { data, error } = await storage().createSignedUrls(files.map((f) => f.path), 60)
  if (error || !data) return false
  return data.every((item) => !item.error && item.signedUrl)
}

export async function withSignedUrls(files: ContractFile[]): Promise<(ContractFile & { url: string | null })[]> {
  if (files.length === 0) return []
  const { data } = await storage().createSignedUrls(files.map((f) => f.path), VIEW_URL_TTL)
  const byPath = new Map((data ?? []).map((item) => [item.path, item.error ? null : item.signedUrl]))
  return files.map((f) => ({ ...f, url: byPath.get(f.path) ?? null }))
}

// Жагсаалтад: гэрээ бүрийн эхний зургийн хуудсыг жижиг зураг болгон харуулах signed URL
export async function firstPageThumbs(contracts: EmployeeContract[]): Promise<Map<string, string>> {
  const firstImage = new Map<string, string>()
  for (const c of contracts) {
    const img = (c.files ?? []).find((f) => f.type.startsWith("image/"))
    if (img) firstImage.set(c.id, img.path)
  }
  if (firstImage.size === 0) return new Map()
  const { data } = await storage().createSignedUrls([...firstImage.values()], VIEW_URL_TTL)
  const byPath = new Map((data ?? []).filter((d) => !d.error && d.signedUrl).map((d) => [d.path, d.signedUrl]))
  const result = new Map<string, string>()
  for (const [id, path] of firstImage) {
    const url = byPath.get(path)
    if (url) result.set(id, url)
  }
  return result
}

// Гэрээний бүх файл (үндсэн + сунгалтын хуудсууд)
export function allContractPaths(c: EmployeeContract): string[] {
  return [...(c.files ?? []), ...(c.extensions ?? []).flatMap((e) => e.files ?? [])].map((f) => f.path)
}

// Storage-оос файл устгах — алдаа гарсан ч бичлэгийн үйлдлийг зогсоохгүй
export async function removeFiles(paths: string[]) {
  if (paths.length === 0) return
  const { error } = await storage().remove(paths)
  if (error) console.error("Employee contract file remove error:", error.message)
}

// Гэрээ бүртгэсэн компанийн нэр, лого (ажилтанд харуулна)
export type ContractCompany = { id: string; company_name: string | null; logo_url: string | null }

export async function getCompanies(ids: string[]): Promise<Map<string, ContractCompany>> {
  if (ids.length === 0) return new Map()
  const { data } = await supabase.from("mt_company").select("id, company_name, logo_url").in("id", ids)
  return new Map((data ?? []).map((c) => [c.id, c as ContractCompany]))
}
