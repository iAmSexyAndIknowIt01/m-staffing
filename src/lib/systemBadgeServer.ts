import { supabase } from "@/lib/supabase"
import type { SystemBadgeKey } from "@/lib/contractBadges"
import { getProfileCompleteness } from "@/lib/companyProfileCompleteness"
import { loadStaffCompleteness } from "@/lib/staffCompletenessServer"

type Owner = { staffId: string } | { companyId: string }

const ownerColumn = (owner: Owner) => ("staffId" in owner ? { staff_id: owner.staffId } : { company_id: owner.companyId })

// Системийн badge-ийг нэг л удаа олгоно. Аль хэдийн авсан бол (23505) юу ч хийхгүй.
export async function awardSystemBadge(owner: Owner, badge: SystemBadgeKey): Promise<void> {
  const { error } = await supabase.from("mt_system_badge").insert({ ...ownerColumn(owner), badge })
  if (error && error.code !== "23505") console.error("Award system badge error:", error.message)
}

async function hasSystemBadge(owner: Owner, badge: SystemBadgeKey): Promise<boolean> {
  const [column, id] = Object.entries(ownerColumn(owner))[0]
  const { count, error } = await supabase
    .from("mt_system_badge")
    .select("id", { count: "exact", head: true })
    .eq(column, id)
    .eq("badge", badge)
  if (error) throw error
  return (count ?? 0) > 0
}

async function isProfileComplete(owner: Owner): Promise<boolean> {
  if ("staffId" in owner) return (await loadStaffCompleteness(owner.staffId)).missing.length === 0
  const { data, error } = await supabase
    .from("mt_company")
    .select("logo_url, tagline, description, industry, company_size, phone, website, address")
    .eq("id", owner.companyId)
    .maybeSingle()
  if (error) throw error
  return !!data && getProfileCompleteness(data).missing.length === 0
}

// "Анхны алхам": профайлаа 100% бөглөсөн хэрэглэгч анх хайлт хийхэд олгоно
// (ажилтан → ажил хайх, ажил олгогч → ажилтан хайх). Профайл дутуу бол дараагийн хайлтаар дахин шалгана.
// Хайлтын хариуг саатуулахгүйн тулд after() дотроос дуудна; алдаа гарвал зөвхөн log-д бичнэ.
export async function awardFirstStepBadge(owner: Owner): Promise<void> {
  const badge: SystemBadgeKey = "staffId" in owner ? "first_job_search" : "first_staff_search"
  try {
    if (await hasSystemBadge(owner, badge)) return
    if (!(await isProfileComplete(owner))) return
    await awardSystemBadge(owner, badge)
  } catch (error) {
    console.error("First step badge error:", error)
  }
}
