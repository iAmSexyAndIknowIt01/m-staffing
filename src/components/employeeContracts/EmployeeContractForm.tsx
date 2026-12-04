"use client"

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { AlertCircle, Check, CloudUpload, Loader2 } from "lucide-react"
import {
  GENDER_LABELS,
  addMonths,
  daysBetween,
  isDraftEmpty,
  todayUB,
  type ContractExtension,
  type DraftData,
  type EmployeeContract,
  type Gender,
} from "@/lib/employeeContracts"
import { trackDraftSave } from "./draftSync"
import ContractFilesInput, { toContractFiles, toFileItems, type FileItem } from "./ContractFilesInput"

type FileWithUrl = EmployeeContract["files"][number] & { url?: string | null }

export type ContractWithUrls = Omit<EmployeeContract, "files" | "extensions"> & {
  files: FileWithUrl[]
  extensions?: (Omit<ContractExtension, "files"> & { files: FileWithUrl[] })[]
  // Энэ имэйлээр MStaffing-д бүртгэлтэй ажилтан байгаа эсэх (дэлгэрэнгүйд)
  staff_registered?: boolean
}

export type DraftWithUrls = {
  id: string
  updated_at: string
  data: Omit<DraftData, "files"> & { files: FileWithUrl[] }
}

interface Props {
  // Засах үед одоогийн гэрээ, шинээр үүсгэхэд undefined
  initial?: ContractWithUrls
  // Шинэ гэрээг үргэлжлүүлэх үед хадгалсан ноорог
  draft?: DraftWithUrls
  onSaved: (id: string) => void
  onCancel: () => void
}

const DRAFTS_API = "/api/company/employee-contracts/drafts"
const AUTOSAVE_DELAY = 1200

type FormValues = DraftData["values"]

function buildDraft(values: FormValues, indefinite: boolean, files: FileItem[]): DraftData {
  return { values, indefinite, files: toContractFiles(files) }
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })

const inputClass =
  "w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5 transition"

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-slate-700 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block mt-1.5 text-xs text-slate-400">{hint}</span>}
    </label>
  )
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-8">
      <div className="pb-4 mb-5 border-b border-slate-100">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  )
}

const DURATIONS: { label: string; months: number | null }[] = [
  { label: "3 сар", months: 3 },
  { label: "6 сар", months: 6 },
  { label: "1 жил", months: 12 },
  { label: "2 жил", months: 24 },
  { label: "Хугацаагүй", months: null },
]

