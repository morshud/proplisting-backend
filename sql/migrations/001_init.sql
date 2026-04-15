-- 001_init.sql
-- Initial schema for proplisting-backend

create table if not exists users (
  id uuid primary key,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

create table if not exists properties (
  id uuid primary key,
  title text not null,
  description text not null,
  price integer not null check (price >= 0),
  location text not null,
  address text not null,
  city text not null,
  state text not null,
  zip_code text not null,
  property_type text not null check (property_type in ('house', 'apartment', 'condo', 'townhouse', 'land')),
  bedrooms integer not null default 0 check (bedrooms >= 0),
  bathrooms integer not null default 0 check (bathrooms >= 0),
  sqft integer not null default 0 check (sqft >= 0),
  year_built integer not null default 0 check (year_built >= 0),
  amenities text[] not null default '{}',
  images text[] not null default '{}',
  agent jsonb not null,
  is_active boolean not null default true,
  is_featured boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists properties_is_active_idx on properties (is_active);
create index if not exists properties_created_at_idx on properties (created_at desc);
