create extension if not exists btree_gist;
create table if not exists reservations (
 id uuid primary key, request_hash text not null, customer jsonb not null,
 starts timestamptz not null, party int not null check (party between 1 and 6),
 cancelled boolean not null default false, created timestamptz not null default now()
);
create table if not exists occupied (
 booking_id uuid not null references reservations(id), table_id text not null, period tstzrange not null,
 primary key (booking_id, table_id), exclude using gist (table_id with =, period with &&)
);
create table if not exists restaurant_info (id boolean primary key default true check(id), facts jsonb not null);
create table if not exists handoffs (id bigint generated always as identity primary key, details text not null, created timestamptz default now());
alter table reservations enable row level security;
alter table occupied enable row level security;
alter table restaurant_info enable row level security;
alter table handoffs enable row level security;
create table if not exists confirmation_queue (
 booking_id uuid references reservations(id), channel text check(channel in ('email','whatsapp')),
 attempts int not null default 0, next_attempt timestamptz not null default now(),
 sent_at timestamptz, primary key(booking_id,channel)
);
alter table confirmation_queue enable row level security;
