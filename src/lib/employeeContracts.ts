// Ажилтантай байгуулсан гэрээний архив (mt_employee_contract).
// Гэрээг систем үүсгэхгүй: компани өөрийн гэрээний зураг/PDF-ийг хуулж, үндсэн мэдээллийг гараар оруулна.
// Клиент болон сервер хоёулаа ашиглана (DB, storage-д хандахгүй).

export const EMPLOYEE_CONTRACT_BUCKET = "employee-contracts"
export const MAX_CONTRACT_FILES = 20
export const MAX_CONTRACT_FILE_SIZE = 10 * 1024 * 1024 // 10MB (bucket-ийн хязгаартай ижил)
// Гэрээ удахгүй дуусна гэж тэмдэглэх хоног
export const EXPIRING_SOON_DAYS = 30

export const CONTRACT_FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
}

export const GENDER_LABELS = { male: "Эрэгтэй", female: "Эмэгтэй" } as const
export type Gender = keyof typeof GENDER_LABELS

export interface ContractFile {
  path: string
  name: string
  type: string
  size: number
}

export interface EmployeeContractInput {
  employee_name: string
  gender: Gender
  birth_date: string
  position: string
  // Ажилтны MStaffing бүртгэлийн имэйл (заавал биш) — ажилтан гэрээгээ харах түлхүүр
  employee_email: string | null
  start_date: string
  end_date: string | null
  note: string | null
  files: ContractFile[]
}

// Нэг удаагийн сунгалт: өмнөх дуусах огноо, шинэ огноо, нэмэлт гэрээний хуудсууд
export interface ContractExtension {
  id: string
  previous_end_date: string
  new_end_date: string
  note: string | null
  files: ContractFile[]
  created_at: string
}

export const MAX_EXTENSIONS = 50

export interface EmployeeContract extends EmployeeContractInput {
  id: string
  extensions?: ContractExtension[]
  // Ажилтан гэрээтэй танилцсанаа баталгаажуулсан огноо
  acknowledged_at?: string | null
  created_at: string
  updated_at: string
}

