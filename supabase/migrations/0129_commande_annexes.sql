alter table public.commandes_fournisseur add column if not exists annexes jsonb not null default '[]'::jsonb;
