import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_SESION, leerSesion } from './sesion';
import { usuarioDeSesion, puede } from './usuariosAdmin';

/**
 * Quién está usando el panel, según la cookie FIRMADA (ver lib/sesion.js).
 * Se usa en server actions y páginas del servidor. El middleware hace lo mismo para redirigir,
 * pero la autorización de verdad se hace acá: una server action se puede invocar desde afuera.
 */
export async function usuarioActual() {
  const valor = cookies().get(COOKIE_SESION)?.value;
  const sesion = await leerSesion(valor);
  return sesion?.usuario || null;
}

/** Usuario del panel { usuario, nombre, maestro, pantallas } o null. */
export async function usuarioPanel() {
  return usuarioDeSesion(await usuarioActual());
}

/** Usuario del panel, o manda al login. Llamar como PRIMERA línea de cada acción del panel. */
export async function exigirAdmin() {
  const u = await usuarioPanel();
  if (!u) redirect('/login');
  return u.nombre;
}

/** Como exigirAdmin, pero además tiene que tener permiso para esa pantalla o función. */
export async function exigirPermiso(clave) {
  const u = await usuarioPanel();
  if (!u) redirect('/login');
  if (!puede(u, clave)) redirect('/admin');
  return u;
}

/** Sólo el maestro. */
export async function exigirMaestro() {
  const u = await usuarioPanel();
  if (!u) redirect('/login');
  if (!u.maestro) redirect('/admin');
  return u;
}

/** Igual que exigirAdmin pero alcanza con estar identificado (vendedor o admin). */
export async function exigirSesion() {
  const usuario = await usuarioActual();
  if (!usuario) redirect('/login');
  return usuario;
}
