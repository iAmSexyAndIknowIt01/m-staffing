"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { createPortal } from "react-dom"
import { AlertTriangle, Building2, CheckCircle2, Eye, Loader2, MapPin, RotateCcw, Send, Sparkles, X, XCircle } from "lucide-react"
import LocationModal from "@/components/common/LocationModal"
import Select from "@/components/common/Select"
import Combobox from "@/components/common/Combobox"
import JobDetailView from "@/components/staff/jobs/JobDetailView"
import JobTemplatePicker from "@/components/company/JobTemplatePicker"
import CompanyAddressPicker, { type AddressValue } from "@/components/company/CompanyAddressPicker"
import { hasCoords } from "@/lib/osmMap"
import { TOKEN_COSTS, formatTokens } from "@/lib/planCatalog"
import { JOB_TYPE_TEMPLATE_LINES, adaptTemplateToJobType, getJobTemplates, type JobTemplate } from "@/lib/jobTemplates"
import { showAlert, showConfirm } from "@/components/common/AppDialog"
import { getCompanyLogoUrl } from "@/components/staff/jobs/CompanyIdentity"
import { getErrorMessage } from "@/lib/errors"
import { daysLeft, JOB_POST_DAYS } from "@/lib/jobLifecycle"
import { useIsClient } from "@/lib/useIsClient"
import WeeklyScheduleEditor from "@/components/common/WeeklyScheduleEditor"
import { emptySchedule, toSchedule } from "@/lib/weeklySchedule"
import {
  CUSTOM_CATEGORY_MAX,
  JOB_CATEGORIES,
  JOB_FIELD_LIMITS,
  JOB_TYPE_OPTIONS,
  SALARY_NEGOTIABLE,
  formatSalaryInput,
  getJobCategoryLabel,
  isJobCategory,
  getJobTypeLabel,
  isPartTime,
  jobFormErrors,
  salaryDigits,
  type JobFormValues,
} from "@/lib/jobPost"

type SalaryMode = "monthly" | "hourly" | "negotiable"
type Field = keyof JobFormValues

const DRAFT_KEY = "mstaffing:job-post-draft"

const EMPTY: JobFormValues = {
  title: "",
  category: "",
  jobType: "fulltime",
  location: "",
  salary: "",
  salaryType: "monthly",
  description: "",
  requirements: "",
  workSchedule: emptySchedule(),
}

const EMPTY_ADDRESS: AddressValue = { address: "", address_lat: null, address_lng: null }

function toAddress(v: { address?: unknown; address_lat?: unknown; address_lng?: unknown } | null | undefined): AddressValue {
  if (!v) return EMPTY_ADDRESS
  const lat = typeof v.address_lat === "number" ? v.address_lat : null
  const lng = typeof v.address_lng === "number" ? v.address_lng : null
  const pinned = hasCoords(lat, lng)
  return {
    address: typeof v.address === "string" ? v.address : "",
    address_lat: pinned ? lat : null,
    address_lng: pinned ? lng : null,
  }
}

const sameAddress = (a: AddressValue, b: AddressValue) =>
  a.address.trim() === b.address.trim() && a.address_lat === b.address_lat && a.address_lng === b.address_lng

const STATUS_OPTIONS = [
  { value: "active", label: "Идэвхтэй — ажил хайгчдад харагдана" },
  { value: "draft", label: "Ноорог — түр хадгална, харагдахгүй, хугацаа тоологдохгүй" },
  { value: "closed", label: "Хаагдсан — анкет хүлээж авахгүй" },
]
// Систем автоматаар тогтоодог тул зөвхөн тухайн зар энэ төлөвтэй үед харуулна
const EXPIRED_OPTION = { value: "expired", label: "Хугацаа дууссан — анкет хүлээж авахгүй" }

function fieldClass(state: "error" | "valid" | "idle") {
  const base = "w-full rounded-xl border bg-gray-50 px-4 text-sm text-gray-900 outline-none transition focus:bg-white focus:ring-2"
  if (state === "error") return `${base} border-red-300 focus:border-red-500 focus:ring-red-500/15`
  if (state === "valid") return `${base} border-emerald-300 focus:border-emerald-500 focus:ring-emerald-500/15`
  return `${base} border-gray-200 focus:border-orange-500 focus:ring-orange-500/15`
}

function Label({ htmlFor, children, required }: { htmlFor?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-semibold text-gray-700 mb-2">
      {children} {required && <span className="text-red-500">*</span>}
    </label>
  )
}

