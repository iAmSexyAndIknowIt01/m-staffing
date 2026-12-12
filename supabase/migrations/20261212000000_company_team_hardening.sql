-- Багийн гишүүний хэсгийн сул талуудыг засах
-- 1. Багц багассаны дараах хүлээх хугацаа: илүүдэл гишүүд анх илэрсэн цаг.
--    GRACE хугацаа (3 хоног) өнгөрөхөд хамгийн сүүлд нэмсэн илүүдэл гишүүд автоматаар идэвхгүй болно.
alter table public.mt_company
  add column if not exists team_over_limit_since timestamptz;

-- 2. Компанийн нэрийн өмнөөс хийсэн үйлдлийн бүртгэл (эзэн эсвэл аль гишүүн хийсэн нь)
create table if not exists public.mt_company_activity (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.mt_company (id) on delete cascade,
  -- null — компанийн эзэн (админ)
  member_user_id uuid references auth.users (id) on delete set null,
  actor_email text not null,
  action text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists mt_company_activity_company_created_idx
  on public.mt_company_activity (company_id, created_at desc);

alter table public.mt_company_activity enable row level security;
revoke all on table public.mt_company_activity from anon, authenticated;
