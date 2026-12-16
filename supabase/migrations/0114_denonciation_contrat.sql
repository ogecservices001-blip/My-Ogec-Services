alter table public.sites
  add column denonciation_le date,
  add column denonciation_par text not null default '',
  add column denonciation_fin date,
  add column denonciation_motif text not null default '',
  add column denonciation_observation text not null default '',
  add column denonciation_courrier_id uuid references public.courriers(id) on delete set null,
  add column denonciation_saisie_par uuid references public.profiles(id) on delete set null;

drop view if exists public.sites_view;
create view public.sites_view
  with (security_invoker = true) as
  select *, (n_affaire like '362-%' or (denonciation_fin is not null and denonciation_fin < current_date)) as hors_contrat from public.sites;
