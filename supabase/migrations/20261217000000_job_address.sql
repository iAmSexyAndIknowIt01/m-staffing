-- =====================================================================
-- Ажлын зарын хаяг ба газрын зураг дээрх байршил (mt_openjob)
--
-- location     — дүүрэг / аймаг (өмнөхөөрөө, заавал)
-- address      — ажлын байрны дэлгэрэнгүй хаяг (сонголттой)
-- address_lat  — газрын зураг дээр сонгосон цэгийн өргөрөг
-- address_lng  — газрын зураг дээр сонгосон цэгийн уртраг
-- Координат хоёулаа эсвэл аль нь ч биш байна. (mt_company-тай ижил дүрэм)
-- =====================================================================

alter table public.mt_openjob add column if not exists address text;
alter table public.mt_openjob add column if not exists address_lat double precision;
alter table public.mt_openjob add column if not exists address_lng double precision;

alter table public.mt_openjob drop constraint if exists mt_openjob_address_check;
alter table public.mt_openjob
  add constraint mt_openjob_address_check check (address is null or char_length(address) <= 300);

alter table public.mt_openjob drop constraint if exists mt_openjob_address_coords_check;
alter table public.mt_openjob
  add constraint mt_openjob_address_coords_check check (
    (address_lat is null and address_lng is null)
    or (address_lat between -90 and 90 and address_lng between -180 and 180)
  );
