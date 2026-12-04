"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { FilePen, Loader2, Trash2 } from "lucide-react"
import { showConfirm } from "@/components/common/AppDialog"
import { waitForDraftSaves } from "./draftSync"
import { formatDate, type DraftData } from "@/lib/employeeContracts"

const BASE = "/dashboard/company/employee-contracts"

type Draft = { id: string; data: DraftData; updated_at: string }

function updatedLabel(iso: string) {
  const d = new Date(iso)
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false })
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  return `${formatDate(ymd)} ${time}`
}

// Хадгалах товч дарахаас өмнө орхисон (автоматаар хадгалсан) гэрээнүүд
export default function ContractDrafts() {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [removing, setRemoving] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    waitForDraftSaves()
      .then(() => fetch("/api/company/employee-contracts/drafts"))
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((result) => !cancelled && setDrafts(result.data ?? []))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (drafts.length === 0) return null

  const remove = async (d: Draft) => {
    const ok = await showConfirm("Ноорог болон хуулсан хуудсууд нь бүрмөсөн устна.", {
      title: "Ноорог устгах уу?",
      confirmLabel: "Устгах",
      danger: true,
      subject: { name: d.data.values.employee_name || "Нэргүй ноорог", details: [d.data.values.position].filter(Boolean) },
    })
    if (!ok) return
    setRemoving(d.id)
    const res = await fetch(`/api/company/employee-contracts/drafts/${d.id}`, { method: "DELETE" }).catch(() => null)
    if (res?.ok) setDrafts((list) => list.filter((x) => x.id !== d.id))
    setRemoving(null)
  }

  return (
    <section className="rounded-2xl border border-dashed border-orange-300 bg-orange-50/40 dark:bg-orange-500/5 p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-3">
        <FilePen className="h-4 w-4 text-orange-600" />
        <h2 className="text-sm font-semibold text-slate-900">
          Дуусаагүй гэрээ <span className="ml-1 font-normal text-slate-400">{drafts.length}</span>
        </h2>
      </div>
      <ul className="space-y-2">
        {drafts.map((d) => {
          const v = d.data.values
          const pages = d.data.files?.length ?? 0
          return (
            <li key={d.id} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 sm:px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className={`truncate font-semibold ${v.employee_name ? "text-slate-900" : "text-slate-400 italic"}`}>
                  {v.employee_name || "Нэргүй ноорог"}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {[v.position, pages ? `${pages} хуудас` : null, `Засварласан ${updatedLabel(d.updated_at)}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(d)}
                disabled={removing === d.id}
                aria-label="Ноорог устгах"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition disabled:opacity-50"
              >
                {removing === d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </button>
              <Link
                href={`${BASE}/new?draft=${d.id}`}
                className="shrink-0 rounded-lg bg-orange-500 hover:bg-orange-600 px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition"
              >
                Үргэлжлүүлэх
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
