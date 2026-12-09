-- =====================================================================
-- Компанийн багийн гишүүд
--
-- Компанийн эзэн (mt_company.id = бүртгүүлсэн auth хэрэглэгч) өөрийн нэрийн өмнөөс
-- системд нэвтэрч ажиллах багийн гишүүдийг имэйлээр урина.
-- Гишүүн урилгын холбоосоор нууц үгээ үүсгэж (эсвэл байгаа бүртгэлээрээ) нэвтэрнэ.
-- Нэвтрэхэд session-ийн userId = company_id, memberId = гишүүний auth id болно —
-- тиймээс бүх API компанийн нэрийн өмнөөс ажиллаж, эрхийг proxy.ts шалгана.
--
-- permissions: { "<модуль>": { "view": bool, "edit": bool, "create": bool }, ... }
-- (модулиудын жагсаалт: src/lib/teamPermissions.ts)
-- =====================================================================

begin;

create table if not exists public.mt_company_member (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.mt_company (id) on delete cascade,
  -- урилга хүлээн авах хүртэл null
  user_id uuid references auth.users (id) on delete cascade,
  email text not null check (email = lower(email)),
  full_name text,
  permissions jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object'),
  status text not null default 'invited' check (status in ('invited', 'active', 'disabled')),
  -- урилгын token-ий sha256 hash (token өөрөө зөвхөн имэйлд очно)
  invite_token_hash text,
  invite_expires_at timestamptz,
  invited_at timestamptz not null default now(),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Нэг компанид нэг имэйл нэг л удаа
create unique index if not exists mt_company_member_company_email_uidx
  on public.mt_company_member (company_id, email);

-- Нэг хэрэглэгч зөвхөн нэг компанийн гишүүн байна (нэвтрэхэд аль компани гэдэг нь тодорхой байх)
create unique index if not exists mt_company_member_user_uidx
  on public.mt_company_member (user_id) where user_id is not null;

create unique index if not exists mt_company_member_token_uidx
  on public.mt_company_member (invite_token_hash) where invite_token_hash is not null;

-- Хандалтыг зөвхөн сервер (service_role) хийнэ
alter table public.mt_company_member enable row level security;
revoke all on table public.mt_company_member from anon, authenticated;

commit;