// Ажилтантай байгуулсан гэрээг бүртгэх / засах форм
export default function EmployeeContractForm({ initial, draft, onSaved, onCancel }: Props) {
  const src = draft?.data.values
  const [values, setValues] = useState<FormValues>({
    employee_name: initial?.employee_name ?? src?.employee_name ?? "",
    gender: (initial?.gender ?? src?.gender ?? "") as Gender | "",
    birth_date: initial?.birth_date ?? src?.birth_date ?? "",
    position: initial?.position ?? src?.position ?? "",
    employee_email: initial?.employee_email ?? src?.employee_email ?? "",
    start_date: initial?.start_date ?? src?.start_date ?? "",
    end_date: initial?.end_date ?? src?.end_date ?? "",
    note: initial?.note ?? src?.note ?? "",
  })
  const [indefinite, setIndefinite] = useState(initial ? !initial.end_date : (draft?.data.indefinite ?? false))
  const [files, setFiles] = useState<FileItem[]>(() => toFileItems(initial?.files ?? draft?.data.files ?? []))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ---- Ноорог: шинэ гэрээ үүсгэх үед өөрчлөлт бүрийг автоматаар хадгална ----
  const autosave = !initial
  const current = buildDraft(values, indefinite, files)
  const currentKey = JSON.stringify(current)
  const [savedKey, setSavedKey] = useState(() => (draft ? currentKey : JSON.stringify(buildDraft(values, indefinite, []))))
  const [savedAt, setSavedAt] = useState<string | null>(draft?.updated_at ?? null)
  const [draftState, setDraftState] = useState<"idle" | "saving" | "error">("idle")
  const [leaving, setLeaving] = useState(false)
  const draftId = useRef<string | null>(draft?.id ?? null)
  const savedKeyRef = useRef(savedKey)
  const latest = useRef(current)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const finished = useRef(false)

  // Хадгалалтуудыг дараалуулна: анхны POST дуусахаас өмнө PUT явуулахгүй
  const saveDraft = useCallback(() => {
    queue.current = queue.current.then(async () => {
      const data = latest.current
      const key = JSON.stringify(data)
      if (finished.current || key === savedKeyRef.current || isDraftEmpty(data)) return
      setDraftState("saving")
      try {
        const id = draftId.current
        const res = await fetch(id ? `${DRAFTS_API}/${id}` : DRAFTS_API, {
          method: id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: key,
          keepalive: true,
        })
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Ноорог хадгалж чадсангүй.")
        if (!id && result.id) {
          draftId.current = result.id
          // Хуудсыг дахин ачаалахад ч ноорог үргэлжилнэ
          window.history.replaceState(window.history.state, "", `${window.location.pathname}?draft=${result.id}`)
        }
        savedKeyRef.current = key
        setSavedKey(key)
        setSavedAt(result.updated_at ?? new Date().toISOString())
        setDraftState("idle")
      } catch {
        setDraftState("error")
      }
    })
    trackDraftSave(queue.current)
    return queue.current
  }, [])

  const flushDraft = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    return saveDraft()
  }, [saveDraft])

  useEffect(() => {
    latest.current = current
    if (!autosave || currentKey === savedKeyRef.current) return
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      saveDraft()
    }, AUTOSAVE_DELAY)
  }, [autosave, current, currentKey, saveDraft])

  // Хуудаснаас гарах (цэсээр шилжих, таб хаах) үед хадгалаагүй өөрчлөлтийг илгээнэ
  useEffect(() => {
    if (!autosave) return
    const onUnload = () => {
      if (timer.current || latest.current && JSON.stringify(latest.current) !== savedKeyRef.current) flushDraft()
    }
    window.addEventListener("pagehide", onUnload)
    return () => {
      window.removeEventListener("pagehide", onUnload)
      if (timer.current) flushDraft()
    }
  }, [autosave, flushDraft])

  const dirty = autosave && currentKey !== savedKey && !isDraftEmpty(current)

  const handleSaveForLater = async () => {
    setLeaving(true)
    await flushDraft()
    onCancel()
  }

  const set = (field: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((prev) => ({ ...prev, [field]: e.target.value }))

  const uploading = files.some((f) => f.status === "uploading" || f.status === "preparing")
  const doneCount = files.filter((f) => f.status === "done").length

  // Эхлэх огнооноос түгээмэл хугацаагаар дуусах огноог бөглөнө
  const applyDuration = (months: number | null) => {
    if (months === null) {
      setIndefinite(true)
      return
    }
    setIndefinite(false)
    setValues((prev) => {
      const start = prev.start_date || todayUB()
      return { ...prev, start_date: start, end_date: addMonths(start, months) }
    })
  }
  const activeDuration = indefinite
    ? null
    : DURATIONS.find((d) => d.months !== null && values.start_date && values.end_date === addMonths(values.start_date, d.months))?.months
  const durationDays =
    !indefinite && values.start_date && values.end_date && values.end_date >= values.start_date
      ? daysBetween(values.start_date, values.end_date) + 1
      : null
  const failed = files.some((f) => f.status === "error")

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (uploading) return setError("Файл хуулж дуустал түр хүлээнэ үү.")
    if (failed) return setError("Хуулж чадаагүй файлыг дахин хуулах эсвэл хасна уу.")
    if (!values.gender) return setError("Хүйсийг сонгоно уу.")
    const contractFiles = toContractFiles(files)
    if (contractFiles.length === 0) return setError("Гэрээний зураг эсвэл PDF-ийг хуулна уу.")

    setSaving(true)
    try {
      // Хүлээгдэж буй ноорог хадгалалтыг дуусгаад, дахин хадгалахыг зогсооно
      if (autosave) {
        if (timer.current) clearTimeout(timer.current)
        timer.current = null
        await queue.current
      }
      const res = await fetch(initial ? `/api/company/employee-contracts/${initial.id}` : "/api/company/employee-contracts", {
        method: initial ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          end_date: indefinite ? null : values.end_date || null,
          files: contractFiles,
          ...(autosave && draftId.current ? { draft_id: draftId.current } : {}),
        }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || "Хадгалахад алдаа гарлаа.")
      finished.current = true
      onSaved(initial?.id ?? result.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Хадгалахад алдаа гарлаа.")
      window.scrollTo({ top: 0, behavior: "smooth" })
    } finally {
      setSaving(false)
    }
  }

  const busy = saving || leaving

  const draftStatus = !autosave ? null : draftState === "saving" ? (
    <span className="inline-flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Ноорог хадгалж байна…</span>
  ) : draftState === "error" ? (
    <span className="inline-flex items-center gap-1.5 text-rose-600"><AlertCircle className="h-3.5 w-3.5" /> Ноорог хадгалж чадсангүй</span>
  ) : dirty ? (
    <span className="inline-flex items-center gap-1.5"><CloudUpload className="h-3.5 w-3.5" /> Өөрчлөлт хадгалагдана…</span>
  ) : savedAt ? (
    <span className="inline-flex items-center gap-1.5 text-emerald-600"><Check className="h-3.5 w-3.5" /> Ноорог хадгалагдсан {timeOf(savedAt)}</span>
  ) : null

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="p-4 rounded-2xl font-bold text-sm shadow-sm bg-rose-50 text-rose-600 border border-rose-100">{error}</div>
      )}

      <Section
        title="Гэрээний зураг"
        description="Байгуулсан гэрээгээ хуудас бүрээр нь зураг (эсвэл PDF) болгон хуулна. Гэрээний заалтуудыг систем рүү гараар оруулах шаардлагагүй."
      >
        <ContractFilesInput items={files} onChange={setFiles} disabled={busy} />
      </Section>

      <Section title="Ажилтны мэдээлэл">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Ажилтны овог, нэр *">
            <input type="text" required maxLength={150} value={values.employee_name} onChange={set("employee_name")} placeholder="Жишээ: Батын Болд" className={inputClass} />
          </Field>
          <Field label="Албан тушаал *">
            <input type="text" required maxLength={150} value={values.position} onChange={set("position")} placeholder="Жишээ: Кассчин" className={inputClass} />
          </Field>
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-1.5">Хүйс *</span>
            <div role="radiogroup" aria-label="Хүйс" className="grid grid-cols-2 gap-2">
              {(Object.keys(GENDER_LABELS) as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  role="radio"
                  aria-checked={values.gender === g}
                  onClick={() => setValues((prev) => ({ ...prev, gender: g }))}
                  className={`px-4 py-2.5 rounded-lg border text-sm font-semibold transition ${
                    values.gender === g
                      ? "border-orange-500 bg-orange-50 text-orange-700 ring-2 ring-orange-500/15"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {GENDER_LABELS[g]}
                </button>
              ))}
            </div>
          </div>
          <Field label="Төрсөн огноо *">
            <input type="date" required min="1900-01-01" max={todayUB()} value={values.birth_date} onChange={set("birth_date")} className={inputClass} />
          </Field>
          <div className="md:col-span-2">
            <Field
              label="Ажилтны имэйл"
              hint="Заавал биш. Ажилтан MStaffing-д энэ имэйлээр бүртгэлтэй бол гэрээгээ «Миний гэрээ» хэсгээс харж, танилцсанаа баталгаажуулна."
            >
              <input
                type="email"
                maxLength={254}
                autoComplete="off"
                value={values.employee_email}
                onChange={set("employee_email")}
                placeholder="Жишээ: bold@gmail.com"
                className={inputClass}
              />
            </Field>
          </div>
        </div>
      </Section>

      <Section title="Гэрээний хугацаа">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Эхлэх огноо *">
            <input type="date" required value={values.start_date} onChange={set("start_date")} className={inputClass} />
          </Field>
          <Field label={indefinite ? "Дуусах огноо" : "Дуусах огноо *"}>
            <input
              type="date"
              required={!indefinite}
              disabled={indefinite}
              min={values.start_date || undefined}
              value={indefinite ? "" : values.end_date}
              onChange={set("end_date")}
              className={`${inputClass} disabled:bg-slate-50 dark:disabled:bg-white/5 disabled:text-slate-400`}
            />
          </Field>
        </div>
        <div>
          <span className="block text-xs font-medium text-slate-500 mb-2">Түргэн сонголт</span>
          <div className="flex flex-wrap gap-2">
            {DURATIONS.map((d) => {
              const selected = d.months === null ? indefinite : activeDuration === d.months
              return (
                <button
                  key={d.label}
                  type="button"
                  onClick={() => (d.months === null && indefinite ? setIndefinite(false) : applyDuration(d.months))}
                  aria-pressed={selected}
                  className={`px-3.5 py-1.5 rounded-full border text-sm font-medium transition ${
                    selected ? "border-orange-500 bg-orange-50 text-orange-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {d.label}
                </button>
              )
            })}
          </div>
          {durationDays !== null && (
            <p className="mt-2 text-xs text-slate-500">Нийт {durationDays} хоног</p>
          )}
        </div>
        <Field label="Тэмдэглэл" hint="Заавал биш. Зөвхөн танай байгууллагад харагдана, ажилтанд харагдахгүй.">
          <textarea rows={3} maxLength={2000} value={values.note} onChange={set("note")} className={`${inputClass} resize-y`} />
        </Field>
      </Section>

      {/* Урт формд товч үргэлж харагдана */}
      <div className="sticky bottom-0 z-20 -mx-4 sm:mx-0 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 border-t border-slate-200 bg-white/95 backdrop-blur px-4 py-3 sm:rounded-2xl sm:border sm:shadow-lg sm:px-5">
        <div className="sm:mr-auto flex flex-col items-center sm:items-start gap-0.5 text-xs text-slate-500">
          <span>{uploading ? "Хуудас хуулж байна…" : doneCount ? `${doneCount} хуудас хуулагдсан` : "Гэрээний зураг хуулаагүй байна"}</span>
          {draftStatus}
        </div>
        {autosave ? (
          <button
            type="button"
            onClick={handleSaveForLater}
            disabled={busy}
            title="Одоогийн мэдээллийг хадгалаад дараа үргэлжлүүлнэ"
            className="px-6 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:hover:bg-white/5 transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {leaving && <Loader2 className="w-4 h-4 animate-spin" />}
            Түр хадгалах
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-6 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"
          >
            Цуцлах
          </button>
        )}
        <button
          type="submit"
          disabled={busy || uploading}
          className="px-6 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white shadow-sm transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          {(saving || uploading) && <Loader2 className="w-4 h-4 animate-spin" />}
          {saving ? "Хадгалж байна..." : uploading ? "Файл хуулж байна..." : initial ? "Өөрчлөлтийг хадгалах" : "Гэрээ хадгалах"}
        </button>
      </div>
    </form>
  )
}
