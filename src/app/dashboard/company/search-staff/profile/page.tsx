"use client"
import ProfileBadges from "@/components/badges/ProfileBadges"

import { AlertTriangle, Briefcase, Clock, GraduationCap, Lock, Pencil, Wrench, User, UserRound } from "lucide-react"
import { useCallback, useEffect, useState, useRef } from "react"
import ContactUnlockButton, { type ContactAccessState } from "@/components/company/ContactUnlockButton"
import { CONTACT_UNLOCK_HOURS } from "@/lib/staffContact"
import { birthDateLabel } from "@/lib/birthDate"
import { useSearchParams } from "next/navigation"
import { uploadImage } from "@/lib/uploadImage"
import BioModal from "@/components/profile/modals/BioModal"
import SkillsModal from "@/components/profile/modals/SkillsModal"
import ExperienceModal from "@/components/profile/modals/ExperienceModal"
import EducationModal from "@/components/profile/modals/EducationModal"
import { getErrorMessage } from "@/lib/errors"
import LoadingLayout from "@/components/common/LoadingLayout"
import BackLink from "@/components/common/BackLink"
import DashboardPageHelp from "@/components/common/DashboardPageHelp"

type Experience = {
  company: string
  position: string
  startDate: string
  endDate: string
  description: string
}

type Education = {
  school: string
  degree: string
  field: string
  graduationYear: string
  isCurrent?: boolean 
}

const initialAvailability = {
  monday: { enabled: false, from: "", to: "" },
  tuesday: { enabled: false, from: "", to: "" },
  wednesday: { enabled: false, from: "", to: "" },
  thursday: { enabled: false, from: "", to: "" },
  friday: { enabled: false, from: "", to: "" },
  saturday: { enabled: false, from: "", to: "" },
  sunday: { enabled: false, from: "", to: "" },
}

// Утас / имэйлийн мөр. Түгжээтэй үед нуусан утгыг бүдэг, түгжээний дүрстэй харуулна.
function ContactValue({ label, value, locked, href }: { label: string; value: string; locked: boolean; href?: string }) {
  return (
    <div>
      <p className="text-xs font-bold text-gray-400 uppercase mb-1">{label}</p>
      <div
        className={`flex items-center justify-between gap-2 w-full px-4 py-3 rounded-2xl border text-sm ${
          locked ? "bg-gray-50 border-dashed border-gray-300 text-gray-400" : "bg-gray-50 border-gray-200 text-gray-800"
        }`}
      >
        {href ? (
          <a href={href} className="min-w-0 truncate font-medium text-orange-700 hover:underline">{value}</a>
        ) : (
          <span className={`min-w-0 truncate ${locked ? "tracking-wider select-none" : ""}`}>{value || "—"}</span>
        )}
        {locked && <Lock className="w-4 h-4 shrink-0 text-gray-400" aria-label="Нууцлагдсан" />}
      </div>
    </div>
  )
}

