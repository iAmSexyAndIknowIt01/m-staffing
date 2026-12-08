-- Тусламжийн хүсэлтэд холбогдох утасны дугаар хадгалах багана.
-- Хуучин хүсэлтүүдэд утас байхгүй тул nullable.
alter table public.mt_support
  add column if not exists phone varchar(20);
