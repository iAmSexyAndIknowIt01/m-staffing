"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { Building2, CheckCircle2, ChevronRight, Clock } from "lucide-react"
import EmptyState from "@/components/common/EmptyState"
import LoadingLayout from "@/components/common/LoadingLayout"
import { formatPeriod, getContractStatus, progressLabel, type ContractExtension, type EmployeeContract } from "@/lib/employeeContracts"
import { ProgressBar, StatusBadge } from "./ContractBits"
import type { FileWithUrl } from "./ContractViewer"

export const STAFF_BASE = "/dashboard/staff/employee-contracts"

export type ContractCompany = { id: string; company_name: string | null; logo_url: string | null }

// Ажилтанд ирэх гэрээ (компанийн дотоод тэмдэглэлгүй)
export type StaffContract = Omit<EmployeeContract, "files" | "extensions" | "note" | "employee_email"> & {
  company_id: string
  company: ContractCompany | null
  files: FileWithUrl[]
  extensions?: (Omit<ContractExtension, "files"> & { files: FileWithUrl[] })[]
  thumb_url?: string | null
}

export function CompanyLogo({ company, size = "md" }: { company: ContractCompany | null; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-16 w-16 sm:h-20 sm:w-20 rounded-2xl" : "h-12 w-12 rounded-xl"
  if (company?.logo_url) {
    return (
      <span className={`${box} shrink-0 overflow-hidden border border-slate-200 bg-white`}>
        <img src={company.logo_url} alt="" className="h-full w-full object-contain" loading="lazy" />
      </span>
    )
  }
  return (
    <span className={`${box} shrink-0 grid place-items-center border border-orange-100 bg-orange-50 text-orange-600 dark:bg-orange-500/10`}>
      <Building2 className={size === "lg" ? "h-8 w-8" : "h-5 w-5"} />
    </span>
  )
}

export function AcknowledgedChip({ at }: { at?: string | null }) {
  return at ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
      <CheckCircle2 className="h-3 w-3" /> Танилцсан
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 whitespace-nowrap">
      <Clock className="h-3 w-3" /> Танилцаагүй
    </span>
  )
}

// Ажилтны "Миний гэрээ" жагсаалт
export default function StaffContractList() {
  const [contracts, setContracts] = useState<StaffContract[] | null>(null)
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/staff/employee-contracts")
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Гэрээнүүдийг ачааллахад алдаа гарлаа.")
        if (!cancelled) {
          setContracts(result.data ?? [])
          setEmail(result.email ?? "")
        }
      })
      .catch((err: Error) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [])

  if (error) return <div className="p-4 rounded-2xl font-bold text-sm bg-rose-50 text-rose-600 border border-rose-100">{error}</div>
  if (!contracts) return <LoadingLayout loading />

  if (contracts.length === 0) {
    return (
      <EmptyState
        illustration="folder"
        title="Танд бүртгэгдсэн гэрээ алга байна"
        description={`Ажил олгогч тань гэрээгээ MStaffing-д ${email || "таны бүртгэлийн"} имэйлээр бүртгэвэл энд харагдана.`}
      />
    )
  }

  const pending = contracts.filter((c) => !c.acknowledged_at).length

  return (
    <div className="space-y-5">
      {pending > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <p>
            <span className="font-semibold">{pending} гэрээ</span> таныг танилцахыг хүлээж байна. Гэрээгээ нээж хуудсуудтай нь танилцаад баталгаажуулна уу.
          </p>
        </div>
      )}

      <ul className="space-y-3">
        {contracts.map((c) => {
          const status = getContractStatus(c)
          return (
            <li key={c.id}>
              <Link
                href={`${STAFF_BASE}/${c.id}`}
                className="group flex flex-col sm:flex-row sm:items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm hover:border-orange-200 hover:bg-orange-50/30 dark:hover:bg-orange-500/10 transition"
              >
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <CompanyLogo company={c.company} />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate group-hover:text-orange-600 transition">{c.position}</p>
                    <p className="mt-0.5 text-sm text-slate-500 truncate">{c.company?.company_name || "Ажил олгогч"}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={status} />
                      <AcknowledgedChip at={c.acknowledged_at} />
                    </div>
                  </div>
                </div>
                <div className="sm:w-56 shrink-0">
                  <p className="text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">{formatPeriod(c)}</p>
                  <ProgressBar contract={c} status={status} className="mt-1.5" />
                  <p className={`mt-1 text-[11px] font-medium ${status === "expiring" ? "text-amber-600" : "text-slate-400"}`}>{progressLabel(c)}</p>
                </div>
                <ChevronRight className="hidden sm:block h-4 w-4 shrink-0 text-slate-300 group-hover:text-orange-500 transition" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
