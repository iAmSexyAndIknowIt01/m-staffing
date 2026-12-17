"use client";
import { SALARY_NEGOTIABLE, getJobCategoryLabel, isPartTime } from "@/lib/jobPost";
import { WEEK_DAYS, enabledDays, toSchedule } from "@/lib/weeklySchedule";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Layers,
  Loader2,
  MapPin,
  Users,
  Wallet,
} from "lucide-react";
import type { JobDetail, JobDetailHelpers } from "@/types/job";
import DashboardPageHelp from "@/components/common/DashboardPageHelp"
import CompanyLocationMap from "@/components/company/CompanyLocationMap"
import { googleMapsUrl, hasCoords } from "@/lib/osmMap"

function formatDate(value: string) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}

function InfoRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3 border-b border-gray-50 last:border-0">
      <span className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{label}</p>
        <div className="mt-0.5 text-sm font-bold text-gray-800 break-words">{children}</div>
      </div>
    </div>
  );
}

// Хагас цагийн зарын долоо хоногийн ажлын цаг
function WorkScheduleSection({ value }: { value: unknown }) {
  const schedule = toSchedule(value);
  if (enabledDays(schedule).length === 0) return null;
  return (
    <section className="bg-white border border-gray-100 rounded-4xl shadow-sm p-6 sm:p-8">
      <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
        <CalendarClock className="w-5 h-5 text-orange-500" aria-hidden="true" /> Ажлын өдөр, цаг
      </h2>
      <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
        {WEEK_DAYS.map(([key, label]) => {
          const day = schedule[key];
          return (
            <li
              key={key}
              className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm ${
                day.enabled ? "bg-orange-50 text-gray-900" : "bg-gray-50 text-gray-400"
              }`}
            >
              <span className="font-medium">{label}</span>
              <span className={day.enabled ? "font-semibold text-orange-700 tabular-nums" : ""}>
                {day.enabled ? `${day.from} — ${day.to}` : "Ажилгүй"}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TextSection({ title, text, empty }: { title: string; text?: string | null; empty: string }) {
  return (
    <section className="bg-white border border-gray-100 rounded-4xl shadow-sm p-6 sm:p-8">
      <h2 className="text-lg font-bold text-gray-900 pb-3 mb-4 border-b border-gray-50 flex items-center gap-2">
        <span className="w-1.5 h-5 rounded-full bg-orange-500" /> {title}
      </h2>
      {text?.trim() ? (
        <p className="text-[15px] leading-7 text-gray-700 whitespace-pre-line">{text}</p>
      ) : (
        <p className="text-sm text-gray-400">{empty}</p>
      )}
    </section>
  );
}

// Ажил хайгчид харагдах ажлын байрны дэлгэрэнгүй — компанийн профайлтай ижил албан ёсны загвар
export default function JobDetailView({
  job,
  appliedJobIds = [],
  submitting,
  checkingProfile,
  getCompanyLogoUrl,
  getJobTypeText,
  getSalaryTypeText,
  formatSalary,
  handleCompanyClick,
  triggerApplyConfirmation,
  onClose,
  action,
  topSection,
}: JobDetailHelpers & {
  job: JobDetail
  onClose: () => void
  // «Анкет илгээх» товчны оронд харуулах элемент (жишээ нь хүсэлтийн хуудсанд төлөв)
  action?: (variant: "header" | "mobile") => ReactNode
  // Толгой хэсгийн шууд доор (үндсэн агуулгаас дээр) харуулах нэмэлт хэсэг
  topSection?: ReactNode
}) {
  const isApplied = job.is_applied || (Array.isArray(appliedJobIds) && appliedJobIds.includes(job.id));
  const company = job.mt_company;
  const companyId = company?.id || company?.company_id;
  const logoUrl = getCompanyLogoUrl(company?.logo_url);
  const companyName = company?.name || "Байгууллагын нэр нууцалсан";

  // formatSalary нь өөрөө "₮" нэмдэг тул дахин нэмэхгүй
  const negotiable = !job.salary || job.salary.trim() === SALARY_NEGOTIABLE || job.salary_type === "negotiable";
  const salaryText = negotiable ? "Тохиролцоно" : formatSalary(job.salary);
  const pinned = hasCoords(job.address_lat, job.address_lng);
  const salaryTypeText = !negotiable && job.salary_type ? getSalaryTypeText(job.salary_type) : null;

  const busy = submitting || checkingProfile;

  const applyButton = (extraClass = "") => (
    <button
      type="button"
      onClick={() => triggerApplyConfirmation(job.id)}
      disabled={isApplied || busy}
      className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl text-sm font-bold transition-all active:scale-[0.98] ${
        isApplied
          ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-not-allowed"
          : "bg-orange-600 text-white hover:bg-orange-700 shadow-md shadow-orange-600/20 disabled:opacity-60 disabled:cursor-wait"
      } ${extraClass}`}
    >
      {isApplied ? (
        <>
          <CheckCircle2 className="w-4 h-4" /> Анкет илгээгдсэн
        </>
      ) : busy ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" /> {submitting ? "Илгээж байна..." : "Шалгаж байна..."}
        </>
      ) : (
        "Анкет илгээх"
      )}
    </button>
  );

  return (
    <div className="stagger-in w-full max-w-5xl mx-auto pb-28 lg:pb-12 pt-2 sm:px-2 space-y-6">
      <div>
        <button
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-gray-600 bg-white border border-gray-100 hover:border-orange-100 hover:text-orange-600 rounded-2xl transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" /> Буцах
        </button>
      </div>

      {/* ТОЛГОЙ ХЭСЭГ — staff хянах самбарын banner-тай ижил */}
      <section className="bg-linear-to-r from-slate-900 via-slate-800 to-slate-900 rounded-4xl text-white shadow-xl shadow-slate-950/10 p-6 sm:p-8">
        {/* Компьютер дээр лого картын агуулгын өндөртэй тэнцүү дөрвөлжин болно */}
        <div className="flex flex-col md:flex-row md:items-stretch gap-5 md:gap-6">
          <button
            type="button"
            onClick={(e) => handleCompanyClick(e, company)}
            disabled={!companyId}
            className="relative w-20 h-20 sm:w-24 sm:h-24 md:w-auto md:h-auto md:min-h-28 md:aspect-square md:self-stretch shrink-0 bg-white rounded-2xl md:rounded-3xl shadow-lg shadow-slate-950/30 ring-1 ring-white/10 hover:scale-[1.03] transition-transform disabled:cursor-default disabled:hover:scale-100"
            title={companyId ? "Байгууллагын профайл үзэх" : undefined}
          >
            {/* absolute — зураг өөрийн хэмжээгээр картыг өндөрсгөхгүй, картын өндрийг дагана */}
            {logoUrl ? (
              <img src={logoUrl} alt={`${companyName} лого`} className="absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)] object-contain rounded-xl md:rounded-2xl" />
            ) : (
              <Building2 className="absolute inset-0 m-auto w-1/2 h-1/2 text-orange-300" strokeWidth={1.5} />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {job.category && (
                <span className="px-2.5 py-0.5 text-xs font-bold bg-white/10 text-slate-300 rounded-lg uppercase border border-white/10">{getJobCategoryLabel(job.category)}</span>
              )}
              {job.job_type && (
                <span className="px-2.5 py-0.5 text-xs font-medium bg-white/10 text-slate-300 rounded-lg border border-white/10">{getJobTypeText(job.job_type)}</span>
              )}
              {isApplied && (
                <span className="px-2.5 py-0.5 text-xs font-bold bg-emerald-400/15 text-emerald-200 rounded-lg border border-emerald-300/20 inline-flex items-center gap-1"><Check className="w-3 h-3" aria-hidden="true" />Хүсэлт илгээсэн</span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight break-words min-w-0">{job.title}</h1>
              <DashboardPageHelp onDark />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              {companyId ? (
                <button
                  type="button"
                  onClick={(e) => handleCompanyClick(e, company)}
                  className="text-sm sm:text-base font-bold text-[#1877F2] hover:text-[#4294FF] hover:underline underline-offset-4 transition"
                >
                  {companyName}
                </button>
              ) : (
                <p className="text-sm sm:text-base font-bold text-[#1877F2]">{companyName}</p>
              )}
              {company && <VerifiedBadge className="w-4 h-4" />}
            </div>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300/90 font-medium">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-orange-300" /> {job.location || "Байршил тодорхойгүй"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-orange-300" /> {formatDate(job.created_at)}
              </span>
            </div>
          </div>

          {/* Цалин + үйлдэл (компьютер) */}
          <div className="hidden md:flex flex-col items-end gap-3 shrink-0 text-right">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300/80">Цалин</p>
              <p className="text-2xl font-extrabold text-emerald-300">{salaryText}</p>
              {salaryTypeText && <p className="text-xs font-medium text-slate-300/80">{salaryTypeText}</p>}
            </div>
            {action ? action("header") : applyButton(isApplied ? "" : "bg-white! text-orange-700! hover:bg-orange-50! shadow-slate-950/30!")}
          </div>
        </div>
      </section>

      {topSection}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* ЗҮҮН: ҮҮРЭГ, ШААРДЛАГА */}
        <div className="lg:col-span-2 space-y-6">
          {isPartTime(job.job_type) && <WorkScheduleSection value={job.work_schedule} />}
          <TextSection title="Ажлын үүрэг" text={job.description} empty="Ажлын үүргийн тайлбар оруулаагүй байна." />
          <TextSection title="Тавигдах шаардлага" text={job.requirements} empty="Тавигдах шаардлага оруулаагүй байна." />
        </div>

        {/* БАРУУН: АЖЛЫН БАЙРНЫ МЭДЭЭЛЭЛ, БАЙГУУЛЛАГА */}
        <aside className="space-y-6 lg:sticky lg:top-6">
          <section className="bg-white border border-gray-100 rounded-4xl shadow-sm p-6">
            <h2 className="text-lg font-bold text-gray-900 pb-2">Ажлын байрны мэдээлэл</h2>
            <InfoRow icon={<Wallet className="w-4 h-4" />} label="Цалин">
              <span className="text-emerald-600">{salaryText}</span>
              {salaryTypeText && <span className="text-gray-400 font-medium"> · {salaryTypeText}</span>}
            </InfoRow>
            <InfoRow icon={<Briefcase className="w-4 h-4" />} label="Ажлын төрөл">
              {job.job_type ? getJobTypeText(job.job_type) : "—"}
            </InfoRow>
            <InfoRow icon={<Layers className="w-4 h-4" />} label="Ангилал">
              {getJobCategoryLabel(job.category) || "—"}
            </InfoRow>
            <InfoRow icon={<MapPin className="w-4 h-4" />} label="Байршил">
              {job.location || "—"}
              {job.address?.trim() && <span className="block mt-0.5 font-medium text-gray-500">{job.address}</span>}
            </InfoRow>
            {pinned && (
              <div className="pt-3 space-y-2">
                <CompanyLocationMap lat={job.address_lat as number} lng={job.address_lng as number} label={job.title} />
                <a
                  href={googleMapsUrl(job.address_lat as number, job.address_lng as number)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Google Maps-д нээх
                </a>
              </div>
            )}
            <InfoRow icon={<Calendar className="w-4 h-4" />} label="Нийтэлсэн огноо">
              {formatDate(job.created_at)}
            </InfoRow>
          </section>

          <section className="bg-white border border-gray-100 rounded-4xl shadow-sm p-6">
            <h2 className="text-lg font-bold text-gray-900 pb-4">Байгууллага</h2>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 bg-orange-50 border border-orange-100 rounded-2xl p-1 flex items-center justify-center">
                {logoUrl ? (
                  <img src={logoUrl} alt="" className="w-full h-full object-contain rounded-lg" />
                ) : (
                  <Building2 className="w-5 h-5 text-orange-400" strokeWidth={1.5} />
                )}
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <p className={`text-sm font-bold break-words ${company ? "text-[#1877F2]" : "text-gray-900"}`}>{companyName}</p>
                {company && <VerifiedBadge className="w-3.5 h-3.5" />}
              </div>
            </div>
            {(company?.industry || company?.company_size) && (
              <div className="mt-4 space-y-2 text-sm font-medium text-gray-600">
                {company?.industry && (
                  <p className="flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-orange-400 shrink-0" /> {company.industry}
                  </p>
                )}
                {company?.company_size && (
                  <p className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-orange-400 shrink-0" /> {company.company_size}
                  </p>
                )}
              </div>
            )}
            {companyId && (
              <button
                type="button"
                onClick={(e) => handleCompanyClick(e, company)}
                className="mt-5 w-full inline-flex items-center justify-center gap-1 px-4 py-2.5 rounded-2xl bg-orange-50 text-sm font-bold text-orange-600 hover:bg-orange-100 transition"
              >
                Байгууллагын профайл үзэх <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </section>
        </aside>
      </div>

      {/* Утсан дээр доод талд тогтмол үйлдлийн мөр */}
      <div data-mobile-bottom-bar className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 backdrop-blur border-t border-gray-100 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] px-4 py-3 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Цалин</p>
          <p className="text-sm font-bold text-emerald-600 truncate">{salaryText}</p>
        </div>
        {action ? action("mobile") : applyButton("shrink-0")}
      </div>
    </div>
  );
}

// Ажлын жагсаалтын (JobCard) байгууллагын нэрний хажууд гардаг цэнхэр баталгаажсан тэмдэг
function VerifiedBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center bg-[#1877F2] rounded-full text-white shrink-0 ${className}`}
      aria-label="Баталгаажсан байгууллага"
      title="Баталгаажсан байгууллага"
    >
      <svg className="w-[70%] h-[70%] fill-current" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
      </svg>
    </span>
  );
}
