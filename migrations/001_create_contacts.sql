create table if not exists contacts (
  id text primary key,
  owner_id text not null,
  name text not null,
  city text not null,
  country_code text not null,
  country_name text not null,
  lat double precision not null,
  lon double precision not null,
  rating smallint check (rating is null or (rating >= 1 and rating <= 5)),
  note text,
  links jsonb not null default '[]'::jsonb,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contacts_owner_idx on contacts (owner_id);
create index if not exists contacts_owner_country_idx on contacts (owner_id, country_code);
create index if not exists contacts_owner_city_idx on contacts (owner_id, lower(city));
