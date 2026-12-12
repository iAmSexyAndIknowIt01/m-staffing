"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  Briefcase,
  Cake,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  History,
  Mail,
  Pencil,
  StickyNote,
  Trash2,
  User,
} from "lucide-react"
import LoadingLayout from "@/components/common/LoadingLayout"
import { showConfirm } from "@/components/common/AppDialog"
import {
  GENDER_LABELS,
  ageOn,
  formatDate,
  formatPeriod,
  getContractStatus,
  originalEndDate,
  progressLabel,
} from "@/lib/employeeContracts"
import EmployeeContractForm, { type ContractWithUrls } from "./EmployeeContractForm"
import { ContractThumb, ProgressBar, StatusBadge } from "./ContractBits"
import ExtendContractDialog from "./ExtendContractDialog"
import { ContractPages, ExtensionHistory, Fact, toImages, useContractViewer } from "./ContractViewer"
import ContractBadgePanel from "@/components/badges/ContractBadgePanel"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"
import { useCompanyAccess } from "@/components/company/CompanyAccess"

const BASE = "/dashboard/company/employee-contracts"

// Ажилтан гэрээгээ харж, танилцсан эсэх
function StaffLinkStatus({ contract }: { contract: ContractWithUrls }) {
  const base = "mt-1.5 flex items-start gap-1.5 text-xs font-medium"
  if (contract.acknowledged_at) {
    return (
      <span className={`${base} text-emerald-600`}>
        <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" /> Ажилтан танилцсан · {formatDate(contract.acknowledged_at.slice(0, 10))}
      </span>
    )
  }
  if (contract.staff_registered) {
    return (
      <span className={`${base} text-amber-600`}>
        <Clock className="mt-px h-3.5 w-3.5 shrink-0" /> Ажилтан хараахан танилцаагүй
      </span>
    )
  }
  return (
    <span className={`${base} text-slate-400`}>
      Энэ имэйлээр MStaffing-д бүртгэлтэй ажилтан алга. Бүртгүүлсний дараа гэрээ нь харагдана.
    </span>
  )
}


