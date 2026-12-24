alter table public.courriers add column if not exists numero text not null default '';

create unique index if not exists courriers_numero_idx on public.courriers (numero) where numero <> '';

create or replace function public.numero_courrier(p_sens text, p_date timestamptz)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_annee integer := extract(year from (p_date at time zone 'Indian/Reunion'))::integer;
  v_valeur integer;
begin
  v_valeur := public.prochain_chrono(case when p_sens = 'envoi' then 'courrier_envoi' else 'courrier_reception' end, v_annee);
  return (case when p_sens = 'envoi' then 'C' else 'R' end) || '-' || lpad((v_annee % 100)::text, 2, '0') || '-' || lpad(v_valeur::text, 3, '0');
end;
$$;

revoke all on function public.numero_courrier(text, timestamptz) from public;
grant execute on function public.numero_courrier(text, timestamptz) to authenticated;

create or replace function public.courriers_numeroter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(new.numero, '') = '' then
      new.numero := public.numero_courrier(new.sens, coalesce(new.created_at, now()));
    end if;
  elsif new.sens is distinct from old.sens then
    new.numero := public.numero_courrier(new.sens, now());
  end if;
  return new;
end;
$$;

drop trigger if exists courriers_numeroter on public.courriers;
create trigger courriers_numeroter
  before insert or update of sens on public.courriers
  for each row execute function public.courriers_numeroter();

do $$
declare
  r record;
begin
  for r in select id, sens, created_at from public.courriers where numero = '' order by created_at loop
    update public.courriers set numero = public.numero_courrier(r.sens, r.created_at) where id = r.id;
  end loop;
end;
$$;

alter table public.relances_factures add column if not exists courrier_id uuid references public.courriers(id) on delete set null;
