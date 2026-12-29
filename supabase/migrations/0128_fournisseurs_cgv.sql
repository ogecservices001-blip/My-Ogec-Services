alter table public.fournisseurs
  add column if not exists cgv_path text,
  add column if not exists cgv_maj_le date;

insert into storage.buckets (id, name, public)
  values ('fournisseurs-cgv', 'fournisseurs-cgv', false)
  on conflict (id) do nothing;

create policy "fournisseurs_cgv_admin_select" on storage.objects
  for select using (bucket_id = 'fournisseurs-cgv' and public.is_admin());
create policy "fournisseurs_cgv_admin_insert" on storage.objects
  for insert with check (bucket_id = 'fournisseurs-cgv' and public.is_admin());
create policy "fournisseurs_cgv_admin_update" on storage.objects
  for update using (bucket_id = 'fournisseurs-cgv' and public.is_admin());
create policy "fournisseurs_cgv_admin_delete" on storage.objects
  for delete using (bucket_id = 'fournisseurs-cgv' and public.is_admin());
