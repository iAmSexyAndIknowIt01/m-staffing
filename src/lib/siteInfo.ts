// Нийтэд харагдах байгууллагын мэдээлэл (Бидний тухай, Түгээмэл асуулт хуудас г.м.).
// Холбоо барих мэдээллийг энд шууд бөглөнө. Хоосон талбар хуудсан дээр харагдахгүй.
export const SITE_NAME = "MStaffing"

export const SITE_CONTACT = {
  email: "hotinfo@mstaffing.mn",
  phone: "99448977",
  // Одоогоор хаяг харуулахгүй
  address: "",
}

// Сошиал хуудсууд (footer дээрх лого). Холбоосыг tracking параметргүй хадгална.
export const SITE_SOCIAL = {
  facebook: "https://www.facebook.com/profile.php?id=61557878782266",
  instagram: "https://www.instagram.com/_mstaffing_/",
}

export const HAS_CONTACT_INFO = Object.values(SITE_CONTACT).some(Boolean)
