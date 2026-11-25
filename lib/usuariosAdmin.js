import crypto from 'crypto';
import { db, usandoDB } from './db';
import { passwordCorrecta } from './adminPassword';

/**
 * Usuarios del panel (tabla admin_usuarios, migración 0016). SOLO servidor.
 *
 * · Cada persona entra con usuario + contraseña. La contraseña se guarda cifrada con scrypt.
 * · El usuario "maestro" ve todo y decide qué pantallas (y qué funciones extra) ve cada uno.
 *   Los demás nunca ven que el maestro existe.
 * · Mientras el maestro no se ponga una contraseña propia, entra con la contraseña vieja del
 *   panel (variable ADMIN_PASSWORD), así nadie queda afuera al pasar a usuarios.
 */

const TTL = 10 * 1000;
const cache = new Map(); // usuario -> { fila, at }

const COLS = 'id,usuario,nombre,clave_hash,maestro,pantallas,activo,ultimo_ingreso,creado';

export const normalizarUsuario = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 40);

// Maestro "de emergencia" para la sesión vieja (cookie con u = 'Admin') o si la tabla no existe todavía.
const MAESTRO_VIEJO = { id: null, usuario: 'maestro', nombre: 'Maestro', maestro: true, pantallas: [], activo: true };

/** Fila del usuario (sin la contraseña), o null. */
export async function leerUsuario(usuario) {
  const u = normalizarUsuario(usuario);
  if (!u) return null;
  const c = cache.get(u);
  if (c && Date.now() - c.at < TTL) return c.fila;
  let fila = null;
  if (usandoDB) {
    const { data, error } = await db.from('admin_usuarios').select(COLS).eq('usuario', u).maybeSingle();
    if (error) {
      // sin la tabla, el único que puede entrar es el maestro (con la contraseña vieja)
      fila = u === 'maestro' ? MAESTRO_VIEJO : null;
    } else fila = data || null;
  } else if (u === 'maestro') fila = MAESTRO_VIEJO;
  cache.set(u, { fila, at: Date.now() });
  return fila;
}

/** Usuario del panel según el valor guardado en la cookie de sesión ('adm:<usuario>' o el viejo 'Admin'). */
export async function usuarioDeSesion(valorSesion) {
  if (!valorSesion) return null;
  if (valorSesion === 'Admin') return MAESTRO_VIEJO;
  if (!String(valorSesion).startsWith('adm:')) return null;
  const fila = await leerUsuario(String(valorSesion).slice(4));
  if (!fila || !fila.activo) return null;
  return publico(fila);
}

function publico(f) {
  return { id: f.id, usuario: f.usuario, nombre: f.nombre, maestro: !!f.maestro, pantallas: f.pantallas || [], activo: f.activo };
}

/** ¿Este usuario puede ver la pantalla / función `clave`? El maestro puede todo; Inicio es de todos. */
export function puede(usuario, clave) {
  if (!usuario) return false;
  if (usuario.maestro) return true;
  if (clave === 'home') return true;
  return (usuario.pantallas || []).includes(clave);
}

/* ---------- contraseñas ---------- */

export function cifrarClave(clave) {
  const sal = crypto.randomBytes(16).toString('hex');
  const h = crypto.scryptSync(String(clave), sal, 64).toString('hex');
  return `scrypt$${sal}$${h}`;
}

function claveCorrecta(clave, guardada) {
  const [tipo, sal, h] = String(guardada || '').split('$');
  if (tipo !== 'scrypt' || !sal || !h) return false;
  const intento = crypto.scryptSync(String(clave || ''), sal, 64);
  const real = Buffer.from(h, 'hex');
  return real.length === intento.length && crypto.timingSafeEqual(real, intento);
}

/** Devuelve el usuario si usuario+contraseña son correctos; null si no. */
export async function verificarIngreso(usuario, clave) {
  const fila = await leerUsuario(usuario);
  if (!fila || !fila.activo) return null;
  let ok = false;
  if (fila.clave_hash) ok = claveCorrecta(clave, fila.clave_hash);
  else if (fila.maestro) ok = passwordCorrecta(clave); // maestro sin contraseña propia: la vieja del panel
  if (!ok) return null;
  if (usandoDB && fila.id) {
    await db.from('admin_usuarios').update({ ultimo_ingreso: new Date().toISOString() }).eq('id', fila.id);
  }
  return publico(fila);
}

/* ---------- administración (solo el maestro) ---------- */

export async function listarUsuarios() {
  if (!usandoDB) return [];
  const { data } = await db.from('admin_usuarios').select(COLS).order('maestro', { ascending: false }).order('nombre');
  return (data || []).map((f) => ({ ...publico(f), tieneClave: !!f.clave_hash, ultimo_ingreso: f.ultimo_ingreso }));
}

export async function guardarUsuario({ id, nombre, usuario, pantallas, activo, clave }) {
  if (!usandoDB) return { ok: false, error: 'No disponible sin base de datos.' };
  const cambios = {};
  if (nombre !== undefined) cambios.nombre = String(nombre).trim().slice(0, 60);
  if (usuario !== undefined) cambios.usuario = normalizarUsuario(usuario);
  if (pantallas !== undefined) cambios.pantallas = pantallas;
  if (activo !== undefined) cambios.activo = !!activo;
  if (clave) {
    if (String(clave).length < 6) return { ok: false, error: 'La contraseña tiene que tener al menos 6 caracteres.' };
    cambios.clave_hash = cifrarClave(clave);
  }
  if (cambios.usuario === '') return { ok: false, error: 'Falta el usuario.' };
  if (cambios.nombre === '') return { ok: false, error: 'Falta el nombre.' };
  const r = id
    ? await db.from('admin_usuarios').update(cambios).eq('id', id)
    : await db.from('admin_usuarios').insert(cambios);
  cache.clear();
  if (r.error) {
    return { ok: false, error: /duplicate|unique/i.test(r.error.message) ? 'Ya hay alguien con ese usuario.' : 'No se pudo guardar.' };
  }
  return { ok: true };
}

export async function borrarUsuario(id) {
  if (!usandoDB) return { ok: false };
  const { error } = await db.from('admin_usuarios').delete().eq('id', id).eq('maestro', false);
  cache.clear();
  return { ok: !error };
}
