"use client"

import { useRef, useState, type DragEvent } from "react"
import { AlertCircle, ArrowLeft, ArrowRight, FileText, ImagePlus, RotateCw, X } from "lucide-react"
import {
  CONTRACT_FILE_TYPES,
  MAX_CONTRACT_FILES,
  MAX_CONTRACT_FILE_SIZE,
  formatFileSize,
  type ContractFile,
} from "@/lib/employeeContracts"

// Формд харагдах файл: хуулагдсан (path-тай) эсвэл хуулж буй/алдаатай
export interface FileItem {
  key: string
  name: string
  type: string
  size: number
  // Харах холбоос: хадгалсан файлд signed URL, шинэ зурагт blob: URL
  previewUrl: string | null
  path: string | null
  status: "preparing" | "uploading" | "done" | "error"
  progress?: number
  error?: string
  file?: File
}

export function toFileItems(files: (ContractFile & { url?: string | null })[]): FileItem[] {
  return files.map((f) => ({ ...f, key: f.path, previewUrl: f.url ?? null, status: "done" as const }))
}

export function toContractFiles(items: FileItem[]): ContractFile[] {
  return items
    .filter((i) => i.status === "done" && i.path)
    .map((i) => ({ path: i.path as string, name: i.name, type: i.type, size: i.size }))
}

const ACCEPT = Object.keys(CONTRACT_FILE_TYPES).join(",")

// Утасны камерын зураг 4–8MB байдаг: урт талыг нь 2400px болгож JPEG-ээр шахна
// (гэрээний бичвэр уншигдахуйц хэвээр, хуулах хугацаа, хадгалах зай хэд дахин багасна)
const MAX_DIMENSION = 2400
const COMPRESS_OVER = 1.5 * 1024 * 1024

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= COMPRESS_OVER) return file
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext("2d")
    if (!ctx) return file
    ctx.fillStyle = "#fff" // PNG-ийн тунгалаг хэсэг хар болохоос сэргийлнэ
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" })
  } catch {
    return file
  }
}

// Нэг файлыг: signed URL авч, Supabase Storage руу шууд хуулна (явцын хувийг мэдээлнэ)
async function uploadFile(file: File, onProgress: (percent: number) => void): Promise<string> {
  const res = await fetch("/api/company/employee-contracts/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: file.type, size: file.size }),
  })
  const result = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(result.error || "Файл хуулахад алдаа гарлаа.")

  const body = new FormData()
  body.append("cacheControl", "3600")
  body.append("", file)

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", result.signedUrl)
    xhr.setRequestHeader("x-upsert", "false")
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Файл хуулахад алдаа гарлаа.")))
    xhr.onerror = () => reject(new Error("Сүлжээний алдаа. Дахин оролдоно уу."))
    xhr.send(body)
  })
  return result.path as string
}

interface Props {
  items: FileItem[]
  onChange: (update: (prev: FileItem[]) => FileItem[]) => void
  disabled?: boolean
}

