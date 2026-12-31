alter table public.demandes_validation_client add column if not exists envoi_id uuid;
alter table public.demandes_validation_client add column if not exists groupe text not null default '';
alter table public.demandes_validation_client drop constraint if exists demandes_validation_client_statut_check;
alter table public.demandes_validation_client add constraint demandes_validation_client_statut_check check (statut in ('attente', 'valide', 'autre_date', 'remplacee', 'refuse'));
create index if not exists demandes_validation_client_envoi_idx on public.demandes_validation_client (envoi_id);
