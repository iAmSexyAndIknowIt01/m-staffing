-- =====================================================================
-- Системийн badge: mt_system_badge
--
-- Гэрээнээс хамааралгүй, системээс автоматаар өгөх badge.
-- Жишээ: ажилтан анх ажил хайхад, ажил олгогч анх ажилтан хайхад "Анхны алхам".
-- Мөр бүр яг нэг эзэнтэй (staff_id эсвэл company_id), нэг badge нэг л удаа.
-- Зөвхөн service_role (API route) хандана: RLS асаалттай, policy байхгүй.
-- =====================================================================

begin;

create table if not exists public.mt_system_badge (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid references public.mt_staff(id) on delete cascade,
  company_id  uuid references public.mt_company(id) on delete cascade,
  badge       text not null check (char_length(badge) between 1 and 40),
  created_at  timestamptz not null default now(),
  constraint mt_system_badge_one_owner check (num_nonnulls(staff_id, company_id) = 1)
);

create unique index if not exists mt_system_badge_staff_once_idx
  on public.mt_system_badge (staff_id, badge) where staff_id is not null;

create unique index if not exists mt_system_badge_company_once_idx
  on public.mt_system_badge (company_id, badge) where company_id is not null;

alter table public.mt_system_badge enable row level security;
revoke all on public.mt_system_badge from anon, authenticated;

commit;
