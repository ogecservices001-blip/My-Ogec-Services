alter table public.bons_intervention add column if not exists heures_jours jsonb not null default '[]'::jsonb;
