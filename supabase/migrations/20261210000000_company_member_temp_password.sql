-- =====================================================================
-- Багийн гишүүний урилга: холбоосын оронд нэг удаагийн (түр) нууц үг
--
-- Эзэн гишүүн урихад сервер auth хэрэглэгчийг түр нууц үгтэй шууд үүсгэж, нууц үгийг
-- имэйлээр илгээнэ. Гишүүн анх нэвтрэхэд өөрийн нууц үгийг заавал шинээр тохируулна
-- (must_change_password). Түр нууц үг invite_expires_at хүртэл хүчинтэй.
-- Имэйл нь аль хэдийн MStaffing-д бүртгэлтэй (ж: ажил хайгч) бол түүний нууц үгт
-- хүрэхгүй — тэр өөрийн нууц үгээрээ нэвтэрнэ (must_change_password = false).
-- =====================================================================

begin;

alter table public.mt_company_member
  add column if not exists must_change_password boolean not null default false;

-- Урилгын холбоос (token) ашиглахаа больсон
drop index if exists public.mt_company_member_token_uidx;
alter table public.mt_company_member drop column if exists invite_token_hash;

-- Имэйлээр auth хэрэглэгчийн id олох (auth схем PostgREST-ээр ил биш тул service_role-д)
create or replace function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = auth, public
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke all on function public.auth_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_email(text) to service_role;

commit;
