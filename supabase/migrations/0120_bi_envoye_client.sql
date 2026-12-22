alter table public.bons_intervention
  add column envoye_client_le timestamptz,
  add column envoye_client_a text not null default '';
