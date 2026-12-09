"use client"

import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarCheck,
  ChevronRight,
  CreditCard,
  Inbox,
  Lightbulb,
  Loader2,
  Lock,
  Plus,
  Search,
  User,
  Users,
  type LucideIcon,
} from "lucide-react"
import { useState, useEffect, useRef } from "react"
import TokenIntroModal, { hasSeenTokenIntro } from "@/components/company/billing/TokenIntroModal"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { getErrorMessage } from "@/lib/errors"
import { showAlert } from "@/components/common/AppDialog"
import { formatTokens } from "@/lib/planCatalog"
import EmptyState from "@/components/common/EmptyState"
import FoalLean from "@/components/common/FoalLean"
import HeroSkyline from "./HeroSkyline"
import CountUp from "@/components/landing/CountUp"
import { delay } from "./dashMotion"
import StatCard, { ARROW_HOVER, CARD_HOVER, ICON_HOVER } from "./DashStatCard"
import LoadingLayout from "@/components/common/LoadingLayout"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"
import { useCompanyAccess } from "@/components/company/CompanyAccess"
import { navAllowed } from "@/lib/teamPermissions"

interface TipData {
  id: number
  title: string
  content: string
}

interface DashboardData {
  stats: {
    openJobsCount: number
    totalApplicantsCount: number
    interviewCount: number
  }
  subscription: {
    planName: string
    status: string
    // M токен
    tokenLimit: number
    postCost: number
    used: number
    remaining: number
    expiresAt: string
    // Хамгийн түрүүнд дуусах токены огноо (ISO), 30 хоногт дуусах үлдэгдэл
    nextExpiry?: string | null
    expiringSoon?: number
  }
  activeJobs: Array<{
    id: string
    title: string
    totalApplicants: number
    newApplicants: number
    status: string
    views: number
  }>
  recentApplicants: Array<{
    id: string
    name: string
    role: string
    time: string
    avatar: string | null
  }>
  tips: TipData[]
}

const WEEKDAYS = ["Ням", "Даваа", "Мягмар", "Лхагва", "Пүрэв", "Баасан", "Бямба"]

const QUICK_LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard/company/applicants", label: "Ирсэн анкетууд", icon: Inbox },
  { href: "/dashboard/company/post-job", label: "Ажлын зарууд", icon: Briefcase },
  { href: "/dashboard/company/search-staff", label: "Ажилтан хайх", icon: Search },
  { href: "/dashboard/company/profile", label: "Компанийн профайл", icon: Building2 },
]

function SectionHeader({ title, href, linkLabel }: { title: string; href?: string; linkLabel?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3 px-1">
      <h2 className="text-lg font-bold text-gray-900">{title}</h2>
      {href && (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-orange-600 hover:text-orange-700">
          {linkLabel} <ChevronRight className="w-4 h-4" />
        </Link>
      )}
    </div>
  )
}

