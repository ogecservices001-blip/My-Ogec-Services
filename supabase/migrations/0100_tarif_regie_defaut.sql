alter table public.bons_intervention
  add column if not exists taux_horaire_facture text not null default '',
  add column if not exists forfait_deplacement_facture text not null default '';

insert into public.referentiel_pu (ordre, famille, type, donnee3, tarif_net_ht, date_maj_tarif)
select coalesce((select min(ordre) from public.referentiel_pu), 0) - 2, 'Régie hors contrat', 'Taux horaire', 'H', 75, current_date
where not exists (select 1 from public.referentiel_pu where famille = 'Régie hors contrat' and type = 'Taux horaire');

insert into public.referentiel_pu (ordre, famille, type, donnee3, tarif_net_ht, date_maj_tarif)
select coalesce((select min(ordre) from public.referentiel_pu), 0) - 1, 'Régie hors contrat', 'Déplacement', 'Ft', 50, current_date
where not exists (select 1 from public.referentiel_pu where famille = 'Régie hors contrat' and type = 'Déplacement');
