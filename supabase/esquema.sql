-- HoraMuerta · Base de datos v1 (11-12-2026)
-- Pegar entero en Supabase > Editor SQL y pulsar "Run" (Ejecutar).
-- Crea 2 tablas y las reglas para que cada usuario vea SOLO lo suyo.

-- 1) Tabla de esperas: una fila por cada espera en carga o descarga
create table if not exists public.esperas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cliente     text not null check (char_length(trim(cliente)) between 1 and 120),
  tipo        text not null check (tipo in ('carga', 'descarga')),
  llegada     timestamptz not null default now(),
  salida      timestamptz,
  notas       text check (notas is null or char_length(notas) <= 500),
  creado      timestamptz not null default now(),
  constraint salida_despues_de_llegada check (salida is null or salida >= llegada)
);

create index if not exists esperas_usuario_llegada on public.esperas (user_id, llegada desc);

-- 2) Tabla de ajustes: precio por hora y minutos que no se cobran
create table if not exists public.ajustes (
  user_id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  precio_hora     numeric(6,2) not null default 40 check (precio_hora >= 0 and precio_hora <= 1000),
  franquicia_min  integer not null default 60 check (franquicia_min between 0 and 600)
);

-- 3) Seguridad: activar RLS (seguridad a nivel de fila)
alter table public.esperas enable row level security;
alter table public.ajustes enable row level security;

-- 4) Reglas: cada usuario solo ve, crea, cambia y borra lo suyo
drop policy if exists "esperas_ver_propias" on public.esperas;
drop policy if exists "esperas_crear_propias" on public.esperas;
drop policy if exists "esperas_cambiar_propias" on public.esperas;
drop policy if exists "esperas_borrar_propias" on public.esperas;

create policy "esperas_ver_propias" on public.esperas
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "esperas_crear_propias" on public.esperas
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "esperas_cambiar_propias" on public.esperas
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "esperas_borrar_propias" on public.esperas
  for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "ajustes_ver_propios" on public.ajustes;
drop policy if exists "ajustes_crear_propios" on public.ajustes;
drop policy if exists "ajustes_cambiar_propios" on public.ajustes;

create policy "ajustes_ver_propios" on public.ajustes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "ajustes_crear_propios" on public.ajustes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ajustes_cambiar_propios" on public.ajustes
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 5) Permisos de la API: solo usuarios con sesión iniciada; nada para anónimos
revoke all on public.esperas from anon;
revoke all on public.ajustes from anon;
grant select, insert, update, delete on public.esperas to authenticated;
grant select, insert, update on public.ajustes to authenticated;
