"use client"

import { useEffect, useState, type FormEvent } from "react"
import { createPortal } from "react-dom"
import { CalendarPlus, Loader2, X } from "lucide-react"
import { addMonths, daysBetween, formatDate } from "@/lib/employeeContracts"
import ContractFilesInput, { toContractFiles, type FileItem } from "./ContractFilesInput"

const OPTIONS = [
  { label: "3 сар", months: 3 },
  { label: "6 сар", months: 6 },
  { label: "1 жил", months: 12 },
  { label: "2 жил", months: 24 },
]

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

interface Props {
  contractId: string
  employeeName: string
  currentEndDate: string
  onClose: () => void
  onExtended: (newEndDate: string) => void
}

// Гэрээ сунгах цонх: шинэ дуусах огноо (түргэн сонголттой), тэмдэглэл, нэмэлт гэрээний хуудас
export default function ExtendContractDialog({ contractId, employeeName, currentEndDate, onClose, onExtended }: Props) {
  // Сунгалт хуучин гэрээ дууссаны маргаашаас эхэлнэ
  const from = nextDay(currentEndDate)
  const [endDate, setEndDate] = useState(addMonths(from, 12))
  const [note, setNote] = useState("")
  const [files, setFiles] = useState<FileItem[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose()
    document.addEventListener("keydown", onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.removeEventListener("keydown", onKey)
      document.body.style.overflow = prev
    }
  }, [onClose, saving])

  const uploading = files.some((f) => f.status === "uploading" || f.status === "preparing")
  const valid = endDate > currentEndDate
  const addedDays = valid ? daysBetween(currentEndDate, endDate) : 0

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!valid) return setError("Шинэ дуусах огноо одоогийн дуусах огнооноос хойш байх ёстой.")
    if (uploading) return setError("Хуудас хуулж дуустал түр хүлээнэ үү.")
    if (files.some((f) => f.status === "error")) return setError("Хуулж чадаагүй хуудсыг дахин хуулах эсвэл хасна уу.")

    setSaving(true)
    try {
      const res = await fetch(`/api/company/employee-contracts/${contractId}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ new_end_date: endDate, note, files: toContractFiles(files) }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || "Сунгахад алдаа гарлаа.")
      onExtended(endDate)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Сунгахад алдаа гарлаа.")
      setSaving(false)
    }
  }

  const chip = (active: boolean) =>
    `px-3.5 py-1.5 rounded-full border text-sm font-medium transition ${
      active ? "border-orange-500 bg-orange-50 text-orange-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:hover:bg-white/5"
    }`

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm sm:p-4" role="dialog" aria-modal="true" aria-labelledby="extend-title">
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600">
            <CalendarPlus className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="extend-title" className="text-lg font-bold text-slate-900">Гэрээ сунгах</h2>
            <p className="text-sm text-slate-500 truncate">{employeeName} · одоо {formatDate(currentEndDate)}-нд дуусна</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Хаах" className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {error && <div className="p-3 rounded-xl text-sm font-semibold bg-rose-50 text-rose-600 border border-rose-100">{error}</div>}

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">Хэдэн хугацаагаар сунгах вэ?</span>
            <div className="flex flex-wrap gap-2">
              {OPTIONS.map((o) => {
                const target = addMonths(from, o.months)
                return (
                  <button key={o.months} type="button" onClick={() => setEndDate(target)} aria-pressed={endDate === target} className={chip(endDate === target)}>
                    {o.label}
                  </button>
                )
              })}
            </div>
          </div>

          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1.5">Шинэ дуусах огноо *</span>
            <input
              type="date"
              required
              min={nextDay(currentEndDate)}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5"
            />
            {valid && (
              <span className="mt-1.5 block text-xs text-slate-500">
                {formatDate(currentEndDate)} → <span className="font-semibold text-slate-700">{formatDate(endDate)}</span> · {addedDays} хоног нэмэгдэнэ
              </span>
            )}
          </label>

          <label className="block">
            <span className="block text-sm font-medium text-slate-700 mb-1.5">Тэмдэглэл <span className="font-normal text-slate-400">· ажилтанд харагдахгүй</span></span>
            <input
              type="text"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Жишээ: Цалин 10% нэмэгдсэн"
              className="w-full px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-900/5"
            />
          </label>

          <div>
            <span className="block text-sm font-medium text-slate-700 mb-1">Сунгалтын гэрээ / нэмэлт гэрээ</span>
            <span className="block text-xs text-slate-400 mb-2">Заавал биш. Сунгалтын баримтын зургийг хавсаргана.</span>
            <ContractFilesInput items={files} onChange={setFiles} disabled={saving} />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 border-t border-slate-100 px-5 sm:px-6 py-4">
          <button type="button" onClick={onClose} disabled={saving} className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50">
            Болих
          </button>
          <button type="submit" disabled={saving || uploading || !valid} className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white shadow-sm transition disabled:opacity-50 inline-flex items-center justify-center gap-2">
            {(saving || uploading) && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Сунгаж байна..." : uploading ? "Хуудас хуулж байна..." : "Сунгах"}
          </button>
        </div>
      </form>
    </div>,
    document.body
  )
}
