import { CONTRACT_STATUS, contractProgress, initials, type ContractStatus } from "@/lib/employeeContracts"

// Гэрээний жагсаалт, дэлгэрэнгүйд дахин ашиглагдах жижиг хэсгүүд

export function StatusBadge({ status }: { status: ContractStatus }) {
  const s = CONTRACT_STATUS[status]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${s.className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${BAR_COLOR[status]}`} />
      {s.label}
    </span>
  )
}

const BAR_COLOR: Record<ContractStatus, string> = {
  upcoming: "bg-sky-500",
  active: "bg-emerald-500",
  expiring: "bg-amber-500",
  expired: "bg-slate-400",
}

// Гэрээний хугацааны явцын зурвас (хугацаагүй гэрээнд судалтай бүтэн зурвас)
export function ProgressBar({ contract, status, className = "" }: {
  contract: { start_date: string; end_date: string | null }
  status: ContractStatus
  className?: string
}) {
  const { percent } = contractProgress(contract)
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-slate-100 ${className}`}>
      {percent === null ? (
        <div className={`h-full w-full opacity-40 ${BAR_COLOR[status]} bg-[repeating-linear-gradient(45deg,transparent,transparent_4px,rgba(255,255,255,.6)_4px,rgba(255,255,255,.6)_8px)]`} />
      ) : (
        <div className={`h-full rounded-full transition-all ${BAR_COLOR[status]}`} style={{ width: `${Math.max(percent, 3)}%` }} />
      )}
    </div>
  )
}

// Гэрээний нүүр хуудас эсвэл ажилтны нэрийн эхний үсэг
export function ContractThumb({ url, name, size = "md" }: { url?: string | null; name: string; size?: "md" | "lg" }) {
  const box = size === "lg" ? "h-20 w-16 sm:h-24 sm:w-[72px] rounded-xl" : "h-14 w-11 rounded-lg"
  if (url) {
    return (
      <span className={`${box} shrink-0 overflow-hidden border border-slate-200 bg-slate-50 shadow-sm`}>
        <img src={url} alt="" className="h-full w-full object-cover object-top" loading="lazy" />
      </span>
    )
  }
  return (
    <span className={`${box} shrink-0 grid place-items-center bg-gradient-to-br from-orange-100 to-orange-50 dark:from-orange-500/25 dark:to-orange-500/5 border border-orange-100 font-bold text-orange-600 ${size === "lg" ? "text-xl" : "text-sm"}`}>
      {initials(name)}
    </span>
  )
}
