"use client"

import Link from "next/link"
import { Suspense, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import BackLink from "@/components/common/BackLink"
import LoadingLayout from "@/components/common/LoadingLayout"
import EmployeeContractForm, { type DraftWithUrls } from "@/components/employeeContracts/EmployeeContractForm"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

const BASE = "/dashboard/company/employee-contracts"

function NewContract() {
  const router = useRouter()
  const params = useSearchParams()
  // Зөвхөн анх нээхэд уншина: автомат хадгалалт URL-д ?draft= нэмэхэд дахин ачаалахгүй
  const [draftId] = useState(() => params.get("draft"))
  const [draft, setDraft] = useState<DraftWithUrls | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!draftId) return
    let cancelled = false
    fetch(`/api/company/employee-contracts/drafts/${draftId}`)
      .then(async (res) => {
        const result = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(result.error || "Ноорог ачааллахад алдаа гарлаа.")
        if (!cancelled) setDraft(result.data)
      })
      .catch((err: Error) => !cancelled && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [draftId])

  if (draftId && error) {
    return (
      <div className="p-4 rounded-2xl text-sm bg-rose-50 text-rose-600 border border-rose-100">
        <p className="font-bold">{error}</p>
        <Link href={BASE} className="mt-2 inline-block font-semibold underline">
          Гэрээнүүд рүү буцах
        </Link>
      </div>
    )
  }
  if (draftId && !draft) return <LoadingLayout loading />

  return (
    <EmployeeContractForm
      draft={draft ?? undefined}
      onSaved={(id) => router.push(`${BASE}/${id}`)}
      onCancel={() => router.push(BASE)}
    />
  )
}

export default function NewEmployeeContractPage() {
  return (
    <div className="w-full max-w-5xl mx-auto animate-fade-in px-4 sm:px-6 lg:px-8 pb-16 space-y-6">
      <div className="pt-2">
        <BackLink href={BASE} label="Гэрээнүүд" />
        <div className="mt-3 flex items-center gap-1.5">
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight min-w-0">Гэрээ нэмэх</h1>
          <DashboardPageHelp />
        </div>
        <p className="text-gray-500 mt-1 text-xs md:text-sm">
          Өөрийн байгууллагын гэрээгээ байгуулсны дараа зургийг нь хуулж, ажилтны үндсэн мэдээллийг оруулна. Оруулсан мэдээлэл автоматаар
          хадгалагдах тул дараа нь үргэлжлүүлж болно.
        </p>
      </div>
      <Suspense fallback={<LoadingLayout loading />}>
        <NewContract />
      </Suspense>
    </div>
  )
}
