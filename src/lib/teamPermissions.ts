import { CONTRACTS_ENABLED } from "@/lib/features"

// Компанийн багийн гишүүдийн эрх.
// Модуль бүр дээр 3 төрлийн эрх: харах (view), засах (edit), шинээр үүсгэх (create).
// Засах, үүсгэх эрх нь харах эрхийг агуулна (харахгүйгээр засах боломжгүй).
// Компанийн эзэн (бүртгүүлсэн акаунт) бүх эрхтэй бөгөөд багийн гишүүдийг зөвхөн эзэн удирдана.
//
// Энэ файлыг proxy.ts (сервер) болон клиент компонентууд хоёулаа ашиглана — сервер код импортлохгүй.

export const TEAM_ACTIONS = ["view", "edit", "create"] as const
export type TeamAction = (typeof TEAM_ACTIONS)[number]

export const TEAM_ACTION_LABELS: Record<TeamAction, string> = {
  view: "Харах",
  edit: "Засах",
  create: "Шинээр үүсгэх",
}

export const TEAM_MODULES = [
  { key: "jobs", label: "Ажлын зар", description: "Зар нийтлэх, засах, сунгах" },
  { key: "applicants", label: "Анкет", description: "Ирсэн анкет, CV үзэх, шатыг өөрчлөх" },
  { key: "staffSearch", label: "Ажилтан хайх", description: "Ажил хайгч хайх, холбоо барих мэдээлэл нээх" },
  { key: "employeeContracts", label: "Гэрээ", description: "Ажилтны гэрээний архив, сунгалт, badge" },
  { key: "contracts", label: "Цахим гэрээ", description: "Цахим гэрээ, гэрээний загвар" },
  { key: "profile", label: "Компанийн профайл", description: "Компанийн мэдээлэл, лого засах" },
  { key: "billing", label: "Төлбөр, багц", description: "Токены үлдэгдэл, нэхэмжлэх, багц авах" },
] as const

export type TeamModule = (typeof TEAM_MODULES)[number]["key"]

// Цахим гэрээ түр нуугдсан үед тэр модулийг эрхийн жагсаалтад харуулахгүй
export const VISIBLE_TEAM_MODULES = TEAM_MODULES.filter((m) => CONTRACTS_ENABLED || m.key !== "contracts")

export type ModulePermission = Record<TeamAction, boolean>
export type TeamPermissions = Record<TeamModule, ModulePermission>

// Зарим модульд тухайн үйлдэл утгагүй (ж: профайлыг «шинээр үүсгэх» гэж байхгүй).
// UI-д тэр нүдийг идэвхгүй харуулна.
export const UNSUPPORTED_ACTIONS: Partial<Record<TeamModule, TeamAction[]>> = {
  profile: ["create"],
  billing: ["edit"],
}

export function isActionSupported(module: TeamModule, action: TeamAction): boolean {
  return !UNSUPPORTED_ACTIONS[module]?.includes(action)
}

export function emptyPermissions(): TeamPermissions {
  return Object.fromEntries(
    TEAM_MODULES.map((m) => [m.key, { view: false, edit: false, create: false }])
  ) as TeamPermissions
}

export function fullPermissions(): TeamPermissions {
  return Object.fromEntries(
    TEAM_MODULES.map((m) => [
      m.key,
      { view: true, edit: isActionSupported(m.key, "edit"), create: isActionSupported(m.key, "create") },
    ])
  ) as TeamPermissions
}

// DB / хүсэлтээс ирсэн утгыг цэвэрлэнэ: үл мэдэх түлхүүрийг хаяж, засах/үүсгэх нь харахыг агуулна
export function normalizePermissions(raw: unknown): TeamPermissions {
  const result = emptyPermissions()
  if (!raw || typeof raw !== "object") return result
  const source = raw as Record<string, unknown>
  for (const { key } of TEAM_MODULES) {
    const entry = source[key]
    if (!entry || typeof entry !== "object") continue
    const value = entry as Record<string, unknown>
    const edit = value.edit === true && isActionSupported(key, "edit")
    const create = value.create === true && isActionSupported(key, "create")
    result[key] = { view: value.view === true || edit || create, edit, create }
  }
  return result
}