type Result = { ok: true; data: EmployeeContractInput } | { ok: false; error: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Имэйлийг харьцуулахад тохиромжтой хэлбэрт (жижиг үсэг, зайгүй)
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

export function isValidEmail(value: string): boolean {
  return value.length <= 254 && EMAIL_RE.test(value)
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// "YYYY-MM-DD" бодит огноо эсэх (2026-02-30 г.м.-ийг хүлээж авахгүй)
export function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

// Улаанбаатарын цагаар өнөөдрийн огноо "YYYY-MM-DD"
export function todayUB(now = new Date()): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function text(value: unknown, max: number): string | null | undefined {
  if (value === undefined || value === null) return null
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  if (trimmed.length > max) return undefined
  return trimmed || null
}

// Хуулсан файлын зам тухайн компанийн хавтсанд, бидний үүсгэсэн хэлбэрээр байх ёстой
export function isOwnContractPath(path: unknown, companyId: string): path is string {
  if (typeof path !== "string") return false
  const prefix = `${companyId}/`
  if (!path.startsWith(prefix)) return false
  return /^[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/.test(path.slice(prefix.length))
}

export function contractFilePath(companyId: string, id: string, type: string): string | null {
  const ext = CONTRACT_FILE_TYPES[type]
  return ext ? `${companyId}/${id}.${ext}` : null
}

export function parseFiles(value: unknown, companyId: string): ContractFile[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_CONTRACT_FILES) return undefined
  const seen = new Set<string>()
  const files: ContractFile[] = []
  for (const item of value) {
    if (!item || typeof item !== "object") return undefined
    const f = item as Record<string, unknown>
    if (!isOwnContractPath(f.path, companyId) || seen.has(f.path)) return undefined
    if (typeof f.type !== "string" || !CONTRACT_FILE_TYPES[f.type]) return undefined
    if (!f.path.endsWith(`.${CONTRACT_FILE_TYPES[f.type]}`)) return undefined
    const size = typeof f.size === "number" && Number.isFinite(f.size) && f.size >= 0 ? Math.round(f.size) : 0
    const name = typeof f.name === "string" && f.name.trim() ? f.name.trim().slice(0, 200) : "Гэрээ"
    seen.add(f.path)
    files.push({ path: f.path, name, type: f.type, size })
  }
  return files
}

export function parseEmployeeContract(input: unknown, companyId: string, today = todayUB()): Result {
  if (!input || typeof input !== "object") return { ok: false, error: "Мэдээлэл дутуу байна." }
  const body = input as Record<string, unknown>

  const name = text(body.employee_name, 150)
  if (!name) return { ok: false, error: "Ажилтны нэрийг оруулна уу." }

  if (body.gender !== "male" && body.gender !== "female") return { ok: false, error: "Хүйсийг сонгоно уу." }

  if (!isValidDate(body.birth_date)) return { ok: false, error: "Төрсөн огноог оруулна уу." }
  if (body.birth_date < "1900-01-01" || body.birth_date > today) {
    return { ok: false, error: "Төрсөн огноо буруу байна." }
  }

  const position = text(body.position, 150)
  if (!position) return { ok: false, error: "Албан тушаалыг оруулна уу." }

  let email: string | null = null
  if (typeof body.employee_email === "string" && body.employee_email.trim()) {
    email = normalizeEmail(body.employee_email)
    if (!isValidEmail(email)) return { ok: false, error: "Ажилтны имэйл буруу байна." }
  } else if (body.employee_email !== undefined && body.employee_email !== null && body.employee_email !== "") {
    return { ok: false, error: "Ажилтны имэйл буруу байна." }
  }

  if (!isValidDate(body.start_date)) return { ok: false, error: "Гэрээний эхлэх огноог оруулна уу." }
  let endDate: string | null = null
  if (body.end_date !== undefined && body.end_date !== null && body.end_date !== "") {
    if (!isValidDate(body.end_date)) return { ok: false, error: "Гэрээний дуусах огноо буруу байна." }
    if (body.end_date < body.start_date) {
      return { ok: false, error: "Дуусах огноо эхлэх огнооноос өмнө байж болохгүй." }
    }
    endDate = body.end_date
  }

  const note = text(body.note, 2000)
  if (note === undefined) return { ok: false, error: "Тэмдэглэл 2000 тэмдэгтээс ихгүй байна." }

  const files = parseFiles(body.files, companyId)
  if (!files) return { ok: false, error: "Гэрээний файл буруу байна." }
  if (files.length === 0) return { ok: false, error: "Гэрээний зураг эсвэл PDF-ийг хуулна уу." }

  return {
    ok: true,
    data: {
      employee_name: name,
      gender: body.gender,
      birth_date: body.birth_date,
      position,
      employee_email: email,
      start_date: body.start_date,
      end_date: endDate,
      note,
      files,
    },
  }
}

// ---------------------------------------------------------------------
// Сунгалт
// ---------------------------------------------------------------------

type ExtensionResult =
  | { ok: true; data: { new_end_date: string; note: string | null; files: ContractFile[] } }
  | { ok: false; error: string }

export function parseExtension(
  input: unknown,
  contract: { end_date: string | null; extensions?: ContractExtension[] },
  companyId: string
): ExtensionResult {
  if (!input || typeof input !== "object") return { ok: false, error: "Мэдээлэл дутуу байна." }
  const body = input as Record<string, unknown>
  if (!contract.end_date) return { ok: false, error: "Хугацаагүй гэрээг сунгах шаардлагагүй." }
  if ((contract.extensions?.length ?? 0) >= MAX_EXTENSIONS) return { ok: false, error: "Сунгалтын тоо хэтэрсэн байна." }
  if (!isValidDate(body.new_end_date)) return { ok: false, error: "Шинэ дуусах огноог оруулна уу." }
  if (body.new_end_date <= contract.end_date) {
    return { ok: false, error: "Шинэ дуусах огноо одоогийн дуусах огнооноос хойш байх ёстой." }
  }
  const note = text(body.note, 500)
  if (note === undefined) return { ok: false, error: "Тэмдэглэл 500 тэмдэгтээс ихгүй байна." }
  const files = parseFiles(body.files ?? [], companyId)
  if (!files) return { ok: false, error: "Нэмэлт гэрээний файл буруу байна." }
  return { ok: true, data: { new_end_date: body.new_end_date, note, files } }
}

// Анхны гэрээний дуусах огноо (сунгалтаас өмнөх)
export function originalEndDate(c: { end_date: string | null; extensions?: ContractExtension[] }): string | null {
  return c.extensions?.length ? c.extensions[0].previous_end_date : c.end_date
}

// ---------------------------------------------------------------------
// Ноорог — бүрэн биш байж болно, зөвхөн хэмжээ, файлын замыг шалгана
// ---------------------------------------------------------------------

export interface DraftValues {
  employee_name: string
  gender: Gender | ""
  birth_date: string
  position: string
  employee_email: string
  start_date: string
  end_date: string
  note: string
}

export interface DraftData {
  values: DraftValues
  indefinite: boolean
  files: ContractFile[]
}

export const MAX_DRAFTS = 20

export const EMPTY_DRAFT_VALUES: DraftValues = {
  employee_name: "",
  gender: "",
  birth_date: "",
  position: "",
  employee_email: "",
  start_date: "",
  end_date: "",
  note: "",
}

const DRAFT_LIMITS: Record<keyof DraftValues, number> = {
  employee_name: 150,
  gender: 10,
  birth_date: 10,
  position: 150,
  employee_email: 254,
  start_date: 10,
  end_date: 10,
  note: 2000,
}

export function parseDraft(input: unknown, companyId: string): { ok: true; data: DraftData } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Ноорог буруу байна." }
  const body = input as Record<string, unknown>
  const raw = (body.values && typeof body.values === "object" ? body.values : {}) as Record<string, unknown>
  const values = { ...EMPTY_DRAFT_VALUES }
  for (const key of Object.keys(DRAFT_LIMITS) as (keyof DraftValues)[]) {
    const v = raw[key]
    if (v === undefined || v === null) continue
    if (typeof v !== "string" || v.length > DRAFT_LIMITS[key]) return { ok: false, error: "Ноорогийн утга хэт урт байна." }
    ;(values as Record<string, string>)[key] = v
  }
  if (values.gender && values.gender !== "male" && values.gender !== "female") values.gender = ""
  const files = parseFiles(body.files ?? [], companyId)
  if (!files) return { ok: false, error: "Ноорогийн файл буруу байна." }
  return { ok: true, data: { values, indefinite: body.indefinite === true, files } }
}

// Ноорогт хадгалах зүйл байгаа эсэх (хоосон ноорог үүсгэхгүй)
export function isDraftEmpty(d: DraftData): boolean {
  return d.files.length === 0 && Object.values(d.values).every((v) => !v.trim())
}

export type ContractStatus = "upcoming" | "active" | "expiring" | "expired"

export const CONTRACT_STATUS: Record<ContractStatus, { label: string; className: string }> = {
  upcoming: { label: "Эхлээгүй", className: "bg-sky-50 text-sky-700 border-sky-100" },
  active: { label: "Хүчинтэй", className: "bg-emerald-50 text-emerald-700 border-emerald-100" },
  expiring: { label: "Удахгүй дуусна", className: "bg-amber-50 text-amber-700 border-amber-100" },
  expired: { label: "Дууссан", className: "bg-slate-100 text-slate-500 border-slate-200" },
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function getContractStatus(c: { start_date: string; end_date: string | null }, today = todayUB()): ContractStatus {
  if (today < c.start_date) return "upcoming"
  if (!c.end_date) return "active"
  if (today > c.end_date) return "expired"
  if (c.end_date <= addDays(today, EXPIRING_SOON_DAYS)) return "expiring"
  return "active"
}

// Хоёр огнооны хоорондох хоног (b - a)
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
}

// Гэрээний хугацааны явц: өнгөрсөн хувь, үлдсэн хоног (хугацаагүй бол null)
export function contractProgress(c: { start_date: string; end_date: string | null }, today = todayUB()) {
  if (!c.end_date) return { percent: null, daysLeft: null, daysToStart: Math.max(0, daysBetween(today, c.start_date)) }
  const total = Math.max(1, daysBetween(c.start_date, c.end_date))
  const elapsed = Math.min(total, Math.max(0, daysBetween(c.start_date, today)))
  return {
    percent: Math.round((elapsed / total) * 100),
    daysLeft: daysBetween(today, c.end_date),
    daysToStart: Math.max(0, daysBetween(today, c.start_date)),
  }
}

// Явцын товч тайлбар: "12 хоног үлдсэн", "5 хоногийн өмнө дууссан", "3 хоногийн дараа эхэлнэ"
export function progressLabel(c: { start_date: string; end_date: string | null }, today = todayUB()): string {
  const p = contractProgress(c, today)
  if (p.daysToStart > 0) return `${p.daysToStart} хоногийн дараа эхэлнэ`
  if (p.daysLeft === null) return "Хугацаагүй"
  if (p.daysLeft < 0) return `${-p.daysLeft} хоногийн өмнө дууссан`
  if (p.daysLeft === 0) return "Өнөөдөр дуусна"
  return `${p.daysLeft} хоног үлдсэн`
}

// Эхлэх огнооноос N сарын дараах өдрийн өмнөх өдөр (жишээ: 2026-01-15 + 3 сар -> 2026-04-14)
export function addMonths(start: string, months: number): string {
  const [y, m, d] = start.split("-").map(Number)
  const target = new Date(Date.UTC(y, m - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, lastDay))
  target.setUTCDate(target.getUTCDate() - 1)
  return target.toISOString().slice(0, 10)
}

// "Батын Болд" -> "ББ"
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2)).toUpperCase()
}

// "2026-12-01" -> "2026.12.01"
export function formatDate(value: string | null | undefined): string {
  return value ? value.replace(/-/g, ".") : ""
}

export function formatPeriod(c: { start_date: string; end_date: string | null }): string {
  return `${formatDate(c.start_date)} – ${c.end_date ? formatDate(c.end_date) : "хугацаагүй"}`
}

// Бүтэн нас
export function ageOn(birthDate: string, today = todayUB()): number {
  const [by, bm, bd] = birthDate.split("-").map(Number)
  const [ty, tm, td] = today.split("-").map(Number)
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0)
}

export function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