export default function ContractFilesInput({ items, onChange, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const patch = (key: string, next: Partial<FileItem>) =>
    onChange((prev) => prev.map((i) => (i.key === key ? { ...i, ...next } : i)))

  const start = async (item: FileItem) => {
    if (!item.file) return
    patch(item.key, { status: "preparing", error: undefined, progress: 0 })
    const file = await compressImage(item.file)
    patch(item.key, { status: "uploading", size: file.size, type: file.type, name: file.name, file })
    try {
      const path = await uploadFile(file, (progress) => patch(item.key, { progress }))
      patch(item.key, { status: "done", path, progress: 100 })
    } catch (err) {
      patch(item.key, { status: "error", error: err instanceof Error ? err.message : "Файл хуулахад алдаа гарлаа." })
    }
  }

  const addFiles = (list: FileList | File[]) => {
    setNotice(null)
    const room = MAX_CONTRACT_FILES - items.length
    const picked = Array.from(list)
    if (picked.length > room) setNotice(`Нэг гэрээнд хамгийн ихдээ ${MAX_CONTRACT_FILES} хуудас хуулна.`)

    const accepted: FileItem[] = []
    for (const file of picked.slice(0, Math.max(0, room))) {
      if (!CONTRACT_FILE_TYPES[file.type]) {
        setNotice("Зөвхөн JPG, PNG, WEBP зураг эсвэл PDF хуулах боломжтой.")
        continue
      }
      // Зургийг шахдаг тул хязгаарыг зөвхөн PDF-д шууд хэрэглэнэ
      if (file.type === "application/pdf" && file.size > MAX_CONTRACT_FILE_SIZE) {
        setNotice(`"${file.name}" 10MB-аас том байна.`)
        continue
      }
      accepted.push({
        key: crypto.randomUUID(),
        name: file.name,
        type: file.type,
        size: file.size,
        previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
        path: null,
        status: "preparing",
        progress: 0,
        file,
      })
    }
    if (accepted.length === 0) return
    onChange((prev) => [...prev, ...accepted])
    accepted.forEach(start)
  }

  const remove = (item: FileItem) => {
    if (item.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(item.previewUrl)
    onChange((prev) => prev.filter((i) => i.key !== item.key))
  }

  const move = (index: number, delta: number) =>
    onChange((prev) => {
      const next = [...prev]
      const target = index + delta
      if (target < 0 || target >= next.length) return prev
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!disabled && e.dataTransfer.files.length) addFiles(e.dataTransfer.files)
  }

  const dropProps = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      setDragging(true)
    },
    onDragLeave: () => setDragging(false),
    onDrop,
  }

  const iconBtn =
    "grid h-7 w-7 place-items-center rounded-full bg-white/95 dark:bg-slate-800/95 text-slate-600 dark:text-slate-200 shadow-sm transition hover:text-slate-900 disabled:opacity-40"

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files)
          e.target.value = ""
        }}
      />

      {items.length === 0 ? (
        // Хоосон үед: том, чирж оруулах талбар
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          {...dropProps}
          className={`flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition disabled:opacity-50 ${
            dragging ? "border-orange-400 bg-orange-50" : "border-slate-200 bg-slate-50/50 dark:bg-white/5 hover:border-orange-300 hover:bg-orange-50/40 dark:hover:bg-orange-500/10"
          }`}
        >
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-orange-100 text-orange-600">
            <ImagePlus className="h-7 w-7" strokeWidth={1.75} />
          </span>
          <span>
            <span className="block text-base font-semibold text-slate-800">
              <span className="sm:hidden">Гэрээний зураг хуулах</span>
              <span className="hidden sm:inline">Гэрээний зургаа энд чирж оруулах эсвэл сонгох</span>
            </span>
            <span className="mt-1 block text-sm text-slate-500">Хуудас бүрийг утсаараа зураг авч хуулж болно. Олон хуудсыг зэрэг сонгох боломжтой.</span>
          </span>
          <span className="text-xs text-slate-400">JPG, PNG, WEBP, PDF · {MAX_CONTRACT_FILES} хуудас хүртэл</span>
        </button>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3" {...dropProps}>
          {items.map((item, index) => (
            <div key={item.key} className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {item.previewUrl && item.type.startsWith("image/") ? (
                <img src={item.previewUrl} alt={item.name} className="h-full w-full object-cover object-top" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center">
                  <FileText className="h-10 w-10 text-rose-500" strokeWidth={1.5} />
                  <span className="line-clamp-2 break-all text-xs font-medium text-slate-600">{item.name}</span>
                </div>
              )}

              <span className="absolute left-2 top-2 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                {index + 1}-р хуудас
              </span>

              <button type="button" onClick={() => remove(item)} disabled={disabled} aria-label={`${index + 1}-р хуудсыг хасах`} className={`${iconBtn} absolute right-2 top-2 hover:!text-rose-600`}>
                <X className="h-4 w-4" />
              </button>

              {/* Дараалал солих — гэрээний хуудасны дараалал чухал */}
              {items.length > 1 && item.status === "done" && (
                <div className="absolute bottom-2 right-2 flex gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition">
                  <button type="button" onClick={() => move(index, -1)} disabled={disabled || index === 0} aria-label="Өмнө нь шилжүүлэх" className={iconBtn}>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => move(index, 1)} disabled={disabled || index === items.length - 1} aria-label="Дараа нь шилжүүлэх" className={iconBtn}>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {(item.status === "preparing" || item.status === "uploading") && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/80 dark:bg-slate-900/80 px-4 text-xs font-medium text-slate-600">
                  <span>{item.status === "preparing" ? "Бэлтгэж байна" : `Хуулж байна ${item.progress ?? 0}%`}</span>
                  <span className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <span className="block h-full rounded-full bg-orange-500 transition-all" style={{ width: `${item.status === "preparing" ? 5 : item.progress ?? 0}%` }} />
                  </span>
                </div>
              )}
              {item.status === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/90 dark:bg-slate-900/90 p-3 text-center text-xs text-rose-600">
                  <AlertCircle className="h-6 w-6" />
                  <span>{item.error}</span>
                  {item.file && (
                    <button
                      type="button"
                      onClick={() => start(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold hover:bg-rose-50"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> Дахин
                    </button>
                  )}
                </div>
              )}
              {item.status === "done" && (
                <span className="pointer-events-none absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-900/60 to-transparent px-2 pb-1.5 pt-4 text-[11px] text-white">
                  {formatFileSize(item.size)}
                </span>
              )}
            </div>
          ))}

          {items.length < MAX_CONTRACT_FILES && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className={`flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-3 text-center transition disabled:opacity-50 ${
                dragging ? "border-orange-400 bg-orange-50" : "border-slate-200 bg-white hover:border-orange-300 hover:bg-orange-50/40 dark:hover:bg-orange-500/10"
              }`}
            >
              <ImagePlus className="h-8 w-8 text-orange-500" strokeWidth={1.5} />
              <span className="text-sm font-semibold text-slate-700">Хуудас нэмэх</span>
              <span className="text-[11px] text-slate-400">{items.length} / {MAX_CONTRACT_FILES}</span>
            </button>
          )}
        </div>
      )}

      {notice && <p className="text-xs text-rose-600">{notice}</p>}
    </div>
  )
}
