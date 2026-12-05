"use client"

import { Handshake } from "lucide-react"
import { useState, useEffect } from "react"
import { getErrorMessage } from "@/lib/errors"
import LoadingLayout from "@/components/common/LoadingLayout"
import BackLink from "@/components/common/BackLink"
import EmptyState from "@/components/common/EmptyState"
import { CARD_HOVER, ICON_HOVER } from "@/lib/cardMotion"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

interface Prep {
  id: string
  title: string
  icon: string
  content: string
  detail_url: string
  created_at: string
}

export default function InterviewPrepPage() {
  const [preps, setPreps] = useState<Prep[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchPreps() {
      try {
        const res = await fetch("/api/staff/blog/interview-prep")
        if (!res.ok) throw new Error("Ярилцлагын бэлтгэлүүдийг ачаалж чадсангүй.")
        const data = await res.json()
        setPreps(data)
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setLoading(false)
      }
    }
    fetchPreps()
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
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight min-w-0">Ажлын бэлтгэл</h1>
          <DashboardPageHelp />
        </div>
      </div>

      <div className="stagger-in space-y-6">
        {preps.map((prep) => (
          <div key={prep.id} className={`group bg-white border border-gray-100 p-6 md:p-8 rounded-4xl shadow-sm space-y-4 hover:border-orange-200 ${CARD_HOVER}`}>
            <div className="flex items-center gap-3">
              <span className={`w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 ${ICON_HOVER}`}><Handshake className="w-6 h-6" /></span>
              <div>
                <h3 className="font-bold text-lg text-gray-900">{prep.title}</h3>
                <p className="text-xs text-gray-400 font-medium">{prep.created_at}</p>
              </div>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed font-medium whitespace-pre-line">
              {prep.content}
            </p>
          </div>
        ))}

        {preps.length === 0 && (
          <EmptyState title="Одоогоор зөвлөмж алга" description="Шинэ зөвлөмж нэмэгдэхэд энд харагдана." />
        )}
      </div>
    </div>
  )
}