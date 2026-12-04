-- =====================================================================
-- Ажилтны гэрээг ажилтны бүртгэлтэй холбох
--
-- employee_email  — компани гэрээ бүртгэхдээ оруулна (заавал биш, жижиг үсгээр).
--                   MStaffing-д энэ имэйлээр (баталгаажсан) бүртгэлтэй ажилтан
--                   "Миний гэрээ" хэсгээс гэрээгээ харна.
-- acknowledged_at — ажилтан гэрээтэй танилцсанаа баталгаажуулсан огноо.
--                   Имэйл, гэрээний хуудас өөрчлөгдөх эсвэл гэрээ сунгагдахад
--                   дахин null болж, ажилтан шинэчлэлтэй дахин танилцана.
--
-- Зөвхөн service_role (API route) хандана: RLS асаалттай, policy байхгүй.
-- =====================================================================

begin;

alter table public.mt_employee_contract
  add column if not exists employee_email text,
  add column if not exists acknowledged_at timestamptz;

alter table public.mt_employee_contract drop constraint if exists mt_employee_contract_employee_email_check;
alter table public.mt_employee_contract
  add constraint mt_employee_contract_employee_email_check
  check (employee_email is null or (char_length(employee_email) <= 254 and employee_email = lower(employee_email)));

create index if not exists mt_employee_contract_employee_email_idx
  on public.mt_employee_contract (employee_email)
  where employee_email is not null;

commit;
