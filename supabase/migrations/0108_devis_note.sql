alter table public.devis
  add column if not exists note text not null default '';
