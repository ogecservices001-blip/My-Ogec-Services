alter table public.factures add column if not exists pdf_path text not null default '';
alter table public.factures add column if not exists envoyee_le date;
alter table public.factures add column if not exists envoyee_a text not null default '';

insert into storage.buckets (id, name, public)
  values ('factures', 'factures', false)
  on conflict (id) do nothing;

drop policy if exists "factures_admin_select" on storage.objects;
create policy "factures_admin_select" on storage.objects
  for select using (bucket_id = 'factures' and public.is_admin());
drop policy if exists "factures_admin_insert" on storage.objects;
create policy "factures_admin_insert" on storage.objects
  for insert with check (bucket_id = 'factures' and public.is_admin());
drop policy if exists "factures_admin_delete" on storage.objects;
create policy "factures_admin_delete" on storage.objects
  for delete using (bucket_id = 'factures' and public.is_admin());
