alter table public.creneaux_planning add column if not exists tache_type text not null default '';
alter table public.creneaux_planning add column if not exists tache_description text not null default '';
alter table public.creneaux_planning add column if not exists tache_site_id uuid references public.sites(id) on delete set null;
alter table public.creneaux_planning add column if not exists tache_equipement_id uuid references public.equipements(id) on delete set null;
alter table public.creneaux_planning add column if not exists tache_fournisseur_id uuid references public.fournisseurs(id) on delete set null;
alter table public.creneaux_planning add column if not exists tache_commande_id uuid references public.commandes_fournisseur(id) on delete set null;
alter table public.creneaux_planning add column if not exists tache_faite_le timestamptz;
alter table public.creneaux_planning add column if not exists tache_faite_par text not null default '';
alter table public.creneaux_planning add column if not exists tache_commentaire text not null default '';

alter table public.creneaux_planning drop constraint if exists creneau_site_ou_poste;
alter table public.creneaux_planning
  add constraint creneau_site_ou_poste check (
    (site_id is not null and poste_hors_client_id is null and tache_type = '')
    or (site_id is null and devis_id is null and poste_hors_client_id is not null and tache_type = '')
    or (site_id is null and devis_id is null and poste_hors_client_id is null and tache_type <> '')
  );
