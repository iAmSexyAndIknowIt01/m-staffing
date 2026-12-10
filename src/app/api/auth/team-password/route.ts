import { NextResponse } from "next/server"
import { createAuthClient, supabase } from "@/lib/supabase"
import { getSession } from "@/lib/session"
import { validateNewPassword } from "@/lib/password"

// Багийн гишүүн түр (нэг удаагийн) нууц үгээр анх нэвтэрсний дараа өөрийн нууц үгийг тохируулна.
// Зөвхөн must_change_password = true үед ажиллана; энгийн нууц үг солих урсгалыг орлохгүй.
export async function POST(req: Request) {
  try {
    const session = await getSession()
    if (!session?.memberId || !session.mustChangePassword) {
      return NextResponse.json({ message: "Нууц үг тохируулах шаардлагагүй байна." }, { status: 403 })
    }

    const body = await req.json().catch(() => null)
    const password = typeof body?.password === "string" ? body.password : ""
    const passwordError = validateNewPassword(password)
    if (passwordError) return NextResponse.json({ message: passwordError }, { status: 400 })

    // Түр нууц үгийг хэвээр нь үлдээхээс сэргийлнэ (эзэн түр нууц үгийг мэддэг)
    const probe = createAuthClient()
    const { data: same } = await probe.auth.signInWithPassword({ email: session.email, password })
    if (same?.user) {
      await probe.auth.signOut()
      return NextResponse.json({ message: "Түр нууц үгээс өөр, шинэ нууц үг оруулна уу." }, { status: 400 })
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(session.memberId, { password })
    if (updateError) {
      console.error("TEAM_PASSWORD_UPDATE_ERROR:", updateError)
      const message =
        updateError.code === "weak_password"
          ? "Нууц үг хэт сул байна. Илүү урт, нийлмэл нууц үг оруулна уу."
          : "Нууц үгийг хадгалж чадсангүй. Дахин оролдоно уу."
      return NextResponse.json({ message }, { status: 400 })
    }

    const { error } = await supabase
      .from("mt_company_member")
      .update({ must_change_password: false, invite_expires_at: null, updated_at: new Date().toISOString() })
      .eq("user_id", session.memberId)
      .eq("company_id", session.userId)
    if (error) throw error

    return NextResponse.json({ success: true, redirect: "/dashboard" })
  } catch (err) {
    console.error("TEAM_PASSWORD_ERROR:", err)
    return NextResponse.json({ message: "Системийн алдаа гарлаа." }, { status: 500 })
  }
}
