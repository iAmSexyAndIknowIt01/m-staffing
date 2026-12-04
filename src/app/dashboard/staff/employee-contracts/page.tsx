import { redirect } from "next/navigation"
import { getSession } from "@/lib/session"
import StaffContractList from "@/components/employeeContracts/StaffContracts"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

export const dynamic = "force-dynamic"

export default async function StaffEmployeeContractsPage() {
  const session = await getSession()
  if (!session?.userId || session.role !== "staff") redirect("/dashboard")

  return (
    <div className="w-full max-w-5xl mx-auto animate-fade-in px-4 sm:px-6 lg:px-8 pb-16">
      <div className="mb-6 md:mb-8 pt-2">
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight min-w-0">Миний гэрээ</h1>
          <DashboardPageHelp />
        </div>
        <p className="text-gray-500 mt-1 text-xs md:text-sm">
          Ажил олгогч тань таны имэйлээр бүртгэсэн хөдөлмөрийн гэрээнүүд. Хуудсуудтай нь танилцаад баталгаажуулна уу.
        </p>
      </div>
      <StaffContractList />
    </div>
  )
}