export default function EmployeeContractDetail({ id }: { id: string }) {
  const router = useRouter()
  const [contract, setContract] = useState<ContractWithUrls | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const viewer = useContractViewer()
  const [extending, setExtending] = useState(false)
  // Багийн гишүүн «Гэрээ · засах» эрхгүй бол засах, сунгах, устгах товч харагдахгүй
  const canEdit = useCompanyAccess().can("employeeContracts", "edit")
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/company/employee-contracts/${id}`)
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


  const handleDelete = async () => {
    if (!contract) return
    const ok = await showConfirm("Гэрээ болон хуулсан бүх хуудас бүрмөсөн устна. Буцаах боломжгүй.", {
      title: "Гэрээ устгах уу?",
      confirmLabel: "Устгах",
      danger: true,
      subject: { name: contract.employee_name, details: [contract.position, formatPeriod(contract)] },
    })
    if (!ok) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/company/employee-contracts/${id}`, { method: "DELETE" })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || "Устгахад алдаа гарлаа.")
      router.push(BASE)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Устгахад алдаа гарлаа.")
      setDeleting(false)
    }
  }

  if (error && !contract) {
    return <div className="p-4 rounded-2xl font-bold text-sm bg-rose-50 text-rose-600 border border-rose-100">{error}</div>
  }
  if (!contract) return <LoadingLayout loading />

  if (editing) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight min-w-0">Гэрээ засах</h1>
          <DashboardPageHelp />
        </div>
        <EmployeeContractForm
          initial={contract}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            setMessage("Гэрээ амжилттай хадгалагдлаа.")
            setContract(null)
            setReloadKey((k) => k + 1)
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
        />
      </div>
    )
  }

  const status = getContractStatus(contract)
  const images = toImages(contract.files)
  const cover = images[0]?.url
  const extensions = contract.extensions ?? []
  const canExtend = !!contract.end_date
  const needsExtend = canExtend && (status === "expiring" || status === "expired")

  return (
    <div className="space-y-6">
      {message && (
        <div className="p-4 rounded-2xl font-bold text-sm shadow-sm bg-emerald-50 text-emerald-600 border border-emerald-100">{message}</div>
      )}
      {error && (
        <div className="p-4 rounded-2xl font-bold text-sm shadow-sm bg-rose-50 text-rose-600 border border-rose-100">{error}</div>
      )}

      {needsExtend && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <AlertTriangle className="hidden sm:block h-5 w-5 shrink-0 text-amber-600" />
          <p className="flex-1 text-sm text-amber-800">
            {status === "expired"
              ? <>Энэ гэрээ <span className="font-semibold">{formatDate(contract.end_date as string)}</span>-нд дууссан. Ажилтан үргэлжлүүлэн ажиллах бол гэрээг сунгана уу.</>
              : <>Энэ гэрээ <span className="font-semibold">{formatDate(contract.end_date as string)}</span>-нд дуусна ({progressLabel(contract).toLowerCase()}). Сунгах эсэхээ шийдээрэй.</>}
          </p>
          {canEdit && <button type="button" onClick={() => { setMessage(null); setExtending(true) }} className="self-start sm:self-auto shrink-0 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 border border-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/20 transition">
            Сунгах
          </button>}
        </div>
      )}

      {/* ТОЛГОЙ: ажилтан, төлөв, хугацааны явц */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-5 sm:p-8 flex flex-col sm:flex-row sm:items-start gap-5">
          <ContractThumb url={cover} name={contract.employee_name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight break-words">{contract.employee_name}</h1>
              <DashboardPageHelp />
              <StatusBadge status={status} />
            </div>
            <p className="mt-1 text-slate-500">{contract.position}</p>
            <p className="mt-2 text-sm text-slate-500">
              {GENDER_LABELS[contract.gender]} · {ageOn(contract.birth_date)} настай
            </p>
          </div>
          {canEdit && <div className="flex gap-2 shrink-0">
            {canExtend && (
              <button
                type="button"
                onClick={() => { setMessage(null); setExtending(true) }}
                className={`flex-1 sm:flex-none px-4 py-2.5 font-semibold text-sm rounded-xl transition shadow-sm inline-flex items-center justify-center gap-2 ${
                  needsExtend ? "bg-orange-500 hover:bg-orange-600 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:hover:bg-white/5"
                }`}
              >
                <CalendarPlus className="w-4 h-4" /> Сунгах
              </button>
            )}
            <button
              type="button"
              onClick={() => { setMessage(null); setEditing(true) }}
              className="flex-1 sm:flex-none px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm rounded-xl transition shadow-sm inline-flex items-center justify-center gap-2"
            >
              <Pencil className="w-4 h-4" /> Засах
            </button>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              aria-label="Гэрээ устгах"
              className="px-3.5 py-2.5 border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 font-semibold text-sm rounded-xl transition inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" /> <span className="hidden sm:inline">Устгах</span>
            </button>
          </div>}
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

        {/* МЭДЭЭЛЭЛ */}
        <aside className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900 pb-1">Ажилтан</h2>
            <Fact icon={<User className="w-4 h-4" />} label="Овог, нэр">{contract.employee_name}</Fact>
            <Fact icon={<User className="w-4 h-4" />} label="Хүйс">{GENDER_LABELS[contract.gender]}</Fact>
            <Fact icon={<Cake className="w-4 h-4" />} label="Төрсөн огноо">
              {formatDate(contract.birth_date)} <span className="text-slate-400 font-normal">· {ageOn(contract.birth_date)} нас</span>
            </Fact>
            <Fact icon={<Briefcase className="w-4 h-4" />} label="Албан тушаал">{contract.position}</Fact>
            <Fact icon={<Mail className="w-4 h-4" />} label="Имэйл">
              {contract.employee_email ? (
                <>
                  <span className="break-all">{contract.employee_email}</span>
                  <StaffLinkStatus contract={contract} />
                </>
              ) : (
                <span className="font-normal text-slate-400">
                  Оруулаагүй. Имэйл нэмбэл ажилтан гэрээгээ MStaffing-ээс харж, танилцсанаа баталгаажуулна.
                </span>
              )}
            </Fact>
          </section>
          <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900 pb-1">Гэрээ</h2>
            <Fact icon={<CalendarDays className="w-4 h-4" />} label="Хугацаа">{formatPeriod(contract)}</Fact>
            {extensions.length > 0 && (
              <Fact icon={<History className="w-4 h-4" />} label="Сунгалт">
                {extensions.length} удаа <span className="text-slate-400 font-normal">· анх {formatDate(originalEndDate(contract) as string)}-нд дуусах байсан</span>
              </Fact>
            )}
            {contract.note && (
              <Fact icon={<StickyNote className="w-4 h-4" />} label="Тэмдэглэл">
                <span className="whitespace-pre-wrap font-normal">{contract.note}</span>
              </Fact>
            )}
            <p className="pt-3 text-xs text-slate-400">
              Бүртгэсэн: {formatDate(contract.created_at.slice(0, 10))}
              {contract.updated_at.slice(0, 16) !== contract.created_at.slice(0, 16) && ` · Зассан: ${formatDate(contract.updated_at.slice(0, 10))}`}
            </p>
          </section>
        </aside>
      </div>

      <ExtensionHistory
        extensions={extensions}
        startDate={contract.start_date}
        originalEnd={originalEndDate(contract) as string}
        onOpen={viewer.open}
      />

      <ContractBadgePanel endpoint={`/api/company/employee-contracts/${id}/badges`} giver="company" reloadKey={contract.updated_at} />

      {viewer.element}

      {extending && contract.end_date && (
        <ExtendContractDialog
          contractId={id}
          employeeName={contract.employee_name}
          currentEndDate={contract.end_date}
          onClose={() => setExtending(false)}
          onExtended={() => {
            setExtending(false)
            setMessage("Гэрээ амжилттай сунгагдлаа.")
            setContract(null)
            setReloadKey((k) => k + 1)
            window.scrollTo({ top: 0, behavior: "smooth" })
          }}
        />
      )}
    </div>
  )
}
