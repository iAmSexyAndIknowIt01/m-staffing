import { optionalCoord, optionalText } from "./companyProfile"

// Ажлын зарын дэлгэрэнгүй хаяг ба газрын зураг дээрх цэг (mt_openjob.address*)
export const JOB_ADDRESS_MAX = 300

export interface JobAddress {
  address: string | null
  address_lat: number | null
  address_lng: number | null
}

type Result = { ok: true; data: JobAddress } | { ok: false; error: string }

// Бүгд сонголттой. Координат хоёулаа эсвэл аль нь ч биш байна (DB-ийн шалгалттай ижил).
export function parseJobAddress(body: Record<string, unknown>): Result {
  const address = optionalText(body.address, JOB_ADDRESS_MAX)
  if (address === undefined) return { ok: false, error: "Ажлын байрны хаяг хэт урт эсвэл буруу байна." }

  const lat = optionalCoord(body.address_lat, 90)
  const lng = optionalCoord(body.address_lng, 180)
  if (lat === undefined || lng === undefined || (lat === null) !== (lng === null)) {
    return { ok: false, error: "Газрын зураг дээрх байршил буруу байна." }
  }
  return { ok: true, data: { address, address_lat: lat, address_lng: lng } }
}