export default function StaffProfilePage() {
  const searchParams = useSearchParams()
  const staffId = searchParams.get("id")
  // Хайлтын хуудасны шүүлтүүр, хуудас (back=...) — буцахад сэргээнэ. Зөвхөн query болгон дахин угсарна.
  const backQuery = new URLSearchParams(searchParams.get("back") ?? "").toString()
  const backHref = `/dashboard/company/search-staff${backQuery ? `?${backQuery}` : ""}`

  const fileInputRef = useRef<HTMLInputElement>(null)
  const bioRef = useRef<HTMLTextAreaElement>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [isEditMode, setIsEditMode] = useState(false)
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [activeModal, setActiveModal] = useState<string | null>(null)

  // ========================================
  // FORM STATE
  // ========================================
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [bio, setBio] = useState("")
  const [avatarUrl, setAvatarUrl] = useState("")
  const [gender, setGender] = useState("") 
  const [birthDate, setBirthDate] = useState("")
  const [agreement, setAgreement] = useState(false) 
  
  const [skills, setSkills] = useState<{
    technical: string[]
    languages: string[]
  }>({
    technical: [],
    languages: [],
  })

  const [experience, setExperience] = useState<Experience[]>([])
  const [education, setEducation] = useState<Education[]>([])
  const [availability, setAvailability] = useState(initialAvailability)

  // ========================================
  // AUTO RESIZE BIO TEXTAREA
  // ========================================
  useEffect(() => {
    if (bioRef.current) {
      bioRef.current.style.height = "auto"
      bioRef.current.style.height = `${bioRef.current.scrollHeight}px`
    }
  }, [bio, loading])

  // ========================================
  // FETCH PROFILE
  // ========================================
  // reloadKey өөрчлөгдөхөд (хадгалсны дараа) дахин татна
  const [reloadKey, setReloadKey] = useState(0)

  // Утас, имэйл харах эрх (null — компани биш, жишээ нь админ)
  const [contactAccess, setContactAccess] = useState<ContactAccessState | null>(null)
  const contactLocked = contactAccess?.status === "locked"

  const handleContactUnlocked = useCallback(
    (data: { access: ContactAccessState; phone: string; email: string }) => {
      setContactAccess(data.access)
      setPhone(data.phone)
      setEmail(data.email)
    },
    []
  )
  // 10 цаг дуусахад профайлыг дахин татаж (сервер дахин нуусан утга өгнө)
  const handleContactExpired = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    if (!staffId) return

    let cancelled = false
    ;(async () => {
      try {
        const response = await fetch(`/api/company/searchStaff/profile?id=${staffId}`)
        const result = await response.json()
        if (cancelled) return // өөр ажилтан руу шилжсэн бол хуучин хариуг хэрэглэхгүй

        if (!response.ok) throw new Error(result.error || "Мэдээлэл татахад алдаа гарлаа.")

        if (result.profile) {
          setFullName(result.profile.full_name || "")
          setEmail(result.profile.email || "")
          setPhone(result.profile.phone || "")
          setBio(result.profile.bio || "")
          setAvatarUrl(result.profile.avatar_url || "")
          setGender(result.profile.gender || "") 
          setBirthDate(result.profile.birth_date || "")
          setAgreement(!!result.profile.agreement)
          setContactAccess(result.profile.contact_access ?? null)

          setSkills({
            technical: result.profile.skills?.technical || [],
            languages: result.profile.skills?.languages || []
          })
          
          setExperience(Array.isArray(result.profile.experience) ? result.profile.experience : [])
          setEducation(Array.isArray(result.profile.education) ? result.profile.education : [])
          
          setAvailability({
            ...initialAvailability,
            ...(result.profile.availability || {})
          })
        }
      } catch (err) {
        setError(getErrorMessage(err))
      } finally {
        setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [staffId, reloadKey])

  // ========================================
  // AVATAR UPLOAD HANDLER
  // ========================================
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return
    
    const file = e.target.files[0]
    setUploadingAvatar(true)
    setError(null)

    try {
      const publicUrl = await uploadImage(file, "avatars")

      setAvatarUrl(publicUrl)
      setMessage("Зураг түр ачаалагдлаа. 'Профайл хадгалах' товчийг дарж баталгаажуулна уу.")
    } catch (err) {
      setError(getErrorMessage(err, "Зураг хуулахад алдаа гарлаа."))
    } finally {
      setUploadingAvatar(false)
    }
  }

  // ========================================
  // VALIDATION FORM
  // ========================================
  function validateForm() {
    const errors: Record<string, string> = {}

    if (!fullName.trim()) errors.fullName = "Бүтэн нэрээ оруулна уу"
    if (!email.trim()) {
      errors.email = "Имэйлээ оруулна уу"
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Имэйл хаяг буруу байна"
    }
    if (!phone.trim()) errors.phone = "Утасны дугаараа оруулна уу"
    if (!bio.trim()) errors.bio = "Bio бөглөнө үү"
    if (skills.technical.length === 0 && skills.languages.length === 0) {
      errors.skills = "Ур чадвараа оруулна уу"
    }
    if (experience.length === 0) {
      errors.experience = "Ажлын туршлагаа оруулна уу"
    }
    if (education.length === 0) errors.education = "Боловсролын мэдээллээ оруулна уу"

    const currentAvailability = availability || initialAvailability
    const enabledDays = Object.values(currentAvailability).filter((day) => day?.enabled)
    
    if (enabledDays.length === 0) errors.availability = "Дор хаяж нэг ажиллах өдөр сонгоно уу"

    enabledDays.forEach((day) => {
      if (!day.from || !day.to) errors.availability = "Ажиллах цагийг бүрэн оруулна уу"
      if (day.from && day.to && day.from >= day.to) {
        errors.availability = "Эхлэх цаг дуусах цагаас бага байх ёстой"
      }
    })

    setValidationErrors(errors)
    return Object.keys(errors).length === 0
  }

  // ========================================
  // SAVE PROFILE
  // ========================================
  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!staffId) return
    setError(null)

    if (!validateForm()) {
      setError("Улаанаар тэмдэглэгдсэн мэдээллүүдийг шалгана уу.")
      window.scrollTo({ top: 0, behavior: "smooth" })
      return
    }

    try {
      setSaving(true)
      setError(null)
      setMessage(null)

      const response = await fetch(`/api/company/search-staff/profile?id=${staffId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone,
          bio,
          avatarUrl,
          skills,
          experience,
          education, 
          availability,
          gender,
          agreement,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)

      setLoading(true)
      setReloadKey((key) => key + 1)
      setIsEditMode(false)
      setMessage("Профайл амжилттай хадгалагдлаа")
      window.scrollTo({ top: 0, behavior: "smooth" })
      setTimeout(() => setMessage(null), 4000)
    } catch (err) {
      setError(getErrorMessage(err))
      window.scrollTo({ top: 0, behavior: "smooth" })
    } finally {
      setSaving(false)
    }
  }

  if (!staffId) {
    return <div className="max-w-5xl mx-auto bg-red-50 border border-red-100 text-red-600 p-4 rounded-2xl text-sm"><AlertTriangle size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Ажилтны ID олдсонгүй.</div>
  }

  if (loading) {
    return <LoadingLayout loading />
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <BackLink href={backHref} label="Ажилтан хайх" className="mb-2" />
          <div className="flex items-center gap-1.5">
            <h1 className="text-3xl font-extrabold text-gray-900 min-w-0">Ажилтны профайл</h1>
            <DashboardPageHelp />
          </div>
          <p className="text-sm text-gray-400 mt-1">Ажил олгогчийн харах горим</p>
        </div>
        {contactAccess && (
          <ContactUnlockButton
            staffId={staffId}
            staffName={fullName}
            access={contactAccess}
            onUnlocked={handleContactUnlocked}
            onExpired={handleContactExpired}
          />
        )}
      </div>

      {message && <div className="bg-emerald-50 border border-emerald-100 text-emerald-700 p-4 rounded-2xl text-sm">{message}</div>}
      {error && <div className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-2xl text-sm"><AlertTriangle size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> {error}</div>}

      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleAvatarUpload} 
        accept="image/*" 
        className="hidden" 
      />

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* LEFT CARD */}
        <div className="lg:col-span-1 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <div className="flex flex-col items-center text-center pb-4 border-b border-gray-50">
            <div 
              onClick={() => isEditMode && !uploadingAvatar && fileInputRef.current?.click()}
              className={`w-45 h-45 bg-orange-50 rounded-2xl flex flex-col items-center justify-center relative overflow-hidden group border border-gray-100 ${isEditMode ? 'cursor-pointer hover:opacity-90' : 'cursor-default'}`}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="Avatar" className="w-full h-full object-cover rounded-2xl" />
              ) : (
                <span className="text-4xl font-extrabold text-orange-600">
                  {fullName ? fullName.charAt(0) : <User className="w-10 h-10" strokeWidth={1.5} />}
                </span>
              )}
              
              {isEditMode && (
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition duration-200 text-xs text-white font-bold backdrop-blur-xs px-2">
                  {uploadingAvatar ? "Хуулж байна..." : "Зураг солих"}
                </div>
              )}
            </div>
            <h3 className="font-bold text-gray-800 text-lg mt-3">{fullName || "Таны нэр"}</h3>
            <p className="text-xs text-gray-400">Ажил хайгч</p>
          </div>

          <div>
            <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Бүтэн нэр</label>
            <input
              type="text"
              value={fullName}
              disabled
              onChange={(e) => {
                setFullName(e.target.value)
                setValidationErrors((prev) => ({ ...prev, fullName: "" }))
              }}
              className={`w-full px-4 py-3 bg-gray-50 rounded-2xl text-sm outline-none ${validationErrors.fullName ? "border border-red-500 bg-red-50" : "border border-gray-200"}`}
            />
            {validationErrors.fullName && <p className="text-red-500 text-xs mt-1">{validationErrors.fullName}</p>}
          </div>

          {/* Утас, имэйл: эрх нээгээгүй бол серверээс нуусан (masking) утга ирнэ */}
          <ContactValue label="Утас" value={phone} locked={contactLocked} href={phone && !contactLocked ? `tel:${phone}` : undefined} />
          <ContactValue label="Имэйл" value={email} locked={contactLocked} href={email && !contactLocked ? `mailto:${email}` : undefined} />
          {contactLocked && (
            <p className="-mt-3 flex items-start gap-1.5 text-xs leading-relaxed text-gray-500">
              <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              «Ажиллах хүсэлт илгээх» товчийг дарж утас, имэйлийг {CONTACT_UNLOCK_HOURS} цагийн турш харна.
            </p>
          )}
          <div>
            <label className="text-xs font-bold text-gray-400 uppercase block mb-1">Хүйс</label>
            <select
              value={gender}
              disabled
              onChange={(e) => setGender(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 rounded-2xl text-sm border border-gray-200 outline-none disabled:opacity-75"
            >
              <option value="">Сонгох...</option>
              <option value="male">Эрэгтэй</option>
              <option value="female">Эмэгтэй</option>
            </select>
          </div>

          <div>
            <p className="text-xs font-bold text-gray-400 uppercase mb-1">Төрсөн огноо</p>
            <div className="w-full px-4 py-3 bg-gray-50 rounded-2xl text-sm border border-gray-200 text-gray-800">
              {birthDateLabel(birthDate) || <span className="text-gray-400">Оруулаагүй</span>}
            </div>
          </div>

          <div 
            className={`p-4 rounded-2xl border transition ${
              isEditMode 
                ? agreement ? "border-orange-200 bg-orange-50/50" : "border-gray-200 bg-gray-50/50"
                : agreement ? "border-pink-200 bg-pink-50/50" : "border-gray-200 bg-gray-50/50"
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                id="profile-agreement"
                type="checkbox"
                checked={agreement}
                disabled
                onChange={(e) => setAgreement(e.target.checked)}
                className={`w-5 h-5 mt-0.5 rounded-md border-gray-400 focus:ring-2 cursor-pointer transition-all ${
                  isEditMode 
                    ? "accent-orange-600 text-orange-600 focus:ring-orange-500 bg-white checked:bg-orange-600" 
                    : agreement 
                      ? "accent-pink-600 text-pink-600 focus:ring-pink-500 bg-pink-100 checked:bg-pink-600 opacity-100" 
                      : "accent-gray-400 text-gray-400 bg-gray-100 opacity-70"
                }`}
              />
              <label 
                htmlFor="profile-agreement" 
                className={`text-xs font-bold cursor-pointer select-none leading-relaxed ${
                  !isEditMode && agreement ? "text-pink-700" : "text-gray-700"
                }`}
              >
                Цагийн ажилтан хайж байгаа ажил олгогчдод миний Профайлыг ил тод харуулахыг зөвшөөрч байна.
              </label>
            </div>
          </div>
        </div>

        {/* RIGHT CARD */}
        <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-6">
          <ProfileBadges type="staff" id={staffId} bare />
          {/* BIO */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold"><UserRound size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Bio</label>
              {isEditMode && (
                <button type="button" onClick={() => setActiveModal("bio")} className="w-9 h-9 rounded-xl hover:bg-gray-100 flex items-center justify-center"><Pencil size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /></button>
              )}
            </div>
            <textarea
              ref={bioRef}
              value={bio}
              disabled
              className={`mt-2 w-full px-4 py-3 bg-gray-50 rounded-2xl text-sm resize-none overflow-hidden ${validationErrors.bio ? "border border-red-500 bg-red-50" : "border border-gray-200"}`}
            />
            {validationErrors.bio && <p className="text-red-500 text-xs mt-1">{validationErrors.bio}</p>}
          </div>

          {/* SKILLS */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold"><Wrench size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Ур чадвар</label>
              {isEditMode && (
                <button type="button" onClick={() => setActiveModal("skills")} className="w-9 h-9 rounded-xl hover:bg-gray-100 flex items-center justify-center"><Pencil size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /></button>
              )}
            </div>
            <div className="border border-gray-200 rounded-2xl p-5 bg-gray-50 mt-2">
              <div className="mb-5">
                <h4 className="font-semibold mb-3">Ур чадвар</h4>
                <div className="flex flex-wrap gap-2">
                  {skills.technical && skills.technical.length > 0 ? (
                    skills.technical.map((skill) => (
                      <span key={skill} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white">{skill}</span>
                    ))
                  ) : (
                    <span className="text-xs text-gray-400">Оруулаагүй байна</span>
                  )}
                </div>
              </div>
              <div>
                <h4 className="font-semibold mb-3">Хэлний мэдлэг</h4>
                <div className="flex flex-wrap gap-2">
                  {skills.languages && skills.languages.length > 0 ? (
                    skills.languages.map((skill) => (
                      <span key={skill} className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white text-gray-800 font-medium">{skill}</span>
                    ))
                  ) : (
                    <span className="text-xs text-gray-400">Оруулаагүй байна</span>
                  )}
                </div>
              </div>
            </div>
            {validationErrors.skills && <p className="text-red-500 text-xs mt-1">{validationErrors.skills}</p>}
          </div>

          {/* EXPERIENCE */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold"><Briefcase size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Ажлын туршлага</label>
              {isEditMode && (
                <button type="button" onClick={() => setActiveModal("experience")} className="w-9 h-9 rounded-xl hover:bg-gray-100 flex items-center justify-center"><Pencil size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /></button>
              )}
            </div>

            {experience.length > 0 ? (
              <div className="space-y-3 mt-2">
                {experience.map((item, idx) => (
                  <div key={idx} className="border rounded-2xl p-5 bg-gray-50/50 relative border-gray-200">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="text-base font-bold text-gray-900">{item.position}</h4>
                        <p className="text-sm font-semibold text-orange-600 mt-0.5">{item.company}</p>
                      </div>
                      <span className="text-xs text-gray-400 font-medium bg-gray-100 px-2.5 py-1 rounded-lg shrink-0">
                        {item.startDate} — {item.endDate || "Одоог хүртэл"}
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-sm text-gray-600 mt-3 bg-white p-3 rounded-xl border border-gray-100 whitespace-pre-wrap">
                        {item.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className={`mt-2 border border-dashed rounded-2xl p-6 text-center text-gray-400 text-sm bg-gray-50 ${validationErrors.experience ? "border-red-500 bg-red-50" : "border-gray-200"}`}>
                Ажлын туршлага оруулаагүй байна. {isEditMode && "Туршлага удирдах товч дээр дарж оруулна уу."}
              </div>
            )}
            {validationErrors.experience && <p className="text-red-500 text-xs mt-1">{validationErrors.experience}</p>}
          </div>

          {/* EDUCATION */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold"><GraduationCap size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Боловсрол</label>
              {isEditMode && (
                <button type="button" onClick={() => setActiveModal("education")} className="w-9 h-9 rounded-xl hover:bg-gray-100 flex items-center justify-center"><Pencil size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /></button>
              )}
            </div>

            {education.length > 0 ? (
              <div className="space-y-3 mt-2">
                {education.map((item, idx) => (
                  <div key={idx} className="border rounded-2xl p-5 bg-gray-50/50 relative border-gray-200">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="text-base font-bold text-gray-900">{item.school}</h4>
                        <p className="text-sm font-semibold text-orange-600 mt-0.5">
                          {item.degree} {item.field ? `— ${item.field}` : ""}
                        </p>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg shrink-0 ${item.isCurrent ? 'text-orange-600 bg-orange-50' : 'text-gray-400 bg-gray-100'}`}>
                        {item.isCurrent ? "Одоо суралцаж буй" : `${item.graduationYear} онд төгссөн`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className={`mt-2 border border-dashed rounded-2xl p-6 text-center text-gray-400 text-sm bg-gray-50 ${validationErrors.education ? "border-red-500 bg-red-50" : "border-gray-200"}`}>
                Боловсролын мэдээлэл оруулаагүй байна. {isEditMode && "Боловсрол удирдах товч дээр дарж оруулна уу."}
              </div>
            )}
            {validationErrors.education && <p className="text-red-500 text-xs mt-1">{validationErrors.education}</p>}
          </div>

          {/* AVAILABILITY */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <label className="text-sm font-bold"><Clock size="1em" className="inline-block shrink-0 align-[-0.125em]" aria-hidden="true" /> Ажиллах боломжтой цаг</label>
                <p className="text-xs text-gray-400 mt-1">Аль өдөр хэдээс хэдэн цагийн хооронд ажиллах боломжтой вэ?</p>
              </div>
            </div>

            <div className="space-y-3">
              {[
                ["monday", "Даваа"],
                ["tuesday", "Мягмар"],
                ["wednesday", "Лхагва"],
                ["thursday", "Пүрэв"],
                ["friday", "Баасан"],
                ["saturday", "Бямба"],
                ["sunday", "Ням"],
              ].map(([key, label]) => {
                const currentAvailability = availability || initialAvailability
                const day = currentAvailability[key as keyof typeof initialAvailability] || { enabled: false, from: "", to: "" }
                
                return (
                  <div key={key} className={`border rounded-2xl p-4 transition ${day.enabled ? "border-orange-200 bg-orange-50/50" : "border-gray-100 bg-gray-50"}`}>
                    <div className="flex flex-col md:flex-row md:items-center gap-4">
                      <div className="flex items-center justify-between md:w-48">
                        <span className="font-semibold text-gray-800">{label}</span>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            disabled
                            checked={day.enabled}
                            onChange={(e) => {
                              setAvailability({
                                ...initialAvailability,
                                ...availability,
                                [key]: { ...day, enabled: e.target.checked },
                              })
                              setValidationErrors((prev) => ({ ...prev, availability: "" }))
                            }}
                          />
                          <div className="w-11 h-6 bg-gray-300 rounded-full peer peer-checked:bg-orange-600 transition" />
                        </label>
                      </div>

                      {day.enabled ? (
                        <div className="flex items-center gap-3 flex-wrap">
                          <input
                            type="time"
                            disabled
                            value={day.from}
                            onChange={(e) => {
                              setAvailability({
                                ...initialAvailability,
                                ...availability,
                                [key]: { ...day, from: e.target.value },
                              })
                              setValidationErrors((prev) => ({ ...prev, availability: "" }))
                            }}
                            className="px-4 py-2 bg-white border border-gray-200 rounded-xl"
                          />
                          <span className="text-gray-400">→</span>
                          <input
                            type="time"
                            disabled
                            value={day.to}
                            onChange={(e) => {
                              setAvailability({
                                ...initialAvailability,
                                ...availability,
                                [key]: { ...day, to: e.target.value },
                              })
                              setValidationErrors((prev) => ({ ...prev, availability: "" }))
                            }}
                            className="px-4 py-2 bg-white border border-gray-200 rounded-xl"
                          />
                        </div>
                      ) : (
                        <span className="text-xs font-medium px-3 py-1 rounded-full bg-gray-200 text-gray-500">Амарна</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
          {validationErrors.availability && <div className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-sm">{validationErrors.availability}</div>}

          {/* SAVE BUTTON */}
          {isEditMode && (
            <div className="flex justify-end pt-4 border-t border-gray-100">
              <button type="submit" disabled={saving || uploadingAvatar} className="px-8 py-3 bg-orange-600 hover:bg-orange-700 disabled:bg-orange-400 text-white rounded-2xl text-sm font-bold transition">
                {saving ? "Хадгалж байна..." : "Профайл хадгалах"}
              </button>
            </div>
          )}
        </div>
      </form>

      {/* MODALS */}
      <BioModal
        open={activeModal === "bio"}
        value={bio}
        onSave={(value) => {
          setBio(value)
          setActiveModal(null)
        }}
        onClose={() => setActiveModal(null)}
      />

      <SkillsModal
        open={activeModal === "skills"}
        value={skills}
        onSave={(data) => {
          setSkills(data)
          setActiveModal(null)
        }}
        onClose={() => setActiveModal(null)}
      />

      <ExperienceModal
        open={activeModal === "experience"}
        value={experience}
        onSave={(updatedList) => {
          setExperience(updatedList)
          setValidationErrors((prev) => ({ ...prev, experience: "" }))
          setActiveModal(null)
        }}
        onClose={() => setActiveModal(null)}
      />

      <EducationModal
        open={activeModal === "education"}
        value={education} 
        onSave={(updatedList) => {
          setEducation(updatedList) 
          setValidationErrors((prev) => ({ ...prev, education: "" }))
          setActiveModal(null)
        }}
        onClose={() => setActiveModal(null)}
      />
    </div>
  )
}