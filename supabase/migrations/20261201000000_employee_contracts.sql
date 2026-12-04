-- =====================================================================
-- Ажилтантай байгуулсан гэрээний архив: mt_employee_contract
--
-- Гэрээний заалт байгууллага бүрт өөр тул систем гэрээг үүсгэхгүй — компани өөрийн
-- гэрээгээ байгуулаад зураг/PDF-ийг хуулж, үндсэн мэдээллийг (ажилтны нэр, хүйс,
-- төрсөн огноо, албан тушаал, гэрээний хугацаа) гараар оруулна.
--
-- files: [{ "path": "<company_id>/<uuid>.jpg", "name": "...", "type": "image/jpeg", "size": 123 }]
-- Файлууд хувийн (public биш) "employee-contracts" bucket-д хадгалагдаж, зөвхөн тухайн
-- компанид богино хугацааны signed URL-аар харагдана.
--
-- Зөвхөн service_role (API route) хандана: RLS асаалттай, policy байхгүй.
-- =====================================================================

begin;

create table if not exists public.mt_employee_contract (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.mt_company(id) on delete cascade,
  employee_name  text not null check (char_length(employee_name) between 1 and 150),
  gender         text not null check (gender in ('male', 'female')),
  birth_date     date not null,
  position       text not null check (char_length(position) between 1 and 150),
  start_date     date not null,
  end_date       date, -- null = хугацаагүй гэрээ
  note           text check (char_length(note) <= 2000),
  files          jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array'),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint mt_employee_contract_period_check check (end_date is null or end_date >= start_date)
);

create index if not exists mt_employee_contract_company_idx
  on public.mt_employee_contract (company_id, created_at desc);

alter table public.mt_employee_contract enable row level security;
revoke all on public.mt_employee_contract from anon, authenticated;

commit;

-- Гэрээний файлын хувийн bucket (10MB, зураг ба PDF)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employee-contracts', 'employee-contracts', false, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
