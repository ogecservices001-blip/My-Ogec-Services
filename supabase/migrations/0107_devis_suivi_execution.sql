alter table public.devis
  add column if not exists fourniture_stock_comptoir boolean not null default false,
  add column if not exists commande_fournisseur_terminee boolean not null default false;
