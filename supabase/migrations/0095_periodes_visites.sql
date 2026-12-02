-- Période cible de chaque visite d'entretien (site, année, n°) : tirée du
-- planning de l'année précédente, du calendrier ou de la date de début du
-- contrat, corrigeable à la main depuis l'écran « Visites à planifier ».
create table public.periodes_visites (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  annee int not null,
  visite_numero int not null,
  mois_debut int not null check (mois_debut between 1 and 12),
  mois_fin int not null check (mois_fin between 1 and 12),
  origine text not null default 'calendrier',
  updated_at timestamptz not null default now(),
  unique (site_id, annee, visite_numero)
);

alter table public.periodes_visites enable row level security;
create policy "periodes_visites admin" on public.periodes_visites for all using (public.is_admin()) with check (public.is_admin());
