-- Jusqu'à 5 tiers par site (syndic, gestionnaire...), chacun avec son rôle :
-- le tiers existant devient le Tiers 1, les tiers 2 à 5 s'ajoutent à côté.
alter table public.sites
  add column qualite_tiers text not null default '',
  add column interlocuteur_tiers_2 text not null default '',
  add column qualite_tiers_2 text not null default '',
  add column tel_fixe_tiers_2 text not null default '',
  add column portable_tiers_2 text not null default '',
  add column courriel_tiers_2 text not null default '',
  add column interlocuteur_tiers_3 text not null default '',
  add column qualite_tiers_3 text not null default '',
  add column tel_fixe_tiers_3 text not null default '',
  add column portable_tiers_3 text not null default '',
  add column courriel_tiers_3 text not null default '',
  add column interlocuteur_tiers_4 text not null default '',
  add column qualite_tiers_4 text not null default '',
  add column tel_fixe_tiers_4 text not null default '',
  add column portable_tiers_4 text not null default '',
  add column courriel_tiers_4 text not null default '',
  add column interlocuteur_tiers_5 text not null default '',
  add column qualite_tiers_5 text not null default '',
  add column tel_fixe_tiers_5 text not null default '',
  add column portable_tiers_5 text not null default '',
  add column courriel_tiers_5 text not null default '';

drop view if exists public.sites_view;
create view public.sites_view
  with (security_invoker = true) as
  select *, (n_affaire like '362-%') as hors_contrat from public.sites;
