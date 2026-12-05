import { Briefcase } from "lucide-react"
import { getSession } from "@/lib/session"
import { type JobApplicant, getJobApplicants } from "@/lib/companyJobs"
import { redirect } from "next/navigation"
import Link from "next/link"
import JobApplicantsList from "./JobApplicantsList"
import BackLink from "@/components/common/BackLink"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

export const dynamic = "force-dynamic"

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function JobApplicantsPage({ params }: PageProps) {
  const { id: jobId } = await params
  const session = await getSession()
  const companyId = session?.userId
  const userRole = session?.role

  if (!companyId || userRole !== "company") {
    redirect("/dashboard")
  }

  let applicants: JobApplicant[] = []
  let jobTitle = "Ажлын байр"
  let errorMsg = ""

  try {
    // Өөрийн API-г HTTP-ээр дуудахгүй, DB-ээс шууд уншина
    const result = await getJobApplicants(jobId, companyId)
    applicants = result.data
    jobTitle = result.jobTitle
  } catch (err) {
    console.error("Job applicants fetch error:", err)
    errorMsg = "Анкетын мэдээллийг ачааллахад алдаа гарлаа."
  }

  return (
    <div className="max-w-5xl mx-auto animate-fade-in px-4 sm:px-0 pb-6 space-y-6">
      {/* ТОЛГОЙ ХЭСЭГ */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-gray-100 pb-6 pt-2">
        <div>
          <div className="flex items-center gap-2 text-xs md:text-sm text-orange-600 font-bold mb-1">
            <Link href="/dashboard/company/post-job" className="hover:underline"><Briefcase size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Ажлын байрны жагсаалт</Link>
            <span>/</span>
            <span className="text-gray-400">Ирсэн хүсэлтүүд</span>
          </div>
          <div className="flex items-center gap-1.5">
            <h1 className="text-xl md:text-2xl font-extrabold text-gray-900 tracking-tight min-w-0">
              {jobTitle}-д ирсэн анкетууд
            </h1>
            <DashboardPageHelp />
          </div>
        </div>
        
        <BackLink href="/dashboard/company/post-job" label="Зарын жагсаалт" className="shrink-0" />
      </div>

      {errorMsg ? (
        <div className="p-6 bg-red-50 text-red-500 font-bold rounded-2xl">{errorMsg}</div>
      ) : (
        <JobApplicantsList initialApplicants={applicants} />
      )}
    </div>
  )
}