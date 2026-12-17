// OpenStreetMap Nominatim-аар хаяг хайх, координатаас хаяг тодорхойлох.
// Үйлчилгээний дүрмээр секундэд 1-ээс олон хүсэлт илгээхгүй — тиймээс зөвхөн хэрэглэгчийн
// үйлдлээр (хайх товч, газрын зураг дээр дарах) дуудна, бичих бүрт автоматаар хайхгүй.

const NOMINATIM = "https://nominatim.openstreetmap.org"

export interface GeocodeResult {
  label: string
  lat: number
  lng: number
}

// "Сүхбаатар дүүрэг, Улаанбаатар, 14200, Монгол улс ᠮᠣᠩᠭᠣᠯ ᠤᠯᠤᠰ" -> "Сүхбаатар дүүрэг, Улаанбаатар"
// Монгол бичгийн (U+1800–U+18AF) давхар нэрийг хасаж, шуудангийн код, улсын нэрийг орхино
export function shortenAddress(displayName: string): string {
  return displayName
    .split(",")
    .map((part) => part.replace(/[᠀-᢯ ]+/g, " ").replace(/\s+/g, " ").trim())
    .filter((part) => part && !/^\d{4,6}$/.test(part) && !/^(Монгол улс|Mongolia)$/i.test(part))
    .join(", ")
    // DB-ийн хаягийн дээд урт (300) — хэт урт нэр хадгалахад алдаа өгөхөөс сэргийлнэ
    .slice(0, 300)
}

export async function searchAddress(query: string, signal?: AbortSignal): Promise<GeocodeResult[]> {
  const params = new URLSearchParams({
    format: "jsonv2",
    q: query,
    countrycodes: "mn",
    "accept-language": "mn",
    limit: "5",
  })
  const res = await fetch(`${NOMINATIM}/search?${params}`, { signal })
  if (!res.ok) throw new Error("Хаяг хайхад алдаа гарлаа.")
  const data = (await res.json()) as { display_name: string; lat: string; lon: string }[]
  return data
    .map((item) => ({ label: shortenAddress(item.display_name), lat: Number(item.lat), lng: Number(item.lon) }))
    .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng))
}

export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<string | null> {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(lat),
    lon: String(lng),
    zoom: "18",
    "accept-language": "mn",
  })
  const res = await fetch(`${NOMINATIM}/reverse?${params}`, { signal })
  if (!res.ok) return null
  const data = (await res.json()) as { display_name?: string }
  return data.display_name ? shortenAddress(data.display_name) : null
}
