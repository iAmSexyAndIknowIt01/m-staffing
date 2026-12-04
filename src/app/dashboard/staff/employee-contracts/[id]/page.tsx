import { redirect } from "next/navigation"
import { getSession } from "@/lib/session"
import BackLink from "@/components/common/BackLink"
import StaffContractDetail from "@/components/employeeContracts/StaffContractDetail"

export const dynamic = "force-dynamic"

export default async function StaffEmployeeContractPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId || session.role !== "staff") redirect("/dashboard")
  const { id } = await params

  return (
    <div className="w-full max-w-5xl mx-auto animate-fade-in px-4 sm:px-6 lg:px-8 pb-16 space-y-4">
      <div className="pt-2">
        <BackLink href="/dashboard/staff/employee-contracts" label="Миний гэрээ" />
      </div>
      <StaffContractDetail id={id} />
    </div>
  )
}