function FieldError({ id, error }: { id: string; error?: string | null }) {
  if (!error) return null
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-red-500">
      <XCircle className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" /> {error}
    </p>
  )
}

function Counter({ value, max }: { value: string; max: number }) {
  const near = value.length > max * 0.9
  return (
    <span className={`text-xs tabular-nums ${near ? "text-amber-600" : "text-gray-400"}`}>
      {value.length.toLocaleString()} / {max.toLocaleString()}
    </span>
  )
}

interface JobPostFormProps {
  mode: "create" | "edit"
  jobId?: string
  // Засах үед DB-ийн мөр (mt_openjob)
  initial?: {
    title?: string | null
    category?: string | null
    job_type?: string | null
    location?: string | null
    salary?: string | null
    salary_type?: string | null
    description?: string | null
    requirements?: string | null
    status?: string | null
    expires_at?: string | null
    work_schedule?: unknown
    address?: string | null
    address_lat?: number | null
    address_lng?: number | null
  }
}

function fromInitial(initial: JobPostFormProps["initial"]): { values: JobFormValues; mode: SalaryMode } {
  if (!initial) return { values: EMPTY, mode: "monthly" }
  const negotiable = (initial.salary ?? "").trim() === SALARY_NEGOTIABLE || !initial.salary
  const salaryType = initial.salary_type === "hourly" ? "hourly" : "monthly"
  return {
    values: {
      title: initial.title ?? "",
      category: initial.category ?? "",
      jobType: initial.job_type ?? "fulltime",
      location: initial.location ?? "",
      salary: negotiable ? SALARY_NEGOTIABLE : salaryDigits(initial.salary ?? ""),
      salaryType,
      description: initial.description ?? "",
      requirements: initial.requirements ?? "",
      workSchedule: toSchedule(initial.work_schedule),
    },
    mode: negotiable ? "negotiable" : salaryType,
  }
}

type Draft = { values: JobFormValues; salaryMode: SalaryMode; address: AddressValue }

// Хадгалсан ноорог (зөвхөн хөтөч дээр; форм нь клиент дээр л зурагдана)
function readDraft(): Draft | null {
  if (typeof window === "undefined") return null
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const draft = JSON.parse(raw) as { values?: Partial<JobFormValues>; salaryMode?: SalaryMode; address?: Partial<AddressValue> }
    const values = { ...EMPTY, ...draft.values, workSchedule: toSchedule(draft.values?.workSchedule) }
    // Хаягийг «утгатай ноорог» гэж тооцохгүй: шинэ зарт байгууллагын хаяг автоматаар бөглөгддөг
    const address = toAddress(draft.address)
    const meaningful = (["title", "category", "location", "description", "requirements"] as const).some((f) => values[f].trim())
      || (values.salary && values.salary !== SALARY_NEGOTIABLE)
    return meaningful ? { values, salaryMode: draft.salaryMode ?? "monthly", address } : null
  } catch {
    return null
  }
}