export function hasAnyPermission(perms: TeamPermissions): boolean {
  return TEAM_MODULES.some(({ key }) => perms[key].view)
}

// perms === null — компанийн эзэн (бүх эрхтэй)
export function can(perms: TeamPermissions | null | undefined, module: TeamModule, action: TeamAction): boolean {
  if (perms === null || perms === undefined) return true
  return perms[module]?.[action] === true
}

// ---------------------------------------------------------------------------
// Замаар шаардагдах эрхийг тодорхойлох (proxy.ts ашиглана)
// ---------------------------------------------------------------------------

export type Requirement =
  | { kind: "any" } // багийн гишүүн бүрт нээлттэй
  | { kind: "owner" } // зөвхөн компанийн эзэн
  | { kind: "perm"; module: TeamModule; actions: TeamAction[] } // actions-ийн аль нэг нь байхад хангалттай

const ANY: Requirement = { kind: "any" }
const OWNER: Requirement = { kind: "owner" }
const perm = (module: TeamModule, ...actions: TeamAction[]): Requirement => ({ kind: "perm", module, actions })

type MethodMap = Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Requirement>>

// Дарааллаар нь шалгана — эхний таарсан мөрийг авна. [^/]+ — ID.
const API_RULES: [RegExp, MethodMap][] = [
  [/^\/api\/company\/team(\/|$)/, { GET: OWNER, POST: OWNER, PUT: OWNER, PATCH: OWNER, DELETE: OWNER }],
  [/^\/api\/settings\//, { GET: OWNER, POST: OWNER, PUT: OWNER, PATCH: OWNER, DELETE: OWNER }],
  [/^\/api\/company\/(dashboard|tips|check-approval)\/?$/, { GET: ANY }],

  // Ажлын зар
  [/^\/api\/jobs\/?$/, { GET: perm("jobs", "view"), POST: perm("jobs", "create") }],
  [/^\/api\/jobs\/[^/]+\/renew\/?$/, { POST: perm("jobs", "edit") }],
  [/^\/api\/jobs\/[^/]+\/?$/, { GET: perm("jobs", "view"), PUT: perm("jobs", "edit"), PATCH: perm("jobs", "edit"), DELETE: perm("jobs", "edit") }],

  // Анкет
  [/^\/api\/company\/jobrequest\/?$/, { GET: perm("applicants", "view"), PUT: perm("applicants", "edit") }],
  [/^\/api\/company\/jobrequest\/[^/]+\/?$/, { GET: perm("applicants", "view") }],
  [/^\/api\/company\/(staffprofile|cvView)\/?$/, { GET: perm("applicants", "view"), POST: perm("applicants", "view") }],

  // Ажилтан хайх
  [/^\/api\/company\/searchStaff\/contact\/?$/, { GET: perm("staffSearch", "view"), POST: perm("staffSearch", "create") }],
  [/^\/api\/company\/searchStaff(\/profile)?\/?$/, { GET: perm("staffSearch", "view") }],

  // Компанийн профайл (GET-ийг зар нийтлэх форм ч ашигладаг — компанийн нийтийн мэдээлэл)
  [/^\/api\/company\/profile\/?$/, { GET: ANY, PUT: perm("profile", "edit") }],
  [/^\/api\/company\/profile\/[^/]+\/?$/, { GET: ANY, PUT: perm("profile", "edit") }],
  [/^\/api\/upload\/?$/, { POST: perm("profile", "edit") }],

  // Ажилтны гэрээ
  [/^\/api\/company\/employee-contracts\/?$/, { GET: perm("employeeContracts", "view"), POST: perm("employeeContracts", "create") }],
  [/^\/api\/company\/employee-contracts\/drafts(\/[^/]+)?\/?$/, {
    GET: perm("employeeContracts", "view"),
    POST: perm("employeeContracts", "create"),
    PUT: perm("employeeContracts", "create"),
    PATCH: perm("employeeContracts", "create"),
    DELETE: perm("employeeContracts", "create"),
  }],
  [/^\/api\/company\/employee-contracts\/upload-url\/?$/, { POST: perm("employeeContracts", "create", "edit") }],
  [/^\/api\/company\/employee-contracts\/[^/]+\/(extend|badges)\/?$/, { GET: perm("employeeContracts", "view"), POST: perm("employeeContracts", "edit") }],
  [/^\/api\/company\/employee-contracts\/[^/]+\/?$/, {
    GET: perm("employeeContracts", "view"),
    PUT: perm("employeeContracts", "edit"),
    PATCH: perm("employeeContracts", "edit"),
    DELETE: perm("employeeContracts", "edit"),
  }],

  // Цахим гэрээ
  [/^\/api\/company\/contracts\/(candidates|summary)\/?$/, { GET: perm("contracts", "view") }],
  [/^\/api\/company\/contracts\/templates\/?$/, { GET: perm("contracts", "view"), POST: perm("contracts", "create") }],
  [/^\/api\/company\/contracts\/templates\/[^/]+\/?$/, { PUT: perm("contracts", "edit"), DELETE: perm("contracts", "edit") }],
  [/^\/api\/company\/contracts\/?$/, { GET: perm("contracts", "view"), POST: perm("contracts", "create") }],
  [/^\/api\/company\/contracts\/[^/]+\/?$/, { GET: perm("contracts", "view"), PUT: perm("contracts", "edit"), PATCH: perm("contracts", "edit") }],

  // Төлбөр
  [/^\/api\/company\/billing\/(lots|tokens)\/?$/, { GET: perm("billing", "view") }],
  [/^\/api\/company\/billing\/upgrade\/?$/, { GET: perm("billing", "view"), POST: perm("billing", "create") }],
]

const PAGE_RULES: [RegExp, Requirement][] = [
  [/^\/dashboard\/company\/post-job\/add\/?$/, perm("jobs", "create")],
  [/^\/dashboard\/company\/post-job\/edit\//, perm("jobs", "edit")],
  [/^\/dashboard\/company\/post-job\/[^/]+\/applicants\/?$/, perm("applicants", "view")],
  [/^\/dashboard\/company\/post-job(\/|$)/, perm("jobs", "view")],
  [/^\/dashboard\/company\/applicants(\/|$)/, perm("applicants", "view")],
  [/^\/dashboard\/company\/search-staff(\/|$)/, perm("staffSearch", "view")],
  [/^\/dashboard\/company\/employee-contracts\/new\/?$/, perm("employeeContracts", "create")],
  [/^\/dashboard\/company\/employee-contracts(\/|$)/, perm("employeeContracts", "view")],
  [/^\/dashboard\/company\/contracts(\/|$)/, perm("contracts", "view")],
  [/^\/dashboard\/company\/profile\/?$/, perm("profile", "view")],
  [/^\/dashboard\/company\/billing(\/|$)/, perm("billing", "view")],
]

// Багийн гишүүний API хүсэлтэд шаардагдах эрх. Жагсаалтад байхгүй /api/company/* болон
// тодорхойгүй method-ийг хаана (шинэ API нэмэхэд эрхийг энд заавал тодорхойлно).
export function apiRequirement(pathname: string, method: string): Requirement | null {
  for (const [re, methods] of API_RULES) {
    if (re.test(pathname)) return methods[method.toUpperCase() as keyof MethodMap] ?? null
  }
  if (pathname.startsWith("/api/company/")) return null
  return ANY
}

export function pageRequirement(pathname: string): Requirement {
  for (const [re, req] of PAGE_RULES) {
    if (re.test(pathname)) return req
  }
  return ANY
}

// perms === null — эзэн
export function satisfies(req: Requirement | null, perms: TeamPermissions | null): boolean {
  if (perms === null) return true
  if (!req) return false
  if (req.kind === "any") return true
  if (req.kind === "owner") return false
  return req.actions.some((a) => can(perms, req.module, a))
}

// Хажуугийн цэсний холбоос бүрт шаардагдах харах эрх
export function navAllowed(href: string, perms: TeamPermissions | null): boolean {
  return satisfies(pageRequirement(href), perms)
}
