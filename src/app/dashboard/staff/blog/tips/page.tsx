"use client"

import { Lightbulb } from "lucide-react"
import { useState, useEffect } from "react"
import { getErrorMessage } from "@/lib/errors"
import LoadingLayout from "@/components/common/LoadingLayout"
import BackLink from "@/components/common/BackLink"
import EmptyState from "@/components/common/EmptyState"
import { CARD_HOVER, ICON_HOVER } from "@/lib/cardMotion"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

interface Tip {
  id: string
  title: string
  icon: string
  content: string
  detail_url: string
  created_at: string
}

export default function TipsPage() {
  const [tips, setTips] = useState<Tip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchTips() {
      try {
        const res = await fetch("/api/staff/blog/tips")
        if (!res.ok) throw new Error("Зөвлөгөөнүүдийг ачаалж чадсангүй.")
        const data = await res.json()
        setTips(data)
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setLoading(false)
      }
    }
    fetchTips()
  }, [])

  if (loading) {
    return <LoadingLayout loading />
  }

  if (error) {
    return <div className="text-center py-12 text-red-500 font-medium">{error}</div>
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8 py-6 animate-fade-in">
      <div className="space-y-2">
        <BackLink href="/dashboard" label="Хянах самбар" />
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight min-w-0">Зөвлөгөө</h1>
          <DashboardPageHelp />
        </div>
      </div>

      <div className="stagger-in space-y-6">
        {tips.map((tip) => (
          <div key={tip.id} className={`group bg-white border border-gray-100 p-6 md:p-8 rounded-4xl shadow-sm space-y-4 hover:border-orange-200 ${CARD_HOVER}`}>
            <div className="flex items-center gap-3">
              <span className={`w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 ${ICON_HOVER}`}><Lightbulb className="w-6 h-6" /></span>
              <div>
                <h3 className="font-bold text-lg text-gray-900">{tip.title}</h3>
                <p className="text-xs text-gray-400 font-medium">{tip.created_at}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed font-medium whitespace-pre-line">
              {tip.content}
            </p>
          </div>
        ))}

        {tips.length === 0 && (
          <EmptyState title="Одоогоор зөвлөгөө алга" description="Шинэ зөвлөгөө нэмэгдэхэд энд харагдана." />
        )}
      </div>
    </div>
  )
}