export default function JobPostForm({ mode, jobId, initial }: JobPostFormProps) {
  const router = useRouter()
  const isClient = useIsClient()
  const [draft] = useState<Draft | null>(() => (mode === "create" ? readDraft() : null))
  const start = draft ? { values: draft.values, mode: draft.salaryMode } : fromInitial(initial)
  // Ажлын байрны дэлгэрэнгүй хаяг, газрын зураг дээрх цэг (сонголттой)
  const [address, setAddress] = useState<AddressValue>(() => draft?.address ?? toAddress(initial))
  // Байгууллагын профайлд хадгалсан хаяг — «Байгууллагын хаягийг ашиглах»
  const [companyAddress, setCompanyAddress] = useState<AddressValue | null>(null)

  const [values, setValues] = useState<JobFormValues>(start.values)
  const [salaryMode, setSalaryMode] = useState<SalaryMode>(start.mode)
  const [lastAmount, setLastAmount] = useState(start.mode === "negotiable" ? "" : start.values.salary)
  const [status, setStatus] = useState(initial?.status || "active")
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [draftRestored, setDraftRestored] = useState(!!draft)
  const [locationOpen, setLocationOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  // Нээлттэй загвар сонгох цонх: эхлээд харуулах загварын id ("" бол эхнийх), null бол хаалттай
  const [templatePickerId, setTemplatePickerId] = useState<string | null>(null)
  const [company, setCompany] = useState<{ name: string; logo_url: string | null } | null>(null)
  const [limitInfo, setLimitInfo] = useState<{ approved: boolean; reached: boolean; limit: number; expired: boolean; remaining: number; cost: number } | null>(null)
  const doneRef = useRef(false)

  const errors = jobFormErrors(values)
  const hasErrors = Object.keys(errors).length > 0
  const visible = (field: Field) => (touched[field] || submitted ? errors[field] ?? null : null)
  const state = (field: Field): "error" | "valid" | "idle" =>
    visible(field) ? "error" : (touched[field] || submitted) && !errors[field] ? "valid" : "idle"
  const blur = (field: Field) => setTouched((prev) => ({ ...prev, [field]: true }))

  const update = (patch: Partial<JobFormValues>) => {
    setValues((prev) => ({ ...prev, ...patch }))
    setDirty(true)
  }

  const updateAddress = (patch: Partial<AddressValue>) => {
    setAddress((prev) => ({ ...prev, ...patch }))
    setDirty(true)
  }

  // Байгууллагын нэр, лого (урьдчилсан харагдац) болон хаягийг нэг удаа татна.
  // Шинэ зар хаяггүй эхэлбэл байгууллагын газрын зураг дээрх хаягийг санал болгож бөглөнө.
  useEffect(() => {
    let cancelled = false
    fetch("/api/company/profile")
      .then((res) => res.json())
      .then((result) => {
        if (cancelled) return
        if (!result?.data) {
          setCompany({ name: "Танай байгууллага", logo_url: null })
          return
        }
        const d = result.data
        setCompany({ name: d.company_name || "Танай байгууллага", logo_url: d.logo_url || null })
        const saved = toAddress(d)
        if (!saved.address.trim() && !hasCoords(saved.address_lat, saved.address_lng)) return
        setCompanyAddress(saved)
        if (mode === "create") setAddress((prev) => (sameAddress(prev, EMPTY_ADDRESS) ? saved : prev))
      })
      .catch(() => {
        if (!cancelled) setCompany({ name: "Танай байгууллага", logo_url: null })
      })
    return () => {
      cancelled = true
    }
  }, [mode])

  // Шинэ зар: зар нэмэх эрх, багцын лимитийг урьдчилан шалгана
  useEffect(() => {
    if (mode !== "create") return
    fetch("/api/company/check-approval")
      .then((res) => res.json())
      .then((result) => {
        if (result?.success) {
          setLimitInfo({
            approved: result.is_approved === "approved",
            reached: !!result.job_limit?.reached,
            limit: result.job_limit?.limit ?? 0,
            expired: !!result.job_limit?.expired,
            remaining: result.job_limit?.remaining ?? 0,
            cost: result.job_limit?.cost ?? TOKEN_COSTS.post,
          })
        }
      })
      .catch(() => {})
  }, [mode])

  // Ноорог автоматаар хадгалах (шинэ зар үед)
  useEffect(() => {
    if (mode !== "create" || !dirty || doneRef.current) return
    const t = setTimeout(() => {
      // Нийтэлсний дараа хүлээгдэж байсан хадгалалт ноорог сэргээхээс сэргийлнэ
      if (doneRef.current) return
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ values, salaryMode, address }))
      } catch {
        // хадгалж чадахгүй бол алгасна
      }
    }, 400)
    return () => clearTimeout(t)
  }, [mode, dirty, values, salaryMode, address])

  // Хадгалаагүй өөрчлөлттэй үед хуудсыг хаах/refresh хийхэд анхааруулна
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (doneRef.current) return
      e.preventDefault()
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  const clearDraft = async () => {
    const ok = await showConfirm("Бөглөсөн бүх мэдээлэл устна.", {
      title: "Ноорог цэвэрлэх үү?",
      confirmLabel: "Цэвэрлэх",
      danger: true,
    })
    if (!ok) return
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {}
    setValues(EMPTY)
    setAddress(companyAddress ?? EMPTY_ADDRESS)
    setSalaryMode("monthly")
    setLastAmount("")
    setTouched({})
    setSubmitted(false)
    setDirty(false)
    setDraftRestored(false)
  }

  const chooseSalaryMode = (next: SalaryMode) => {
    setSalaryMode(next)
    if (next === "negotiable") update({ salary: SALARY_NEGOTIABLE })
    else update({ salary: lastAmount, salaryType: next })
  }

  const blocked = mode === "create" && limitInfo !== null && (!limitInfo.approved || limitInfo.reached)

  const openPreview = () => setPreviewOpen(true)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (hasErrors) {
      const order: Field[] = ["title", "category", "workSchedule", "location", "salary", "description", "requirements"]
      const first = order.find((f) => errors[f])
      if (first) document.getElementById(first === "category" && categoryChoice === "other" ? "job-category-custom" : `job-${first}`)?.focus()
      return
    }
    if (blocked) return

    setSaving(true)
    try {
      const payload = {
        ...values,
        title: values.title.trim(),
        category: values.category.trim(),
        location: values.location.trim(),
        description: values.description.trim(),
        requirements: values.requirements.trim(),
        salaryType: values.salaryType,
        address: address.address.trim(),
        address_lat: address.address_lat,
        address_lng: address.address_lng,
      }
      const send = (confirmCredit?: boolean) =>
        fetch(mode === "create" ? "/api/jobs" : `/api/jobs/${jobId}`, {
          method: mode === "create" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mode === "create" ? payload : { ...payload, salary_type: payload.salaryType, status, confirmCredit }),
        })
      let response = await send()
      let result = await response.json()

      // Хаагдсан/хугацаа дууссан зарыг дахин нээх — M токен хасагдахыг зөвшөөрүүлнэ
      if (response.status === 409 && result.requiresCredit) {
        const remaining = typeof result.remaining === "number" ? result.remaining : null
        const cost = typeof result.cost === "number" ? result.cost : TOKEN_COSTS.reopen
        if (remaining !== null && remaining < cost) {
          throw new Error(`Зарыг дахин нээхэд ${formatTokens(cost)} хэрэгтэй, танд ${formatTokens(remaining)} үлдсэн байна. «Багц, төлбөр» хэсгээс багц худалдаж авна уу.`)
        }
        const ok = await showConfirm(
          `Зарыг дахин нээж ${JOB_POST_DAYS} хоногоор идэвхжүүлэхэд ${formatTokens(cost)} хасагдана.${remaining !== null ? ` Үлдэх: ${formatTokens(remaining - cost)}.` : ""}`,
          { title: "Зарыг дахин нээх үү?", confirmLabel: "Дахин нээх" }
        )
        if (!ok) return
        response = await send(true)
        result = await response.json()
      }
      if (!response.ok) throw new Error(result.error || "Хадгалж чадсангүй")

      doneRef.current = true
      if (mode === "create") {
        try {
          localStorage.removeItem(DRAFT_KEY)
        } catch {}
      }
      await showAlert(
        mode === "create"
          ? "Зар идэвхжиж, ажил хайгчдад харагдаж эхэллээ."
          : "Зарын өөрчлөлт хадгалагдлаа.",
        { title: mode === "create" ? "Зар нийтлэгдлээ" : "Хадгалагдлаа", tone: "success" }
      )
      router.push("/dashboard/company/post-job")
      router.refresh()
    } catch (err) {
      showAlert(getErrorMessage(err, "Серверт алдаа гарлаа. Дараа дахин оролдоно уу."), { tone: "error" })
    } finally {
      setSaving(false)
    }
  }

  // Ноорог localStorage-оос уншдаг тул серверт зурахгүй (hydration зөрөхөөс сэргийлнэ)
  if (!isClient) return <div className="min-h-96" aria-busy="true" />

  // values.category: жагсаалтын утга, «Бусад»-аар бичсэн салбар эсвэл (бичээгүй үед) "other"
  const categoryChoice = isJobCategory(values.category) ? values.category : values.category ? "other" : ""
  const customCategory = categoryChoice === "other" && values.category !== "other" ? values.category : ""
  const templates = getJobTemplates(categoryChoice)
  const categoryLabel = categoryChoice && categoryChoice !== "other" ? getJobCategoryLabel(categoryChoice) : "Ерөнхий загварууд"
  // Загварт сонгосон ажлын төрлийн мөрүүдийг нэмнэ (хагас цаг, дадлага г.м.)
  const jobTypeLabel = JOB_TYPE_TEMPLATE_LINES[values.jobType]?.label ?? null

  // Загвар ашиглах: бичсэн текст байвал солих эсэхийг асууна; нэр хоосон бол загварын нэрийг оруулна
  const applyTemplate = async (template: JobTemplate) => {
    setTemplatePickerId(null)
    if (values.description.trim() || values.requirements.trim()) {
      const ok = await showConfirm("Одоо бичсэн «Ажлын үүрэг» болон «Тавигдах шаардлага»-ыг загвараар солих уу?", {
        title: "Загвараар солих",
        confirmLabel: "Солих",
      })
      if (!ok) return
    }
    const adapted = adaptTemplateToJobType(template, values.jobType)
    update({
      description: adapted.description,
      requirements: adapted.requirements,
      ...(values.title.trim() ? {} : { title: template.title }),
    })
    setTouched((prev) => ({ ...prev, description: true, requirements: true }))
  }

  return (
    <>
      <LocationModal
        isOpen={locationOpen}
        value={values.location}
        onClose={() => {
          setLocationOpen(false)
          blur("location")
        }}
        onSelect={(name: string) => {
          update({ location: name })
          setLocationOpen(false)
          blur("location")
        }}
      />

      {blocked && limitInfo && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Одоогоор зар нийтлэх боломжгүй</p>
            <p className="mt-0.5">
              {!limitInfo.approved
                ? "Таны компани админаар баталгаажаагүй байна. Баталгаажсаны дараа зар нийтлэх боломжтой болно."
                : limitInfo.expired
                  ? "Таны багцын хугацаа дууссан байна. Шинэ зар нийтлэхийн тулд багц худалдаж авна уу."
                  : `Зар нийтлэхэд ${formatTokens(limitInfo.cost)} хэрэгтэй, танд ${formatTokens(limitInfo.remaining)} үлдсэн байна. Багц худалдаж авна уу.`}
            </p>
            {limitInfo.approved && (
              <a href="/dashboard/company/billing" className="mt-2 inline-block font-semibold text-amber-900 underline">
                Багц худалдаж авах
              </a>
            )}
          </div>
        </div>
      )}

      {draftRestored && (
        <div role="status" className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-sky-100 bg-sky-50 p-4 text-sm text-sky-800">
          <span className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 shrink-0" /> Өмнө бөглөж байсан ноорог сэргээгдлээ.
          </span>
          <button type="button" onClick={clearDraft} className="self-start sm:self-auto font-semibold text-sky-900 hover:underline">
            Цэвэрлэж шинээр эхлэх
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Ажлын байрны нэр */}
        <div>
          <div className="flex items-end justify-between gap-2">
            <Label htmlFor="job-title" required>Ажлын байрны нэр</Label>
            <span className="mb-2"><Counter value={values.title} max={JOB_FIELD_LIMITS.title} /></span>
          </div>
          <input
            id="job-title"
            type="text"
            placeholder="Жишээ нь: Кассчин, Бариста, Агуулахын ажилтан"
            className={`${fieldClass(state("title"))} h-12`}
            value={values.title}
            maxLength={JOB_FIELD_LIMITS.title}
            onChange={(e) => update({ title: e.target.value })}
            onBlur={() => blur("title")}
            aria-invalid={!!visible("title")}
            aria-describedby="job-title-error"
          />
          <FieldError id="job-title-error" error={visible("title")} />
        </div>

        {/* Ангилал */}
        <div>
          <Label htmlFor="job-category" required>Ангилал</Label>
          <Combobox
            id="job-category"
            options={[...JOB_CATEGORIES]}
            value={categoryChoice}
            onChange={(choice) => update({ category: choice === "other" ? customCategory || "other" : choice })}
            onBlur={() => {
              if (categoryChoice !== "other") blur("category")
            }}
            placeholder="Ангилал сонгох..."
            searchPlaceholder="Ангилал эсвэл албан тушаалаар хайх (жишээ: кассчин)"
            emptyText="Олдсонгүй. «Бусад»-ыг сонгоод салбараа бичнэ үү."
            invalid={!!visible("category") && categoryChoice !== "other"}
            describedBy="job-category-error"
          />
          {categoryChoice === "other" && (
            <div className="mt-3">
              <label htmlFor="job-category-custom" className="sr-only">Салбарын нэр</label>
              <input
                id="job-category-custom"
                type="text"
                autoFocus={!customCategory}
                value={customCategory}
                maxLength={CUSTOM_CATEGORY_MAX}
                onChange={(e) => update({ category: e.target.value || "other" })}
                onBlur={() => blur("category")}
                placeholder="Салбараа бичнэ үү (жишээ: Хөдөө аж ахуй, Уул уурхай)"
                aria-invalid={!!visible("category")}
                aria-describedby="job-category-error"
                className={`${fieldClass(state("category"))} h-12`}
              />
            </div>
          )}
          <FieldError id="job-category-error" error={visible("category")} />
        </div>

        {/* Ажлын цагийн төрөл */}
        <fieldset>
          <legend className="block text-sm font-semibold text-gray-700 mb-2">Ажлын цагийн төрөл</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup">
            {JOB_TYPE_OPTIONS.map((t) => {
              const selected = values.jobType === t.value
              return (
                <button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => update({ jobType: t.value })}
                  className={`h-10 px-4 rounded-full text-sm font-medium border transition ${
                    selected
                      ? "bg-orange-600 border-orange-600 text-white"
                      : "bg-white border-gray-200 text-gray-600 hover:border-orange-300 hover:text-orange-600"
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
        </fieldset>

        {/* Хагас цагийн ажлын цаг — ажилтны «Ажиллах боломжтой цаг»-тай ижил бүтэц, тохирох ажилтанд харагдана */}
        {isPartTime(values.jobType) && (
          <fieldset id="job-workSchedule" tabIndex={-1} aria-describedby="job-workSchedule-hint job-workSchedule-error" className="outline-none">
            <legend className="block text-sm font-semibold text-gray-700 mb-1">
              Ажлын өдөр, цаг <span className="text-red-500">*</span>
            </legend>
            <p id="job-workSchedule-hint" className="mb-3 text-xs text-gray-500">
              Долоо хоногийн аль өдөр, хэдээс хэдэн цагт ажиллуулахаа сонгоно уу. Ажил хайгчдад зарын дэлгэрэнгүйд харагдана.
            </p>
            <WeeklyScheduleEditor
              value={values.workSchedule ?? emptySchedule()}
              offLabel="Ажилгүй"
              invalid={!!visible("workSchedule")}
              onChange={(next) => update({ workSchedule: next })}
            />
            <FieldError id="job-workSchedule-error" error={visible("workSchedule")} />
          </fieldset>
        )}

        {/* Байршил */}
        <div>
          <Label htmlFor="job-location" required>Ажиллах байршил</Label>
          <button
            id="job-location"
            type="button"
            onClick={() => setLocationOpen(true)}
            aria-describedby="job-location-error"
            className={`${fieldClass(state("location"))} h-12 flex items-center gap-2 text-left`}
          >
            <MapPin className="w-4 h-4 text-gray-400 shrink-0" />
            <span className={values.location ? "text-gray-900" : "text-gray-400"}>
              {values.location || "Байршил сонгох..."}
            </span>
          </button>
          <FieldError id="job-location-error" error={visible("location")} />
        </div>

        {/* Ажлын байрны хаяг, газрын зураг — сонголттой. Ажил хайгчдад зарын дэлгэрэнгүйд газрын зургаар харагдана */}
        <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-gray-700">
                Ажлын байрны хаяг <span className="font-normal text-gray-400">(заавал биш)</span>
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                Газрын зураг дээр тэмдэглэвэл ажил хайгчид хаана ажиллахаа зарын дэлгэрэнгүйгээс харна.
              </p>
            </div>
            {companyAddress && !sameAddress(address, companyAddress) && (
              <button
                type="button"
                onClick={() => {
                  setAddress(companyAddress)
                  setDirty(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                <Building2 className="w-3.5 h-3.5 text-orange-500" /> Байгууллагын хаягийг ашиглах
              </button>
            )}
          </div>
          <CompanyAddressPicker
            value={address}
            onChange={updateAddress}
            inputClass={`${fieldClass("idle")} h-11`}
            inputId="job-address"
            label="Хаяг"
            placeholder="Жишээ: Хан-Уул дүүрэг, 15-р хороо, Шангри-Ла молл"
            replaceableAddress={companyAddress?.address}
          />
        </div>

        {/* Цалин */}
        <div>
          <Label htmlFor="job-salary" required>Цалин</Label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex p-1 bg-gray-100 rounded-xl sm:w-80 shrink-0" role="radiogroup" aria-label="Цалингийн нөхцөл">
              {(
                [
                  ["monthly", "Сараар"],
                  ["hourly", "Цагаар"],
                  ["negotiable", "Тохиролцоно"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={salaryMode === value}
                  onClick={() => chooseSalaryMode(value)}
                  className={`flex-1 h-10 text-sm font-semibold rounded-lg transition ${
                    salaryMode === value ? "bg-white text-orange-600 shadow-sm" : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {salaryMode !== "negotiable" ? (
              <div className="relative flex-1">
                <input
                  id="job-salary"
                  type="text"
                  inputMode="numeric"
                  placeholder={salaryMode === "monthly" ? "Жишээ нь: 2,500,000" : "Жишээ нь: 15,000"}
                  className={`${fieldClass(state("salary"))} h-12 pr-20 font-semibold tabular-nums`}
                  value={formatSalaryInput(values.salary === SALARY_NEGOTIABLE ? "" : values.salary)}
                  onChange={(e) => {
                    const digits = salaryDigits(e.target.value).slice(0, 10)
                    setLastAmount(digits)
                    update({ salary: digits, salaryType: salaryMode })
                  }}
                  onBlur={() => blur("salary")}
                  aria-invalid={!!visible("salary")}
                  aria-describedby="job-salary-error"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-400 pointer-events-none">
                  {salaryMode === "monthly" ? "₮ / сар" : "₮ / цаг"}
                </span>
              </div>
            ) : (
              <p className="flex-1 flex items-center h-12 px-4 rounded-xl bg-gray-50 border border-dashed border-gray-200 text-sm text-gray-500">
                Цалинг ярилцлагын үеэр тохиролцоно
              </p>
            )}
          </div>
          <FieldError id="job-salary-error" error={visible("salary")} />
        </div>

        {mode === "edit" && (
          <div>
            <Label htmlFor="job-status">Зарын төлөв</Label>
            <Select id="job-status" value={status} onChange={(e) => { setStatus(e.target.value); setDirty(true) }} className="h-12">
              {(initial?.status === "expired" ? [...STATUS_OPTIONS, EXPIRED_OPTION] : STATUS_OPTIONS).map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </Select>
            {(() => {
              const reopening = status === "active" && (initial?.status === "closed" || initial?.status === "expired")
              if (reopening) {
                return (
                  <p className="mt-1.5 text-xs text-amber-700">
                    Дахин нээхэд {formatTokens(TOKEN_COSTS.reopen)} хасагдаж, зар {JOB_POST_DAYS} хоног идэвхтэй болно.
                  </p>
                )
              }
              const left = initial?.status === "active" && status === "active" ? daysLeft(initial.expires_at) : null
              return left !== null && initial?.expires_at ? (
                <p className="mt-1.5 text-xs text-gray-500">
                  {new Date(initial.expires_at).toLocaleDateString("mn-MN")} хүртэл идэвхтэй ({left} хоног үлдсэн). Хугацааг жагсаалтын «Сунгах» товчоор сунгана.
                </p>
              ) : null
            })()}
          </div>
        )}

        {/* Ангилалд тохирох бэлэн загвар */}
        <div className="rounded-2xl border border-orange-100 bg-orange-50/50 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-5 h-5 text-orange-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-gray-900">Бэлэн загвараас эхлэх</p>
                <p className="text-xs text-gray-500">
                  {categoryChoice && categoryChoice !== "other"
                    ? `«${categoryLabel}» ангилалд тохирох ${templates.length} загвар`
                    : "Ангиллаа сонговол тухайн салбарт тохирох загварууд гарна"}
                </p>
                {jobTypeLabel && (
                  <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-orange-200">
                    <Sparkles className="w-3 h-3" aria-hidden="true" /> «{jobTypeLabel}» ажилд тааруулж бөглөнө
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTemplatePickerId("")}
              className="shrink-0 self-start sm:self-auto text-sm font-semibold text-orange-700 hover:text-orange-800"
            >
              Бүгдийг үзэх ({templates.length})
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {templates.slice(0, 6).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setTemplatePickerId(tpl.id)}
                className="h-9 px-3.5 rounded-full border border-orange-200 bg-white text-sm font-medium text-gray-700 hover:border-orange-400 hover:text-orange-700 transition"
              >
                {tpl.title}
              </button>
            ))}
          </div>
        </div>

        {templatePickerId !== null && (
          <JobTemplatePicker
            templates={templates}
            categoryLabel={categoryLabel}
            jobType={values.jobType}
            initialId={templatePickerId || undefined}
            onClose={() => setTemplatePickerId(null)}
            onApply={applyTemplate}
          />
        )}

        {/* Тайлбар, шаардлага */}
        {(
          [
            ["description", "Ажлын үүрэг, тодорхойлолт", "Гүйцэтгэх үндсэн үүрэг, ажлын цаг, ажлын орчин, олгох хангамжийн талаар бичнэ үү..."],
            ["requirements", "Тавигдах шаардлага", "Шаардлагатай туршлага, боловсрол, ур чадвар, хувь хүний чанарыг жагсааж бичнэ үү..."],
          ] as const
        ).map(([field, label, placeholder]) => (
          <div key={field}>
            <div className="flex items-end justify-between gap-2">
              <Label htmlFor={`job-${field}`} required>{label}</Label>
              <span className="mb-2"><Counter value={values[field]} max={JOB_FIELD_LIMITS[field]} /></span>
            </div>
            <textarea
              id={`job-${field}`}
              rows={6}
              placeholder={placeholder}
              className={`${fieldClass(state(field))} py-3 resize-y min-h-32 leading-relaxed`}
              value={values[field]}
              maxLength={JOB_FIELD_LIMITS[field]}
              onChange={(e) => update({ [field]: e.target.value })}
              onBlur={() => blur(field)}
              aria-invalid={!!visible(field)}
              aria-describedby={`job-${field}-error`}
            />
            <FieldError id={`job-${field}-error`} error={visible(field)} />
          </div>
        ))}

        {submitted && hasErrors && (
          <p role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
            <XCircle className="w-4 h-4 shrink-0" /> Улаанаар тэмдэглэсэн талбаруудыг засна уу.
          </p>
        )}

        {mode === "create" && limitInfo && !blocked && (
          <p className="text-right text-xs text-gray-500">
            Нийтлэхэд <b className="font-semibold text-gray-700">{formatTokens(limitInfo.cost)}</b> хасагдана · Үлдсэн:{" "}
            <b className="font-semibold text-gray-700">{formatTokens(limitInfo.remaining)}</b>
          </p>
        )}

        <div className="pt-2 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
          <button
            type="button"
            onClick={openPreview}
            className="h-12 px-5 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center justify-center gap-2 transition"
          >
            <Eye className="w-4 h-4" /> Урьдчилан харах
          </button>
          <button
            type="submit"
            disabled={saving || blocked}
            className="h-12 px-6 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-md shadow-orange-600/20 inline-flex items-center justify-center gap-2 transition"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === "create" ? <Send className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            {saving ? "Хадгалж байна..." : mode === "create" ? "Зар нийтлэх" : "Өөрчлөлт хадгалах"}
          </button>
        </div>
      </form>

      {/* Урьдчилан харах: ажил хайгчид харагдах хэлбэрээр */}
      {previewOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-100000 bg-slate-900/60 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 animate-in fade-in duration-200"
            onClick={() => setPreviewOpen(false)}
          >
            <div className="max-w-5xl mx-auto animate-in fade-in zoom-in-95 slide-in-from-bottom-6 duration-300" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Зарын урьдчилсан харагдац">
              <div className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-3 rounded-2xl bg-white/95 backdrop-blur px-4 py-3 shadow-lg">
                <p className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-orange-600" /> Ажил хайгчид ингэж харагдана
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  aria-label="Хаах"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:bg-gray-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="rounded-3xl bg-gray-50 p-2 sm:p-4">
                <JobDetailView
                  job={{
                    id: "preview",
                    title: values.title.trim() || "Ажлын байрны нэр",
                    category: values.category,
                    job_type: values.jobType,
                    salary_type: values.salaryType,
                    location: values.location || "Байршил сонгоогүй",
                    address: address.address.trim() || null,
                    address_lat: address.address_lat,
                    address_lng: address.address_lng,
                    salary: values.salary,
                    description: values.description,
                    requirements: values.requirements,
                    work_schedule: isPartTime(values.jobType) ? values.workSchedule : null,
                    created_at: new Date().toISOString(),
                    is_applied: false,
                    mt_company: company ? { id: "", name: company.name, logo_url: company.logo_url } : undefined,
                  }}
                  appliedJobIds={[]}
                  submitting={false}
                  checkingProfile={false}
                  getCompanyLogoUrl={getCompanyLogoUrl}
                  getJobTypeText={getJobTypeLabel}
                  getSalaryTypeText={(t) => (t === "hourly" ? "Цагийн" : "Сарын")}
                  formatSalary={(s) => (s && /^\d+$/.test(s) ? `${Number(s).toLocaleString()} ₮` : s || SALARY_NEGOTIABLE)}
                  handleCompanyClick={(e) => e.preventDefault()}
                  triggerApplyConfirmation={async () => {}}
                  onClose={() => setPreviewOpen(false)}
                  action={() => (
                    <span className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-orange-600/90 text-white text-sm font-bold opacity-80 cursor-default">
                      Анкет илгээх
                    </span>
                  )}
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
