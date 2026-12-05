"use client"

import { useEffect, useState } from "react"
import { Award } from "lucide-react"
import { badgeDef, type BadgeCount } from "@/lib/contractBadges"
import BadgeMedal from "./BadgeMedal"

interface Props {
  // Хэний badge: ажилтан (ажил олгогчдоос авсан) эсвэл компани (ажилтнуудаас авсан)
  type: "staff" | "company"
  id: string | null | undefined // uuid эсвэл "me"
  className?: string
  // Өөр картын дотор: хүрээ, сүүдэргүй
  bare?: boolean
}

// Профайл дээрх badge-ийн хэсэг
export default function ProfileBadges({ type, id, className = "", bare }: Props) {
  const [badges, setBadges] = useState<BadgeCount[] | null>(null)
  const [total, setTotal] = useState(0)
  const giver = type === "staff" ? "company" : "staff"

  useEffect(() => {
    if (!id) return
    let cancelled = false
    fetch(`/api/badges?type=${type}&id=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((result) => {
        if (cancelled || !result) return
        setBadges(result.badges ?? [])
        setTotal(result.total ?? 0)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [type, id])

  if (!id || badges === null) return null

  return (
    <section className={`${bare ? "" : "bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6"} ${className}`}>
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Award className="h-5 w-5 text-orange-500" /> Badge-ууд
        </h2>
        {total > 0 && <span className="text-xs font-semibold text-slate-500">Нийт {total}</span>}
      </div>
      {badges.length === 0 ? (
        <p className="text-sm text-slate-500">
          {type === "staff"
            ? "Одоогоор badge аваагүй байна. Гэрээний хугацаа дуусахад ажил олгогч badge өгөх боломжтой."
            : "Одоогоор badge аваагүй байна. Гэрээний хугацаа дуусахад ажилтнууд badge өгөх боломжтой."}
        </p>
      ) : (
        <ul className="badge-in flex flex-wrap gap-x-1 gap-y-4">
          {badges.map((b, i) => {
            const source = b.source ?? giver
            const def = badgeDef(source, b.badge)
            return (
              <li
                key={`${source}:${b.badge}`}
                className="flex w-20 flex-col items-center text-center"
                style={{ "--d": 120 + i * 110 } as React.CSSProperties}
              >
                <BadgeMedal giver={source} badge={b.badge} count={b.count} />
                <span className="badge-label mt-2 text-xs font-semibold leading-tight text-slate-700">{def?.label}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
