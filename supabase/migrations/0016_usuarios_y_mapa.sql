-- ============================================================
-- 0016 · Usuarios del panel + mapa en vivo
--
-- · admin_usuarios: cada persona entra al panel con su usuario y contraseña.
--   El usuario "maestro" ve todo y decide qué pantallas ve cada uno (columna pantallas).
--   La contraseña se guarda cifrada (scrypt), nunca en texto.
-- · cat_visitas: se suman coordenadas (para ubicar la visita en el mapa real),
--   el tipo de dispositivo y "ultimo" (latido cada minuto mientras la página está abierta),
--   que es lo que permite ver quién está en la web AHORA.
-- Se puede correr más de una vez.
-- ============================================================

create table if not exists admin_usuarios (
  id              uuid primary key default gen_random_uuid(),
  usuario         text not null unique,          -- con lo que se entra (minúsculas)
  nombre          text not null,                 -- cómo se muestra
  clave_hash      text,                          -- scrypt; null = todavía sin contraseña (no puede entrar)
  maestro         boolean not null default false,
  pantallas       text[] not null default '{}',  -- claves de menuDatos.js que puede ver (el maestro ve todo)
  activo          boolean not null default true,
  ultimo_ingreso  timestamptz,
  creado          timestamptz not null default now()
);

alter table admin_usuarios enable row level security;
revoke all on admin_usuarios from anon, authenticated;
grant all on admin_usuarios to service_role;

alter table cat_visitas add column if not exists lat         double precision;
alter table cat_visitas add column if not exists lon         double precision;
alter table cat_visitas add column if not exists dispositivo text;          -- 'celular' | 'computadora' | 'tablet'
alter table cat_visitas add column if not exists ultimo      timestamptz;   -- último latido
create index if not exists cat_visitas_ultimo_idx on cat_visitas (ultimo desc);
