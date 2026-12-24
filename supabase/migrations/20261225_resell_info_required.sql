-- A resell licence is valid once the holder's contact information is in, or once staff
-- approved in writing that they can go without it (Resell Licence Terms 2.2).
alter table public.resellers
  add column if not exists info_waived_at timestamptz,
  add column if not exists info_waived_by uuid references public.profiles(id) on delete set null;
