"use client"

import { useEffect, useState } from "react"
import { Briefcase, Building2, Cake, CalendarDays, CheckCircle2, FileSignature, History, Loader2, User } from "lucide-react"
import LoadingLayout from "@/components/common/LoadingLayout"
import { showConfirm } from "@/components/common/AppDialog"
import { GENDER_LABELS, ageOn, formatDate, formatPeriod, getContractStatus, originalEndDate, progressLabel } from "@/lib/employeeContracts"
import { ProgressBar, StatusBadge } from "./ContractBits"
import { ContractPages, ExtensionHistory, Fact, useContractViewer } from "./ContractViewer"
import ContractBadgePanel from "@/components/badges/ContractBadgePanel"
import { CompanyLogo, type StaffContract } from "./StaffContracts"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

// Ажилтны гэрээний дэлгэрэнгүй: зөвхөн харах, танилцсанаа баталгаажуулах
export default function StaffContractDetail({ id }: { id: string }) {
  const [contract, setContract] = useState<StaffContract | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [acking, setAcking] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const viewer = useContractViewer()

  useEffect(() => {
    let cancelled = false
    fetch(`/api/staff/employee-contracts/${id}`)
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Гэрээг ачааллахад алдаа гарлаа.")
        if (!cancelled) setContract(result.data)
      })
      .catch((err: Error) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [id, reloadKey])

  const acknowledge = async () => {
    if (!contract) return
    const ok = await showConfirm("Гэрээний бүх хуудас болон хугацаатай танилцсанаа баталгаажуулна. Ажил олгогч тань үүнийг харна.", {
      title: "Гэрээтэй танилцсан уу?",
      confirmLabel: "Тийм, танилцсан",
    })
    if (!ok) return
    setAcking(true)
    setError(null)
    try {
      const res = await fetch(`/api/staff/employee-contracts/${id}/acknowledge`, { method: "POST" })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 409) setReloadKey((k) => k + 1)
        throw new Error(result.error || "Баталгаажуулахад алдаа гарлаа.")
      }
      setContract((c) => (c ? { ...c, acknowledged_at: result.acknowledged_at } : c))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Баталгаажуулахад алдаа гарлаа.")
    } finally {
      setAcking(false)
    }
  }

  if (error && !contract) {
    return <div className="p-4 rounded-2xl font-bold text-sm bg-rose-50 text-rose-600 border border-rose-100">{error}</div>
  }
  if (!contract) return <LoadingLayout loading />

  const status = getContractStatus(contract)
  const extensions = contract.extensions ?? []
  const companyName = contract.company?.company_name || "Ажил олгогч"

  return (
    <div className="space-y-6">
      {error && <div className="p-4 rounded-2xl font-bold text-sm bg-rose-50 text-rose-600 border border-rose-100">{error}</div>}

      {contract.acknowledged_at ? (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <p>Та энэ гэрээтэй {formatDate(contract.acknowledged_at.slice(0, 10))}-нд танилцсан.</p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3">
          <FileSignature className="hidden sm:block h-5 w-5 shrink-0 text-orange-600" />
          <p className="flex-1 text-sm text-orange-900">
            <span className="font-semibold">{companyName}</span>{" "}
            {extensions.length ? "гэрээг тань сунгажээ" : "тантай байгуулсан гэрээг бүртгэжээ"}. Хуудсуудтай нь танилцаад баталгаажуулна уу.
          </p>
          <button
            type="button"
            onClick={acknowledge}
            disabled={acking}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition disabled:opacity-50"
          >
            {acking ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Танилцсан
          </button>
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 sm:p-8 flex items-start gap-4 sm:gap-5">
          <CompanyLogo company={contract.company} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-orange-600 truncate">{companyName}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight break-words">{contract.position}</h1>
              <DashboardPageHelp />
              <StatusBadge status={status} />
            </div>
            <p className="mt-1 text-sm text-slate-500">Хөдөлмөрийн гэрээ · {formatPeriod(contract)}</p>
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/70 dark:bg-white/5 px-5 sm:px-8 py-4">
          <div className="flex items-center justify-between gap-3 text-xs font-medium text-slate-500 tabular-nums">
            <span>{formatDate(contract.start_date)}</span>
            <span className={status === "expiring" ? "font-semibold text-amber-600" : "text-slate-600"}>{progressLabel(contract)}</span>
            <span>{contract.end_date ? formatDate(contract.end_date) : "Хугацаагүй"}</span>
          </div>
          <ProgressBar contract={contract} status={status} className="mt-2 h-2" />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <ContractPages files={contract.files} onOpen={viewer.open} className="lg:col-span-2" />
        <aside className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900 pb-1">Гэрээ</h2>
            <Fact icon={<Building2 className="w-4 h-4" />} label="Ажил олгогч">{companyName}</Fact>
            <Fact icon={<Briefcase className="w-4 h-4" />} label="Албан тушаал">{contract.position}</Fact>
            <Fact icon={<CalendarDays className="w-4 h-4" />} label="Хугацаа">{formatPeriod(contract)}</Fact>
            {extensions.length > 0 && (
              <Fact icon={<History className="w-4 h-4" />} label="Сунгалт">{extensions.length} удаа</Fact>
            )}
          </section>
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">Гэрээнд бүртгэгдсэн таны мэдээлэл</h2>
            <p className="pb-1 text-xs text-slate-400">Буруу бол ажил олгогчдоо мэдэгдэнэ үү.</p>
            <Fact icon={<User className="w-4 h-4" />} label="Овог, нэр">{contract.employee_name}</Fact>
            <Fact icon={<User className="w-4 h-4" />} label="Хүйс">{GENDER_LABELS[contract.gender]}</Fact>
            <Fact icon={<Cake className="w-4 h-4" />} label="Төрсөн огноо">
              {formatDate(contract.birth_date)} <span className="text-slate-400 font-normal">· {ageOn(contract.birth_date)} нас</span>
            </Fact>
          </section>
        </aside>
      </div>

      <ExtensionHistory
        extensions={extensions}
        startDate={contract.start_date}
        originalEnd={originalEndDate(contract) as string}
        onOpen={viewer.open}
      />

      <ContractBadgePanel endpoint={`/api/staff/employee-contracts/${id}/badges`} giver="staff" reloadKey={`${contract.updated_at}|${contract.acknowledged_at ?? ""}`} />

      {viewer.element}
    </div>
  )
}