export default function CompanyView() {
  const router = useRouter()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTipIndex, setActiveTipIndex] = useState(0)
  // M токен системийн танилцуулга — нэг удаа автоматаар гарна
  const [showTokenIntro, setShowTokenIntro] = useState(false)
  const [checkingApproval, setCheckingApproval] = useState(false)
  // Багийн гишүүнд эрхгүй үйлдлийг харуулахгүй
  const access = useCompanyAccess()
  const [now] = useState(() => new Date())

  const isFetched = useRef(false)

  useEffect(() => {
    async function fetchDashboardData() {
      if (isFetched.current) return
      isFetched.current = true

      try {
        const res = await fetch("/api/company/dashboard")
        if (!res.ok) throw new Error("Удирдлагын мэдээллийг татаж чадсангүй.")
        const result = await res.json()
        if (!result.success) throw new Error(result.error || "Алдаа гарлаа.")
        setData(result)
        if (!hasSeenTokenIntro()) setShowTokenIntro(true)
      } catch (err) {
        setError(getErrorMessage(err))
        isFetched.current = false
      } finally {
        setLoading(false)
      }
    }

    fetchDashboardData()
  }, [])

  // Зарын жагсаалтын «Зар нэмэх»-тэй ижил: компани админаар баталгаажсан эсэхийг шалгана
  const handleAddJob = async () => {
    if (checkingApproval) return
    setCheckingApproval(true)
    try {
      const res = await fetch("/api/company/check-approval")
      const result = await res.json()
      if (!res.ok) throw new Error(result.error || "Компанийн төлөв шалгахад алдаа гарлаа.")
      if (result.is_approved === "approved") {
        router.push("/dashboard/company/post-job/add")
      } else {
        showAlert("Таны компани админаар баталгаажаагүй байна. Админ баталгаажуулсны дараа зар оруулах боломжтой болно.", {
          tone: "warning",
          title: "Зар оруулах боломжгүй",
        })
      }
    } catch (err) {
      showAlert(getErrorMessage(err, "Сүлжээний алдаа гарлаа. Дахин оролдоно уу."), { tone: "error" })
    } finally {
      setCheckingApproval(false)
    }
  }

  if (loading) {
    return <LoadingLayout loading />
  }

  if (error || !data) {
    return (
      <div role="alert" className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-2xl text-sm">
        {error || "Мэдээлэл олдсонгүй."}
      </div>
    )
  }

  const { stats, activeJobs, recentApplicants, subscription, tips = [] } = data
  // Багц нь M токен: зар нийтлэх, ажилтанд хүсэлт илгээх бүрт тодорхой хэмжээ хасагдана
  const limit = Math.max(subscription.tokenLimit ?? 0, 0)
  const used = subscription.used ?? 0
  const remaining = subscription.remaining ?? 0
  const postCost = subscription.postCost ?? 1000
  const isExpired = subscription.status !== "Идэвхтэй"
  // Шинэ зар нийтлэхэд токен хүрэлцэхгүй
  const isLimitReached = isExpired || remaining < postCost
  const limitPercent = limit > 0 && !isExpired ? Math.min((used / limit) * 100, 100) : 100
  const currentTip = tips[activeTipIndex]
  const newApplicantsTotal = activeJobs.reduce((sum, job) => sum + (job.newApplicants || 0), 0)

  const addJobButton = !access.can("jobs", "create") ? null : isLimitReached ? (
    <button
      type="button"
      onClick={() =>
        showAlert(
          isExpired
            ? "Таны багцын хугацаа дууссан байна. Шинэ зар нийтлэхийн тулд багц худалдаж авна уу."
            : `Зар нийтлэхэд ${formatTokens(postCost)} хэрэгтэй, танд ${formatTokens(remaining)} үлдсэн байна. Багц худалдаж авна уу.`,
          { tone: "warning", title: isExpired ? "Багцын хугацаа дууссан" : "M токен хүрэлцэхгүй" }
        )
      }
      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-2xl bg-white/10 border border-white/15 text-slate-300 text-sm font-semibold"
    >
      <Lock className="w-4 h-4" /> {isExpired ? "Багц дууссан" : "Токен дууссан"}
    </button>
  ) : (
    <button
      type="button"
      onClick={handleAddJob}
      disabled={checkingApproval}
      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold shadow-lg shadow-orange-500/20 transition disabled:opacity-70"
    >
      {checkingApproval ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Ажлын зар нэмэх
    </button>
  )

  return (
    <div className="space-y-6 sm:space-y-8">
      {showTokenIntro && <TokenIntroModal onClose={() => setShowTokenIntro(false)} />}
      {/* ТОЛГОЙ */}
      <section className="dash-hero bg-linear-to-r from-slate-900 via-slate-800 to-slate-900 rounded-4xl text-white shadow-xl shadow-slate-950/10 p-6 pb-20 sm:p-8 sm:pb-24 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <HeroSkyline />
        <div className="relative z-1">
          <p style={delay(200)} className="dash-in text-sm font-medium text-slate-300">
            {now.getMonth() + 1} сарын {now.getDate()}, {WEEKDAYS[now.getDay()]} гараг
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            <h1 style={delay(280)} className="dash-in text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight min-w-0">Компанийн удирдлага</h1>
            <DashboardPageHelp onDark />
          </div>
          <p style={delay(360)} className="dash-in mt-2 text-sm sm:text-base text-slate-300">
            {newApplicantsTotal > 0
              ? `Танай зарууд ${newApplicantsTotal} шинэ анкет хүлээн авсан байна.`
              : "Зар, анкет, багцаа эндээс удирдана."}
          </p>
        </div>
        <div style={delay(440)} className="dash-in relative z-1">
          {addJobButton && <FoalLean>{addJobButton}</FoalLean>}
        </div>
      </section>

      {/* ЛИМИТ ДҮҮРСЭН АНХААРУУЛГА */}
      {isLimitReached && access.can("billing", "create") && (
        <section style={delay(240)} className={`dash-in bg-amber-50 border border-amber-200 rounded-3xl p-5 hover:shadow-amber-500/10 ${CARD_HOVER} flex flex-col sm:flex-row sm:items-center gap-4`}>
          <div className="flex-1">
            <h2 className="font-semibold text-amber-900">{isExpired ? "Багцын хугацаа дууссан" : "M токен хүрэлцэхгүй байна"}</h2>
            <p className="text-sm text-amber-800/80 mt-0.5">
              {isExpired
                ? "Шинэ зар нийтлэхийн тулд багц худалдаж авна уу. Одоо байгаа зарууд хэвээр харагдана."
                : `Танд ${formatTokens(remaining)} үлдсэн бөгөөд зар нийтлэхэд ${formatTokens(postCost)} хэрэгтэй. Багц худалдаж авна уу.`}
            </p>
          </div>
          <Link
            href="/dashboard/company/billing"
            className="shrink-0 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition"
          >
            <CreditCard className="w-4 h-4" /> Багц авах
          </Link>
        </section>
      )}

      {/* ТОЙМ */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <StatCard
          icon={Briefcase}
          accent="orange"
          label="Нээлттэй ажлын байр"
          value={stats.openJobsCount}
          hint={`Нийтлэх эрх ${remaining} үлдсэн`}
          href="/dashboard/company/post-job"
          delayMs={300}
        />
        <StatCard
          icon={Inbox}
          accent="emerald"
          label="Ирсэн нийт анкет"
          value={stats.totalApplicantsCount}
          hint={newApplicantsTotal > 0 ? `${newApplicantsTotal} шинэ анкет` : "Бүх зарын анкет"}
          href="/dashboard/company/applicants"
          delayMs={380}
        />
        <StatCard
          icon={CalendarCheck}
          accent="sky"
          label="Ярилцлагад урьсан"
          value={stats.interviewCount}
          hint="Ярилцлагын шатанд буй"
          href="/dashboard/company/applicants"
          delayMs={460}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* ЗҮҮН */}
        <div className="lg:col-span-2 space-y-6 sm:space-y-8">
          {/* ИДЭВХТЭЙ ЗАРУУД */}
          <section style={delay(520)} className="dash-in">
            <SectionHeader
              title="Идэвхтэй зарууд"
              href={activeJobs.length > 0 ? "/dashboard/company/post-job" : undefined}
              linkLabel={`Бүгдийг үзэх (${activeJobs.length})`}
            />
            {activeJobs.length === 0 ? (
              <EmptyState
                compact
                illustration="walk"
                title="Идэвхтэй ажлын байр алга"
                description="Ажлын зар нийтэлснээр тохирох ажилтнуудаас анкет хүлээн авч эхэлнэ."
              />
            ) : (
              <ul className="space-y-3">
                {activeJobs.slice(0, 4).map((job, i) => (
                  <li key={job.id} style={delay(600 + i * 80)} className="dash-in">
                    <Link
                      href={`/dashboard/company/post-job/${job.id}/applicants`}
                      className={`group flex items-center gap-4 bg-white border border-gray-100 rounded-2xl shadow-sm p-4 sm:p-5 hover:border-orange-200 ${CARD_HOVER}`}
                    >
                      <span className={`w-11 h-11 shrink-0 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center ${ICON_HOVER}`}>
                        <Briefcase className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3 className="font-semibold text-gray-900 truncate group-hover:text-orange-600 transition">{job.title}</h3>
                          {job.newApplicants > 0 && (
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-orange-600 text-white text-xs font-semibold">
                              <CountUp value={String(job.newApplicants)} duration={1000} delay={700 + i * 80} /> шинэ
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" /> <CountUp value={String(job.totalApplicants)} duration={1200} delay={700 + i * 80} /> анкет
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <BarChart3 className="w-3.5 h-3.5" /> <CountUp value={String(job.views)} duration={1400} delay={700 + i * 80} /> үзэлт
                          </span>
                        </div>
                      </div>
                      <span className="hidden sm:inline text-sm font-semibold text-orange-600">Анкетууд</span>
                      <ChevronRight className={`w-5 h-5 text-gray-300 group-hover:text-orange-500 shrink-0 ${ARROW_HOVER}`} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* СҮҮЛД ИРСЭН АНКЕТ */}
          <section style={delay(720)} className="dash-in">
            <SectionHeader
              title="Сүүлд ирсэн анкетууд"
              href={recentApplicants.length > 0 ? "/dashboard/company/applicants" : undefined}
              linkLabel="Бүгдийг үзэх"
            />
            {recentApplicants.length === 0 ? (
              <EmptyState
                compact illustration="folder" title="Ирсэн анкет алга" description="Шинэ анкет ирэхэд энд харагдана." />
            ) : (
              <ul className={`bg-white border border-gray-100 rounded-2xl shadow-sm divide-y divide-gray-100 overflow-hidden hover:border-orange-100 ${CARD_HOVER}`}>
                {recentApplicants.map((applicant, i) => (
                  <li key={applicant.id} style={delay(800 + i * 70)} className="dash-in">
                    <Link
                      href={`/dashboard/company/applicants/profile/?id=${applicant.id}`}
                      className="group flex items-center gap-4 p-4 sm:px-5 hover:bg-gray-50 transition"
                    >
                      <span className={`w-11 h-11 shrink-0 rounded-full bg-gray-100 overflow-hidden flex items-center justify-center ring-2 ring-transparent group-hover:ring-orange-200 ${ICON_HOVER}`}>
                        {applicant.avatar ? (
                          <img src={applicant.avatar} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-5 h-5 text-gray-400" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-900 truncate group-hover:text-orange-600 transition">{applicant.name}</p>
                        <p className="text-sm text-gray-500 truncate">{applicant.role}</p>
                      </div>
                      <span className="text-xs text-gray-400 shrink-0">{applicant.time}</span>
                      <ChevronRight className={`w-5 h-5 text-gray-300 group-hover:text-orange-500 shrink-0 ${ARROW_HOVER}`} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* БАРУУН */}
        <aside className="space-y-6 lg:sticky lg:top-6">
          {/* БАГЦ */}
          <section style={delay(560)} className={`dash-in bg-white border border-gray-100 rounded-3xl shadow-sm p-5 sm:p-6 hover:border-orange-100 ${CARD_HOVER}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-gray-500">Одоогийн багц</p>
                <h2 className="text-lg font-bold text-gray-900">{subscription.planName}</h2>
              </div>
              <span
                className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
                  subscription.status === "Идэвхтэй" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"
                }`}
              >
                {subscription.status}
              </span>
            </div>

            <div className="mt-5">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Үлдсэн M токен</span>
                <span className="font-semibold text-gray-900 tabular-nums">
                  <CountUp value={remaining.toLocaleString("en-US")} duration={1200} delay={850} /> / {limit.toLocaleString("en-US")}
                </span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className={`dash-bar h-full rounded-full transition-all duration-500 ${isLimitReached ? "bg-red-500" : "bg-orange-500"}`}
                  style={{ width: `${limitPercent}%`, ...delay(850) }}
                />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                ≈ {Math.floor(remaining / postCost)} зар нийтлэх боломжтой
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Ойрын дуусах огноо:{" "}
                <span className="font-medium text-gray-700">
                  {subscription.nextExpiry ? new Date(subscription.nextExpiry).toLocaleDateString("mn-MN") : "Хугацаагүй"}
                </span>
              </p>
              {(subscription.expiringSoon ?? 0) > 0 && (
                <p className="mt-1 text-xs font-medium text-amber-700">
                  {formatTokens(subscription.expiringSoon ?? 0)} 30 хоногийн дотор дуусна
                </p>
              )}
            </div>

            {access.can("billing", "view") && <Link
              href="/dashboard/company/billing"
              className="mt-5 w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition"
            >
              <CreditCard className="w-4 h-4" /> Багц, төлбөр
            </Link>}
          </section>

          {/* ШУУД ХОЛБООС */}
          <section style={delay(640)} className={`dash-in bg-white border border-gray-100 rounded-3xl shadow-sm p-2 hover:border-orange-100 ${CARD_HOVER}`}>
            <h2 className="px-3 pt-3 pb-2 text-sm font-semibold text-gray-900">Шууд холбоос</h2>
            <ul>
              {QUICK_LINKS.filter(({ href }) => navAllowed(href, access.permissions)).map(({ href, label, icon: Icon }, i) => (
                <li key={href} style={delay(700 + i * 60)} className="dash-in">
                  <Link href={href} className="group flex items-center gap-3 px-3 py-3 rounded-2xl hover:bg-gray-50 transition">
                    <span className={`w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center ${ICON_HOVER}`}>
                      <Icon className="w-4.5 h-4.5" />
                    </span>
                    <span className="flex-1 text-sm font-medium text-gray-700 group-hover:text-gray-900">{label}</span>
                    <ChevronRight className={`w-4 h-4 text-gray-300 group-hover:text-orange-500 ${ARROW_HOVER}`} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {/* ЗӨВЛӨГӨӨ */}
          <section style={delay(820)} className={`dash-in group bg-amber-50/70 border border-amber-100 rounded-3xl p-5 hover:border-amber-200 hover:shadow-amber-500/10 ${CARD_HOVER}`}>
            {currentTip ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lightbulb className={`w-5 h-5 text-amber-600 ${ICON_HOVER}`} />
                    <span className="text-sm font-semibold text-amber-900">HR зөвлөгөө</span>
                  </div>
                  {tips.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setActiveTipIndex((prev) => (prev + 1) % tips.length)}
                      className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                    >
                      Дараагийнх
                    </button>
                  )}
                </div>
                <h3 className="mt-3 font-semibold text-sm text-gray-900">{currentTip.title}</h3>
                <p className="mt-1 text-sm text-gray-600 leading-relaxed line-clamp-4">{currentTip.content}</p>
                <Link
                  href="/dashboard/company/tips"
                  className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-orange-600 hover:text-orange-700"
                >
                  Бүх зөвлөгөө <ChevronRight className="w-4 h-4" />
                </Link>
              </>
            ) : (
              <>
                <h3 className="font-semibold text-sm text-gray-900">Асуух зүйл байна уу?</h3>
                <p className="mt-1 text-sm text-gray-600 leading-relaxed">
                  Зар нийтлэх, тохирох ажилтан хайхад тусламж хэрэгтэй бол бидэнтэй холбогдоорой.
                </p>
              </>
            )}
            <Link href="/dashboard/support" className="mt-3 block text-xs text-gray-500 hover:text-gray-700">
              Тусламж авах →
            </Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
