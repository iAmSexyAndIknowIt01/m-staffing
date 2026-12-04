-- =====================================================================
-- Гэрээний badge: mt_contract_badge
--
-- Гэрээний үе (0 = анхны хугацаа, n = n дэх сунгалт) дууссаны дараа ажил олгогч
-- ажилтанд, ажилтан ажил олгогчид тус бүр нэг эерэг badge өгнө.
--   giver_role = 'company' → ажилтны профайл дээр харагдана (staff_id)
--   giver_role = 'staff'   → компанийн профайл дээр харагдана (company_id)
--
-- Гэрээ устгагдсан ч өгсөн badge профайл дээр үлдэнэ (contract_id → null).
-- Зөвхөн service_role (API route) хандана: RLS асаалттай, policy байхгүй.
-- =====================================================================

begin;

create table if not exists public.mt_contract_badge (
  id          uuid primary key default gen_random_uuid(),
  contract_id uuid references public.mt_employee_contract(id) on delete set null,
  period      smallint not null check (period >= 0),
  giver_role  text not null check (giver_role in ('company', 'staff')),
  company_id  uuid not null references public.mt_company(id) on delete cascade,
  staff_id    uuid not null references public.mt_staff(id) on delete cascade,
  badge       text not null check (char_length(badge) between 1 and 40),
  created_at  timestamptz not null default now()
);

-- Нэг гэрээний нэг үед тал бүр нэг л badge
create unique index if not exists mt_contract_badge_once_idx
  on public.mt_contract_badge (contract_id, period, giver_role);

create index if not exists mt_contract_badge_staff_idx
  on public.mt_contract_badge (staff_id) where giver_role = 'company';

create index if not exists mt_contract_badge_company_idx
  on public.mt_contract_badge (company_id) where giver_role = 'staff';

alter table public.mt_contract_badge enable row level security;
revoke all on public.mt_contract_badge from anon, authenticated;

commit;
