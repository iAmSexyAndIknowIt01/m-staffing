"use client"

import Link from "next/link"
import { useEffect, useMemo, useState, type ReactNode } from "react"
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, FileStack, Files, Hourglass, Plus, Search, X } from "lucide-react"
import EmptyState from "@/components/common/EmptyState"
import LoadingLayout from "@/components/common/LoadingLayout"
import {
  EXPIRING_SOON_DAYS,
  GENDER_LABELS,
  ageOn,
  formatPeriod,
  getContractStatus,
  progressLabel,
  type ContractStatus,
  type EmployeeContract,
} from "@/lib/employeeContracts"
import { ContractThumb, ProgressBar, StatusBadge } from "./ContractBits"
import ContractDrafts from "./ContractDrafts"
import { useCompanyAccess } from "@/components/company/CompanyAccess"

const BASE = "/dashboard/company/employee-contracts"

type Filter = "all" | ContractStatus
type Sort = "recent" | "ending" | "name"
type ListItem = EmployeeContract & { thumb_url?: string | null }

const SORTS: { key: Sort; label: string }[] = [
  { key: "recent", label: "Сүүлд нэмсэн" },
  { key: "ending", label: "Дуусах огноогоор" },
  { key: "name", label: "Нэрээр" },
]

function StatCard({ label, value, icon, tone, active, onClick }: {
  label: string
  value: number
  icon: ReactNode
  tone: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`group flex items-center gap-2.5 sm:gap-3 rounded-2xl border bg-white p-3 sm:p-4 text-left shadow-sm transition active:scale-[0.99] ${
        active ? "border-orange-400 ring-4 ring-orange-500/10" : "border-slate-200 hover:border-slate-300"
      }`}
    >
      <span className={`grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl ${tone}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-xl sm:text-2xl font-bold leading-tight text-slate-900 tabular-nums">{value}</span>
        <span className="block text-xs font-medium leading-snug text-slate-500">{label}</span>
      </span>
    </button>
  )
}

// Компанийн ажилтнуудтай байгуулсан гэрээний жагсаалт
export default function EmployeeContractList() {
  // Багийн гишүүн «Гэрээ · шинээр үүсгэх» эрхгүй бол нэмэх товч, ноорог харагдахгүй
  const canCreate = useCompanyAccess().can("employeeContracts", "create")
  const [contracts, setContracts] = useState<ListItem[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [sort, setSort] = useState<Sort>("recent")

  useEffect(() => {
    let cancelled = false
    fetch("/api/company/employee-contracts")
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Гэрээнүүдийг ачааллахад алдаа гарлаа.")
        if (!cancelled) setContracts(result.data ?? [])
      })
      .catch((err: Error) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [])

  const withStatus = useMemo(
    () => (contracts ?? []).map((c) => ({ ...c, status: getContractStatus(c) })),
    [contracts]
  )

  const counts = useMemo(() => {
    const map: Record<Filter, number> = { all: withStatus.length, active: 0, expiring: 0, expired: 0, upcoming: 0 }
    for (const c of withStatus) map[c.status]++
    return map
  }, [withStatus])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = withStatus.filter(
      (c) =>
        (filter === "all" || c.status === filter) &&
        (!q || c.employee_name.toLowerCase().includes(q) || c.position.toLowerCase().includes(q))
    )
    if (sort === "name") return [...list].sort((a, b) => a.employee_name.localeCompare(b.employee_name, "mn"))
    if (sort === "ending") {
      // Хугацаагүй гэрээ хамгийн сүүлд
      return [...list].sort((a, b) => (a.end_date ?? "9999").localeCompare(b.end_date ?? "9999"))
    }
    return list
  }, [withStatus, filter, query, sort])

  if (error) {
    return <div className="p-4 rounded-2xl font-bold text-sm bg-rose-50 text-rose-600 border border-rose-100">{error}</div>
  }
  if (!contracts) return <LoadingLayout loading />

  if (contracts.length === 0) {
    return (
      <div className="space-y-5">
        {canCreate && <ContractDrafts />}
        <EmptyState
        illustration="folder"
        title="Бүртгэсэн гэрээ алга байна"
        description="Ажилтантай байгуулсан гэрээгээ зургаар нь хуулж, ажилтны үндсэн мэдээллийн хамт нэг дор хадгална уу."
        action={canCreate ? { label: "Эхний гэрээгээ нэмэх", href: `${BASE}/new` } : undefined}
        />
      </div>
    )
  }

  const toggle = (next: Filter) => setFilter((cur) => (cur === next ? "all" : next))

  return (
    <div className="space-y-5">
      {/* Тойм — дарахад шүүнэ */}
      <div className={`grid grid-cols-2 gap-3 ${counts.upcoming ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        <StatCard label="Нийт гэрээ" value={counts.all} icon={<Files className="h-5 w-5" />} tone="bg-slate-100 text-slate-600" active={filter === "all"} onClick={() => setFilter("all")} />
        <StatCard label="Хүчинтэй" value={counts.active} icon={<CheckCircle2 className="h-5 w-5" />} tone="bg-emerald-50 text-emerald-600" active={filter === "active"} onClick={() => toggle("active")} />
        <StatCard label="Удахгүй дуусна" value={counts.expiring} icon={<Hourglass className="h-5 w-5" />} tone="bg-amber-50 text-amber-600" active={filter === "expiring"} onClick={() => toggle("expiring")} />
        <StatCard label="Дууссан" value={counts.expired} icon={<Clock className="h-5 w-5" />} tone="bg-slate-100 text-slate-500" active={filter === "expired"} onClick={() => toggle("expired")} />
        {counts.upcoming > 0 && (
          <StatCard label="Эхлээгүй" value={counts.upcoming} icon={<FileStack className="h-5 w-5" />} tone="bg-sky-50 text-sky-600" active={filter === "upcoming"} onClick={() => toggle("upcoming")} />
        )}
      </div>

      {counts.expiring > 0 && filter !== "expiring" && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <AlertTriangle className="hidden sm:block h-5 w-5 shrink-0 text-amber-600" />
          <p className="flex-1 text-sm text-amber-800">
            <span className="font-semibold">{counts.expiring} гэрээ</span> {EXPIRING_SOON_DAYS} хоногийн дотор дуусна. Сунгах эсэхээ шийдээрэй.
          </p>
          <button type="button" onClick={() => setFilter("expiring")} className="self-start sm:self-auto shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 border border-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/20 transition">
            Харах
          </button>
        </div>
      )}

      {canCreate && <ContractDrafts />}

      {/* Хайлт, эрэмбэ, нэмэх */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ажилтны нэр, албан тушаалаар хайх"
            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Хайлт цэвэрлэх" className="absolute right-2.5 top-1/2 -translate-y-1/2 grid h-6 w-6 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex gap-3">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            aria-label="Эрэмбэлэх"
            className="min-w-0 flex-1 sm:flex-none px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:border-slate-400"
          >
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          {canCreate && <Link href={`${BASE}/new`} className="shrink-0 inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white shadow-sm transition">
            <Plus className="w-4 h-4" /> Гэрээ нэмэх
          </Link>}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center">
          <p className="text-sm text-slate-500">Хайлтад тохирох гэрээ олдсонгүй.</p>
          <button type="button" onClick={() => { setQuery(""); setFilter("all") }} className="mt-3 text-sm font-semibold text-orange-600 hover:underline">
            Шүүлтүүр арилгах
          </button>
        </div>
      ) : (
        <ul className="bg-white border border-slate-200 rounded-2xl shadow-sm divide-y divide-slate-100 overflow-hidden">
          <li className="hidden md:grid grid-cols-[minmax(0,1fr)_14rem_8.5rem_1rem] gap-4 px-6 py-2.5 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Ажилтан</span>
            <span>Гэрээний хугацаа</span>
            <span>Төлөв</span>
            <span />
          </li>
          {visible.map((c) => (
            <li key={c.id}>
              <Link
                href={`${BASE}/${c.id}`}
                className="group grid grid-cols-[auto_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_14rem_8.5rem_1rem] items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-4 hover:bg-orange-50/30 dark:hover:bg-orange-500/10 transition"
              >
                <div className="contents md:flex md:items-center md:gap-4 md:min-w-0">
                  <ContractThumb url={c.thumb_url} name={c.employee_name} />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate group-hover:text-orange-600 transition">{c.employee_name}</p>
                    <p className="mt-0.5 text-sm text-slate-600 truncate">{c.position}</p>
                    <p className="mt-0.5 text-xs text-slate-400 truncate">
                      {GENDER_LABELS[c.gender]} · {ageOn(c.birth_date)} нас · {c.files?.length ?? 0} хуудас{c.extensions?.length ? ` · ${c.extensions.length} удаа сунгасан` : ""}{c.acknowledged_at ? " · Ажилтан танилцсан" : ""}
                    </p>
                  </div>
                </div>

                <div className="col-span-2 md:col-span-1 min-w-0">
                  {/* Утсан дээр төлөв хугацааны мөрөнд — нэр бүтэн харагдана */}
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">{formatPeriod(c)}</p>
                    <span className="md:hidden"><StatusBadge status={c.status} /></span>
                  </div>
                  <ProgressBar contract={c} status={c.status} className="mt-1.5" />
                  <p className={`mt-1 text-[11px] font-medium ${c.status === "expiring" ? "text-amber-600" : "text-slate-400"}`}>{progressLabel(c)}</p>
                </div>

                <span className="hidden md:block"><StatusBadge status={c.status} /></span>
                <ChevronRight className="hidden md:block w-4 h-4 text-slate-300 group-hover:text-orange-500 group-hover:translate-x-0.5 transition" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
