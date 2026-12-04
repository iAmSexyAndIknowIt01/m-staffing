import { todayUB, type ContractExtension } from "@/lib/employeeContracts"

// Гэрээний хугацаа дууссаны дараа ажил олгогч, ажилтан бие биедээ өгөх эерэг badge.
// Гэрээний үе бүр (анхны хугацаа + сунгалт бүр) дуусахад тал бүр нэг badge өгөх эрхтэй болно.

export type BadgeGiver = "company" | "staff"
// Badge хаанаас ирсэн: гэрээний нөгөө тал эсвэл систем
export type BadgeSource = BadgeGiver | "system"

export interface BadgeDef {
  label: string
  description: string
}

// Ажил олгогч ажилтанд өгнө
export const STAFF_BADGES = {
  punctual: { label: "Цагаа барьдаг", description: "Ажилдаа цагтаа ирж, хугацаандаа гүйцэтгэдэг" },
  positive: { label: "Эерэг ажилтан", description: "Багт эерэг уур амьсгал авчирдаг" },
  communicator: { label: "Харилцаа сайтай", description: "Хамт олон, үйлчлүүлэгчтэй сайхан харилцдаг" },
  attitude: { label: "Хандлага сайтай", description: "Ажилдаа идэвхтэй, хариуцлагатай ханддаг" },
  well_dressed: { label: "Цэвэрч, цэмцгэр", description: "Гадаад төрх, хувцаслалт нь үргэлж цэвэр нямбай" },
  fast_learner: { label: "Хурдан суралцдаг", description: "Шинэ зүйлийг богино хугацаанд эзэмшдэг" },
  team_player: { label: "Багийн тоглогч", description: "Бусдад тусалж, хамтран ажиллах дуртай" },
  reliable: { label: "Найдвартай", description: "Даалгасан ажлыг заавал гүйцэтгэдэг" },
} satisfies Record<string, BadgeDef>

// Ажилтан ажил олгогчид өгнө
export const COMPANY_BADGES = {
  great_place: { label: "Ажиллахад таатай", description: "Ажлын орчин нь тав тухтай, аюулгүй" },
  positive_env: { label: "Эерэг орчин", description: "Хамт олны уур амьсгал эерэг, найрсаг" },
  on_time_leave: { label: "Цагтаа тардаг", description: "Илүү цагаар үлдээдэггүй, ажлын цагийг хүндэтгэдэг" },
  fair_pay: { label: "Цалингаа цагт нь олгодог", description: "Цалин, урамшууллыг цаг хугацаанд нь өгдөг" },
  supportive: { label: "Дэмжлэгтэй удирдлага", description: "Удирдлага нь ажилтнаа сонсож, дэмждэг" },
  growth: { label: "Хөгжих боломжтой", description: "Сургалт, албан тушаал ахих боломж олгодог" },
  respectful: { label: "Хүндэтгэлтэй харьцдаг", description: "Ажилтан бүрийг хүндэтгэж, шударга ханддаг" },
  clear_tasks: { label: "Ажил нь ойлгомжтой", description: "Үүрэг, зааварчилгаа нь тодорхой" },
} satisfies Record<string, BadgeDef>

// Системээс автоматаар өгнө (гэрээнээс хамааралгүй)
export const SYSTEM_BADGES = {
  first_job_search: { label: "Анхны алхам", description: "Профайлаа 100% бөглөж, ажил хайж эхэлсэн" },
  first_staff_search: { label: "Анхны алхам", description: "Профайлаа 100% бөглөж, ажилтан хайж эхэлсэн" },
} satisfies Record<string, BadgeDef>

export type SystemBadgeKey = keyof typeof SYSTEM_BADGES

export type StaffBadgeKey = keyof typeof STAFF_BADGES
export type CompanyBadgeKey = keyof typeof COMPANY_BADGES
export type BadgeKey = StaffBadgeKey | CompanyBadgeKey

