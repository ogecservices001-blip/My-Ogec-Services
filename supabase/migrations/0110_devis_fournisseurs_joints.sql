alter table public.devis
  add column devis_fournisseurs jsonb not null default '[]'::jsonb;
