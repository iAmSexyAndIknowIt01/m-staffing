import { getSession } from "@/lib/session"
import { redirect } from "next/navigation"
import { supabase } from "@/lib/supabase" // Supabase-ийг шууд импортлов
import ApplicantsList from "./ApplicantsList"
import { one } from "@/lib/relation"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

export const dynamic = "force-dynamic"

export default async function ApplicantsPage() {
  const session = await getSession()
  const companyId = session?.userId
  const userRole = session?.role

  if (!companyId || userRole !== "company") {
    redirect("/dashboard")
  }

  let applicants: { id: string; user_name: string; job_title: string; email: string; phone: string; created_at: string; status: string }[] = []
  let errorMsg = ""

  try {
    // API-руу fetch хийхийн оронд Supabase-ээс шууд датагаа татна
    const { data: requests, error } = await supabase
      .from("tr_job_request")
      .select(`
        id,
        status,
        created_at,
        applicant_name,
        applicant_email,
        applicant_phone,
        mt_openjob!inner (
          id,
          title,
          user_id
        )
      `)
      .eq("mt_openjob.user_id", companyId)
      .order("created_at", { ascending: false })

    if (error) {
      throw new Error(error.message)
    }

    // Ирсэн датаг ApplicantsList-д зориулж хөрвүүлэх (Map)
    applicants = requests?.map((req) => ({
      id: req.id,
      user_name: req.applicant_name || "Нэргүй ажил горилогч",
      job_title: one(req.mt_openjob)?.title || "Тодорхойгүй ажлын байр",
      email: req.applicant_email || "",
      phone: req.applicant_phone || "",
      created_at: req.created_at,
      status: req.status || "new",
    })) || []

  } catch (err) {
    console.error("Fetch applicants error:", err)
    errorMsg = "Анкетын мэдээллийг ачааллахад алдаа гарлаа."
  }

  return (
    <div className="max-w-6xl w-full min-w-0 mx-auto animate-fade-in pb-6">
      <div className="mb-6 md:mb-8 pt-2">
        <div className="flex items-center gap-1.5">
          <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 tracking-tight min-w-0">Ирсэн анкетууд</h1>
          <DashboardPageHelp />
        </div>
        <p className="text-gray-500 mt-1 text-xs md:text-sm">
          Танай зарласан ажлын байруудад ирүүлсэн ажил хайгчдын мэдээлэл.
        </p>
      </div>

      {errorMsg ? (
        <div className="p-6 bg-red-50 text-red-500 font-bold rounded-2xl">{errorMsg}</div>
      ) : (
        <ApplicantsList initialApplicants={applicants} />
      )}
    </div>
  )
}