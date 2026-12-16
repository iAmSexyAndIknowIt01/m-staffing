-- Facebook Messenger / Instagram DM-ийн AI туслахын ярианы түүх.
-- Meta webhook хүсэлт бүрт өмнөх яриаг дамжуулдаггүй тул сүүлийн мессежүүдийг энд хадгална.
create table if not exists public.meta_chat_messages (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('messenger', 'instagram')),
  -- Meta-ийн хуудсанд хамаарах хэрэглэгчийн ID (PSID / IGSID)
  sender_id text not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  -- Хэрэглэгчийн мессежийн Meta ID — дахин ирсэн webhook-ийг давхар боловсруулахгүй
  mid text unique,
  created_at timestamptz not null default now()
);

create index if not exists meta_chat_messages_sender_created_idx
  on public.meta_chat_messages (platform, sender_id, created_at desc);

alter table public.meta_chat_messages enable row level security;
revoke all on table public.meta_chat_messages from anon, authenticated;
