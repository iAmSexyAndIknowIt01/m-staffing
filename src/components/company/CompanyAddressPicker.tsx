"use client"

import "leaflet/dist/leaflet.css"
import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import type { Map as LeafletMap, Marker } from "leaflet"
import { Crosshair, Loader2, MapPin, Search, X } from "lucide-react"
import { addOsmTiles, hasCoords, loadLeaflet, pinIcon, UB_CENTER, type LeafletModule } from "@/lib/osmMap"
import { reverseGeocode, searchAddress, type GeocodeResult } from "@/lib/geocode"

export interface AddressValue {
  address: string
  address_lat: number | null
  address_lng: number | null
}

interface Props {
  value: AddressValue
  onChange: (next: Partial<AddressValue>) => void
  inputClass: string
  // Нэг хуудсанд өөр зориулалтаар (ажлын зарын хаяг г.м.) ашиглахад
  inputId?: string
  label?: string
  placeholder?: string
  // Гараар бичсэн биш, автоматаар бөглөсөн хаяг (жишээ нь байгууллагын хаяг) —
  // цэгийг өөр газар зөөхөд энэ текстийг шинэ байршлын хаягаар солино
  replaceableAddress?: string | null
}

const POINT_ZOOM = 17

// Компанийн хаягийг текстээр бичих эсвэл газрын зураг дээр цэг тавьж сонгох
export default function CompanyAddressPicker({
  value,
  onChange,
  inputClass,
  inputId = "company-address",
  label = "Хаяг",
  placeholder = "Жишээ: Сүхбаатар дүүрэг, 1-р хороо, Central Tower",
  replaceableAddress = null,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LeafletMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const leafletRef = useRef<LeafletModule | null>(null)
  // Async хариу ирэхэд хамгийн сүүлийн утга, callback-ийг ашиглана
  const onChangeRef = useRef(onChange)
  const addressRef = useRef(value.address)
  // Хэрэглэгч өөрөө бичсэн хаягийг цэг чирэхэд дарж бичихгүйн тулд автоматаар бөглөсөн утгыг санана
  const autoAddressRef = useRef<string | null>(null)
  const replaceableRef = useRef<string | null>(replaceableAddress)
  const reverseAbortRef = useRef<AbortController | null>(null)

  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<GeocodeResult[] | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    onChangeRef.current = onChange
    addressRef.current = value.address
    replaceableRef.current = replaceableAddress?.trim() || null
  })

  // Автоматаар бөглөсөн (гараар бичээгүй) хаяг эсэх
  const isAutoAddress = (text: string) => text === autoAddressRef.current || (!!text && text === replaceableRef.current)

  const placeMarker = (lat: number, lng: number, zoom?: number) => {
    const L = leafletRef.current
    const map = mapRef.current
    if (!L || !map) return
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng])
    } else {
      const marker = L.marker([lat, lng], { icon: pinIcon(L), draggable: true, keyboard: false }).addTo(map)
      marker.on("dragend", () => {
        const p = marker.getLatLng()
        selectPoint(p.lat, p.lng)
      })
      markerRef.current = marker
    }
    if (zoom) map.setView([lat, lng], Math.max(map.getZoom(), zoom))
  }

  // Газрын зураг дээр сонгосон цэг: координатыг хадгалж, хаяг хоосон/автомат бол хаягийг тодорхойлно
  const selectPoint = (lat: number, lng: number, zoom?: number) => {
    const rlat = Number(lat.toFixed(6))
    const rlng = Number(lng.toFixed(6))
    placeMarker(rlat, rlng, zoom)
    onChangeRef.current({ address_lat: rlat, address_lng: rlng })
    setResults(null)
    setNotice(null)

    const current = addressRef.current.trim()
    if (current && !isAutoAddress(current)) return

    reverseAbortRef.current?.abort()
    const controller = new AbortController()
    reverseAbortRef.current = controller
    setResolving(true)
    reverseGeocode(rlat, rlng, controller.signal)
      .then((label) => {
        if (!label || controller.signal.aborted) return
        // Хүлээх хооронд хэрэглэгч хаягаа гараар бичсэн бол дарж бичихгүй
        const now = addressRef.current.trim()
        if (now && !isAutoAddress(now) && now !== current) return
        autoAddressRef.current = label
        onChangeRef.current({ address: label })
      })
      .catch(() => {})
      .finally(() => {
        if (reverseAbortRef.current === controller) setResolving(false)
      })
  }

  // Газрын зургийг нэг удаа үүсгэнэ
  useEffect(() => {
    let cancelled = false
    let map: LeafletMap | null = null

    loadLeaflet()
      .then((L) => {
        if (cancelled || !containerRef.current) return
        leafletRef.current = L
        const start = hasCoords(value.address_lat, value.address_lng)
          ? ([value.address_lat, value.address_lng] as [number, number])
          : null
        map = L.map(containerRef.current, { scrollWheelZoom: false }).setView(start ?? UB_CENTER, start ? 16 : 12)
        addOsmTiles(L, map)
        mapRef.current = map
        if (start) placeMarker(start[0], start[1])
        map.on("click", (e) => selectPoint(e.latlng.lat, e.latlng.lng))
        setMapReady(true)
      })
      .catch(() => {
        if (!cancelled) setMapError(true)
      })

    return () => {
      cancelled = true
      reverseAbortRef.current?.abort()
      map?.remove()
      mapRef.current = null
      markerRef.current = null
    }
    // Зөвхөн mount үед — дараагийн өөрчлөлтийг доорх effect дагана
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Гаднаас утга өөрчлөгдвөл (жишээ нь "Цуцлах") тэмдгийг дагуулна
  useEffect(() => {
    if (!mapReady || !mapRef.current) return
    if (hasCoords(value.address_lat, value.address_lng)) {
      const cur = markerRef.current?.getLatLng()
      if (!cur || cur.lat !== value.address_lat || cur.lng !== value.address_lng) {
        placeMarker(value.address_lat as number, value.address_lng as number, 16)
      }
    } else if (markerRef.current) {
      markerRef.current.remove()
      markerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, value.address_lat, value.address_lng])

  const runSearch = async () => {
    const q = value.address.trim()
    if (q.length < 2) {
      setNotice("Хайх хаягаа бичнэ үү.")
      return
    }
    setSearching(true)
    setNotice(null)
    try {
      const found = await searchAddress(q)
      setResults(found)
      if (found.length === 0) setNotice("Хаяг олдсонгүй. Газрын зураг дээр дарж байршлаа сонгоно уу.")
    } catch {
      setResults(null)
      setNotice("Хаяг хайхад алдаа гарлаа. Газрын зураг дээр дарж сонгох боломжтой.")
    } finally {
      setSearching(false)
    }
  }

  const pickResult = (r: GeocodeResult) => {
    autoAddressRef.current = r.label
    onChange({ address: r.label })
    addressRef.current = r.label
    selectPoint(r.lat, r.lng, POINT_ZOOM)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Enter дарахад форм хадгалагдахын оронд хаягийг хайна
    if (e.key === "Enter") {
      e.preventDefault()
      runSearch()
    }
  }

  const locateMe = () => {
    if (!navigator.geolocation) {
      setNotice("Таны хөтөч байршил тодорхойлохыг дэмжихгүй байна.")
      return
    }
    setLocating(true)
    setNotice(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        selectPoint(pos.coords.latitude, pos.coords.longitude, POINT_ZOOM)
      },
      () => {
        setLocating(false)
        setNotice("Байршлыг тодорхойлж чадсангүй. Хөтчийн байршлын зөвшөөрлийг шалгана уу.")
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const clearPoint = () => {
    onChange({ address_lat: null, address_lng: null })
  }

  const pinned = hasCoords(value.address_lat, value.address_lng)
  const smallBtn =
    "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition disabled:opacity-50"

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={inputId} className="block text-sm font-medium text-slate-700 mb-1.5">
          {label}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            type="text"
            maxLength={300}
            value={value.address}
            onChange={(e) => {
              onChange({ address: e.target.value })
              setResults(null)
            }}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            className={inputClass}
          />
          <button
            type="button"
            onClick={runSearch}
            disabled={searching}
            className="shrink-0 inline-flex items-center gap-1.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-sm font-semibold text-white transition disabled:opacity-60"
          >
            {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span className="hidden sm:inline">Хайх</span>
          </button>
        </div>

        {results && results.length > 0 && (
          <ul className="mt-2 rounded-lg border border-slate-200 bg-white shadow-sm divide-y divide-slate-100 overflow-hidden">
            {results.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button
                  type="button"
                  onClick={() => pickResult(r)}
                  className="w-full flex items-start gap-2 px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-orange-50 transition"
                >
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-orange-500" />
                  {r.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* isolate: Leaflet-ийн z-index хуудасны бусад давхаргаас (loader, цэс) дээгүүр гарахгүй */}
      <div className="relative isolate overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        <div ref={containerRef} className="h-72 sm:h-80 w-full" aria-label="Байршил сонгох газрын зураг" />
        {!mapReady && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">
            {mapError ? "Газрын зургийг ачаалж чадсангүй." : <Loader2 className="w-5 h-5 animate-spin" />}
          </div>
        )}
        {resolving && (
          <span className="absolute left-3 top-3 z-[1000] inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-xs font-medium text-slate-600 shadow-sm">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Хаягийг тодорхойлж байна
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={locateMe} disabled={!mapReady || locating} className={smallBtn}>
          {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />}
          Миний байршил
        </button>
        {pinned && (
          <button type="button" onClick={clearPoint} className={smallBtn}>
            <X className="w-3.5 h-3.5" /> Цэг арилгах
          </button>
        )}
        <span className="text-xs text-slate-400">
          {pinned
            ? "Тэмдгийг чирж эсвэл газрын зураг дээр дарж байршлыг нарийвчилна."
            : "Хаягаа хайх эсвэл газрын зураг дээр дарж байршлаа тэмдэглэнэ үү."}
        </span>
      </div>

      {notice && <p className="text-xs text-rose-600">{notice}</p>}
    </div>
  )
}
