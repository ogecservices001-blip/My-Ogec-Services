-- Montants, taux, contrats, IBAN : lecture directe réservée au bureau. Les
-- écrans des techniciens lisent ces tables côté serveur (lib/supabase/server)
-- et n'en renvoient que ce qui leur est destiné.
drop policy if exists "sites_select_staff" on public.sites;
create policy "sites_select_admin" on public.sites for select using (public.is_admin());

drop policy if exists "fournisseurs_select_staff" on public.fournisseurs;
create policy "fournisseurs_select_admin" on public.fournisseurs for select using (public.is_admin());

-- Déjà couvertes pour le bureau par leur règle « admin_write » (toutes opérations).
drop policy if exists "devis_select_staff" on public.devis;
drop policy if exists "devis_revisions_select_staff" on public.devis_revisions;
drop policy if exists "commandes_fournisseur_select_staff" on public.commandes_fournisseur;
drop policy if exists "affaires_select_staff" on public.affaires;

-- BI : un technicien ne touche qu'aux brouillons et aux bons à vérifier, qui
-- n'ont pas encore de prix.
drop policy if exists "bons_intervention_staff_all" on public.bons_intervention;
create policy "bons_intervention_admin_all" on public.bons_intervention
  for all using (public.is_admin()) with check (public.is_admin());
create policy "bons_intervention_staff_select" on public.bons_intervention
  for select using (public.is_staff() and statut in ('brouillon', 'averif'));
create policy "bons_intervention_staff_insert" on public.bons_intervention
  for insert with check (public.is_staff() and statut in ('brouillon', 'averif'));
create policy "bons_intervention_staff_update" on public.bons_intervention
  for update using (public.is_staff() and statut = 'brouillon')
  with check (public.is_staff() and statut in ('brouillon', 'averif'));

-- Archives des BI (elles contiennent les prix).
drop policy if exists "bi_archives_staff_select" on storage.objects;
create policy "bi_archives_admin_select" on storage.objects
  for select using (bucket_id = 'bi-archives' and public.is_admin());
drop policy if exists "bi_archives_staff_insert" on storage.objects;
create policy "bi_archives_admin_insert" on storage.objects
  for insert with check (bucket_id = 'bi-archives' and public.is_admin());
