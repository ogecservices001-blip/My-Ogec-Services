alter table public.devis
  add column bi_papier jsonb not null default '[]'::jsonb;