// Өгөгч талаас хамаарч сонгох badge-ийн жагсаалт (компани → ажилтны badge, ажилтан → компанийн badge)
export function badgesFor(giver: BadgeSource): Record<string, BadgeDef> {
  return giver === "system" ? SYSTEM_BADGES : giver === "company" ? STAFF_BADGES : COMPANY_BADGES
}

export function badgeDef(giver: BadgeSource, key: string): BadgeDef | null {
  const list = badgesFor(giver)
  return Object.prototype.hasOwnProperty.call(list, key) ? list[key] : null
}

export interface ContractPeriod {
  period: number // 0 = анхны хугацаа, n = n дэх сунгалт
  start: string
  end: string | null
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

// Гэрээг үе болгон хуваана: анхны хугацаа, дараа нь сунгалт бүр
export function contractPeriods(c: { start_date: string; end_date: string | null; extensions?: ContractExtension[] }): ContractPeriod[] {
  const ext = c.extensions ?? []
  const periods: ContractPeriod[] = []
  let start = c.start_date
  for (let i = 0; i <= ext.length; i++) {
    const end = i < ext.length ? ext[i].previous_end_date : c.end_date
    periods.push({ period: i, start, end })
    if (end) start = nextDay(end)
  }
  return periods
}

export interface GivenBadge {
  period: number
  badge: string
  created_at: string
}

export interface BadgeSlot extends ContractPeriod {
  ended: boolean
  given: GivenBadge | null
}

// Үе бүрийн badge өгөх эрх: дууссан эсэх, аль хэдийн өгсөн эсэх
export function badgeSlots(
  c: { start_date: string; end_date: string | null; extensions?: ContractExtension[] },
  given: GivenBadge[],
  today = todayUB()
): BadgeSlot[] {
  const byPeriod = new Map(given.map((g) => [g.period, g]))
  return contractPeriods(c).map((p) => ({
    ...p,
    ended: p.end !== null && p.end < today,
    given: byPeriod.get(p.period) ?? null,
  }))
}

// Одоо өгөх боломжтой (дууссан, хараахан өгөөгүй) үеийн тоо
export function openBadgeCount(slots: BadgeSlot[]): number {
  return slots.filter((s) => s.ended && !s.given).length
}

export function parseBadgeGrant(
  input: unknown,
  giver: BadgeGiver,
  slots: BadgeSlot[]
): { ok: true; data: { period: number; badge: string } } | { ok: false; error: string } {
  const body = (input ?? {}) as Record<string, unknown>
  const period = body.period
  const badge = body.badge
  if (typeof period !== "number" || !Number.isInteger(period)) return { ok: false, error: "Гэрээний үе буруу байна." }
  const slot = slots.find((s) => s.period === period)
  if (!slot) return { ok: false, error: "Гэрээний үе олдсонгүй." }
  if (!slot.ended) return { ok: false, error: "Энэ хугацаа дуусаагүй байна. Дууссаны дараа badge өгнө." }
  if (slot.given) return { ok: false, error: "Энэ хугацаанд аль хэдийн badge өгсөн байна." }
  if (typeof badge !== "string" || !badgeDef(giver, badge)) return { ok: false, error: "Badge буруу байна." }
  return { ok: true, data: { period, badge } }
}

export interface BadgeCount {
  badge: string
  count: number
  source: BadgeSource
}

// Профайл дээр харуулах: badge бүрийн тоо, олноос нь цөөн рүү
export function countBadges(rows: { badge: string }[], giver: BadgeSource): BadgeCount[] {
  const counts = new Map<string, number>()
  for (const r of rows) {
    if (!badgeDef(giver, r.badge)) continue
    counts.set(r.badge, (counts.get(r.badge) ?? 0) + 1)
  }
  return [...counts.entries()].map(([badge, count]) => ({ badge, count, source: giver })).sort((a, b) => b.count - a.count)
}
