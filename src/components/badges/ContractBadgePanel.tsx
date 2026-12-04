"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { Award, Check, Clock, Gift, Loader2, X } from "lucide-react"
import { badgeDef, badgesFor, openBadgeCount, type BadgeGiver, type BadgeSlot, type GivenBadge } from "@/lib/contractBadges"
import { formatDate } from "@/lib/employeeContracts"
import BadgeMedal from "./BadgeMedal"

interface Props {
  // Badge өгөх API: /api/company/employee-contracts/<id>/badges эсвэл /api/staff/...
  endpoint: string
  giver: BadgeGiver
  // Гэрээ өөрчлөгдөх (сунгах, танилцах) бүрт дахин ачаална
  reloadKey?: string | number
}

interface Data {
  slots: BadgeSlot[]
  received: GivenBadge[]
  blocked: string | null
}

const periodLabel = (p: number) => (p === 0 ? "Анхны гэрээ" : `${p}-р сунгалт`)

// Гэрээний үе бүр дууссаны дараа нөгөө талдаа badge өгөх хэсэг
export default function ContractBadgePanel({ endpoint, giver, reloadKey }: Props) {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [picking, setPicking] = useState<BadgeSlot | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetch(endpoint)
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Badge-ийн мэдээлэл ачааллахад алдаа гарлаа.")
        if (!cancelled) setData(result)
      })
      .catch((err: Error) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [endpoint, reload, reloadKey])

  if (error) return <div className="p-4 rounded-2xl text-sm font-semibold bg-rose-50 text-rose-600 border border-rose-100">{error}</div>
  if (!data) return null

  const target = giver === "company" ? "ажилтандаа" : "ажил олгогчдоо"
  const other = giver === "company" ? "Ажилтан" : "Ажил олгогч"
  const receivedGiver: BadgeGiver = giver === "company" ? "staff" : "company"
  const open = openBadgeCount(data.slots)

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Award className="h-5 w-5 text-orange-500" /> Badge
        </h2>
        {open > 0 && !data.blocked && (
          <span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-700">{open} badge өгөх боломжтой</span>
        )}
      </div>
      <p className="text-sm text-slate-500 mb-4">
        Гэрээний хугацаа (анхны болон сунгалт бүр) дуусахад {target} нэг badge өгнө. Badge профайл дээр нь олон нийтэд харагдана.
      </p>

      {data.blocked && open > 0 && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-300">{data.blocked}</div>
      )}

      <ul className="badge-in divide-y divide-slate-100">
        {data.slots.map((slot, i) => {
          const given = slot.given ? badgeDef(giver, slot.given.badge) : null
          return (
            <li key={slot.period} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0" style={{ "--d": 100 + i * 110 } as React.CSSProperties}>
              {slot.given ? (
                <BadgeMedal giver={giver} badge={slot.given.badge} size="sm" />
              ) : (
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-dashed border-slate-200 text-slate-300">
                  {slot.ended ? <Gift className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-800">{periodLabel(slot.period)}</p>
                <p className="text-xs text-slate-500">
                  {formatDate(slot.start)} – {slot.end ? formatDate(slot.end) : "хугацаагүй"}
                  {slot.given && given && <> · <span className="font-semibold text-slate-700">{given.label}</span> өгсөн</>}
                  {!slot.given && !slot.ended && (slot.end ? " · дууссаны дараа өгнө" : " · хугацаагүй гэрээнд badge өгөхгүй")}
                </p>
              </div>
              {!slot.given && slot.ended && (
                <button
                  type="button"
                  onClick={() => setPicking(slot)}
                  disabled={!!data.blocked}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-white/10 dark:disabled:text-slate-500"
                >
                  <Gift className="h-4 w-4" /> Badge өгөх
                </button>
              )}
              {slot.given && <Check className="h-5 w-5 shrink-0 text-emerald-500" aria-label="Өгсөн" />}
            </li>
          )
        })}
      </ul>

      {data.received.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-3">{other} танд өгсөн</p>
          <ul className="badge-in flex flex-wrap gap-4">
            {data.received.map((r, i) => (
              <li key={r.period} className="flex items-center gap-2.5" style={{ "--d": 100 + i * 110 } as React.CSSProperties}>
                <BadgeMedal giver={receivedGiver} badge={r.badge} size="sm" />
                <div>
                  <p className="text-sm font-semibold text-slate-800">{badgeDef(receivedGiver, r.badge)?.label ?? r.badge}</p>
                  <p className="text-xs text-slate-500">{periodLabel(r.period)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {picking && (
        <BadgePicker
          endpoint={endpoint}
          giver={giver}
          slot={picking}
          onClose={() => setPicking(null)}
          onGiven={() => {
            setPicking(null)
            setReload((n) => n + 1)
          }}
        />
      )}
    </section>
  )
}

function BadgePicker({ endpoint, giver, slot, onClose, onGiven }: { endpoint: string; giver: BadgeGiver; slot: BadgeSlot; onClose: () => void; onGiven: () => void }) {
  const [selected, setSelected] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const options = Object.entries(badgesFor(giver))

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

  const submit = async () => {
    if (!selected) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ period: slot.period, badge: selected }),
      })
      const result = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(result.error || "Badge өгөхөд алдаа гарлаа.")
      onGiven()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Badge өгөхөд алдаа гарлаа.")
      setSaving(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm sm:p-4" role="dialog" aria-modal="true" aria-labelledby="badge-title">
      <div className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 sm:px-6 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600">
            <Gift className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="badge-title" className="text-lg font-bold text-slate-900">Badge өгөх</h2>
            <p className="text-sm text-slate-500">
              {periodLabel(slot.period)} · {formatDate(slot.start)} – {slot.end ? formatDate(slot.end) : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Хаах" className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">
          {error && <div className="mb-4 p-3 rounded-xl text-sm font-semibold bg-rose-50 text-rose-600 border border-rose-100">{error}</div>}
          <p className="text-sm text-slate-600 mb-4">Хамгийн тохирох нэг badge-ийг сонгоно уу. Өгсний дараа өөрчлөх боломжгүй.</p>
          <div className="grid grid-cols-2 gap-2.5">
            {options.map(([key, def]) => {
              const active = selected === key
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelected(key)}
                  aria-pressed={active}
                  className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${
                    active ? "border-orange-500 bg-orange-50 ring-2 ring-orange-500/20" : "border-slate-200 bg-white hover:bg-slate-50 dark:hover:bg-white/5"
                  }`}
                >
                  <BadgeMedal giver={giver} badge={key} size="sm" tooltip={false} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800">{def.label}</span>
                    <span className="block text-xs leading-snug text-slate-500">{def.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex gap-2 border-t border-slate-100 px-5 sm:px-6 py-4">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:hover:bg-white/5">
            Болих
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!selected || saving}
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Gift className="h-4 w-4" />} Өгөх
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
