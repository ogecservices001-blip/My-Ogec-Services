alter table public.commandes_fournisseur
  add column if not exists ar_fichiers jsonb not null default '[]'::jsonb;

insert into storage.buckets (id, name, public)
  values ('commandes-ar', 'commandes-ar', false)
  on conflict (id) do nothing;

create policy "commandes_ar_admin_select" on storage.objects
  for select using (bucket_id = 'commandes-ar' and public.is_admin());
create policy "commandes_ar_admin_insert" on storage.objects
  for insert with check (bucket_id = 'commandes-ar' and public.is_admin());
create policy "commandes_ar_admin_delete" on storage.objects
  for delete using (bucket_id = 'commandes-ar' and public.is_admin());
