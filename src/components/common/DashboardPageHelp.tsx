"use client"

import { createContext, useContext } from "react"
import { usePathname } from "next/navigation"
import PageHelp from "./PageHelp"
import { getDashboardHelp } from "./dashboardHelpContent"

// DashboardShell нэвтэрсэн хэрэглэгчийн эрхийг (staff / company) дамжуулна.
// Dashboard-оос гадуур (жишээ нь нийтийн /terms) утга байхгүй тул товч гарахгүй.
export const DashboardRoleContext = createContext<string | null>(null)

interface DashboardPageHelpProps {
  // Бараан дэвсгэр дээрх (хянах самбарын нүүр) гарчгийн хажууд
  onDark?: boolean
}

// Хуудасны гарчгийн баруун талд байрлах «?» товч. Агуулгыг одоогийн хуудасны замаас сонгоно.
export default function DashboardPageHelp({ onDark = false }: DashboardPageHelpProps) {
  const role = useContext(DashboardRoleContext)
  const pathname = usePathname()
  if (!role) return null

  const help = getDashboardHelp(pathname, role)
  return (
    <PageHelp
      key={pathname}
      title={help.title}
      items={help.items}
      supportHref="/dashboard/support"
      buttonClassName={
        onDark
          ? "w-9 h-9 shrink-0 rounded-full inline-flex items-center justify-center text-white/70 hover:text-white hover:bg-white/15 aria-expanded:bg-white/15 aria-expanded:text-white transition"
          : undefined
      }
    />
  )
}
