create or replace function public.dernieres_connexions()
returns table (user_id uuid, derniere timestamptz, appareil text)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_admin() then
    raise exception 'Accès réservé aux administrateurs';
  end if;
  return query
  select u.id,
         greatest(u.last_sign_in_at, (select max(coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at)) from auth.sessions s where s.user_id = u.id)),
         (select s.user_agent from auth.sessions s where s.user_id = u.id order by coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at) desc limit 1)
  from auth.users u;
end;
$$;
