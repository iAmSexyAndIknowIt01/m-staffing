-- =====================================================================
-- Ажилтны гэрээний архив: сунгалтын түүх ба ноорог
--
-- 1) mt_employee_contract.extensions — сунгалт бүрийн түүх:
--    [{ "id", "previous_end_date", "new_end_date", "note", "files": [...], "created_at" }]
--    Сунгахад end_date шинэчлэгдэж, өмнөх огноо энд хадгалагдана.
--
-- 2) mt_employee_contract_draft — шинэ гэрээ бүртгэж байх үеийн автоматаар хадгалсан ноорог.
--    Хэрэглэгч гараад дараа нь үргэлжлүүлнэ. Гэрээ хадгалагдахад ноорог устна.
--    data: { values: {...}, indefinite: bool, files: [...] } — гүйцэд биш байж болно.
--
-- Зөвхөн service_role (API route) хандана: RLS асаалттай, policy байхгүй.
-- =====================================================================

begin;

alter table public.mt_employee_contract
  add column if not exists extensions jsonb not null default '[]'::jsonb;

alter table public.mt_employee_contract drop constraint if exists mt_employee_contract_extensions_check;
alter table public.mt_employee_contract
  add constraint mt_employee_contract_extensions_check check (jsonb_typeof(extensions) = 'array');

create table if not exists public.mt_employee_contract_draft (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.mt_company(id) on delete cascade,
  data        jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists mt_employee_contract_draft_company_idx
  on public.mt_employee_contract_draft (company_id, updated_at desc);

alter table public.mt_employee_contract_draft enable row level security;
revoke all on public.mt_employee_contract_draft from anon, authenticated;

commit;
