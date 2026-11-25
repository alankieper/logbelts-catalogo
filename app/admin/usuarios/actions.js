'use server';
import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { exigirMaestro } from '../../../lib/sesionServidor';
import { guardarUsuario, borrarUsuario } from '../../../lib/usuariosAdmin';
import { PANTALLAS, EXTRAS } from '../menuDatos';

const VALIDAS = new Set([...PANTALLAS.map((p) => p.clave), ...EXTRAS.map((e) => e.clave)]);
const volver = (q) => redirect(`/admin/usuarios?${q}`);

/** Contraseña fácil de dictar por teléfono: tres palabras cortas + dos números. */
function claveNueva() {
  const P = ['sierra', 'cadena', 'piston', 'motor', 'bujia', 'filtro', 'polea', 'correa', 'cuchilla', 'tanque', 'resorte', 'tornillo', 'cabezal', 'manija', 'pinon', 'arranque'];
  const r = (n) => crypto.randomInt(n);
  return `${P[r(P.length)]}-${P[r(P.length)]}-${10 + r(90)}`;
}

export async function guardarLlaves(formData) {
  await exigirMaestro();
  const id = String(formData.get('id') || '');
  const pantallas = formData.getAll('llave').map(String).filter((k) => VALIDAS.has(k));
  const r = await guardarUsuario({
    id,
    nombre: formData.get('nombre') ?? undefined,
    usuario: formData.get('usuario') ?? undefined,
    pantallas,
    activo: formData.get('activo') === 'on',
  });
  revalidatePath('/admin/usuarios');
  volver(r.ok ? `ok=${encodeURIComponent(id)}` : `err=${encodeURIComponent(r.error)}`);
}

// Genera una contraseña nueva y la devuelve UNA vez (no viaja en la dirección ni queda guardada a la vista).
export async function nuevaClave(_previo, formData) {
  await exigirMaestro();
  const id = String(formData.get('id') || '');
  const clave = claveNueva();
  const r = await guardarUsuario({ id, clave });
  return r.ok ? { clave } : { error: r.error };
}

// El maestro elige su propia contraseña.
export async function miClave(formData) {
  const yo = await exigirMaestro();
  const clave = String(formData.get('clave') || '');
  if (clave !== String(formData.get('repetir') || '')) volver('err=' + encodeURIComponent('Las dos contraseñas no son iguales.'));
  if (!yo.id) volver('err=' + encodeURIComponent('Falta crear la tabla de usuarios.'));
  const r = await guardarUsuario({ id: yo.id, clave });
  volver(r.ok ? 'mia=1' : `err=${encodeURIComponent(r.error)}`);
}

export async function agregarUsuario(formData) {
  await exigirMaestro();
  const { BASICAS } = await import('../menuDatos');
  const r = await guardarUsuario({
    nombre: formData.get('nombre'),
    usuario: formData.get('usuario') || formData.get('nombre'),
    pantallas: BASICAS,
    activo: true,
  });
  revalidatePath('/admin/usuarios');
  volver(r.ok ? 'nuevo=1' : `err=${encodeURIComponent(r.error)}`);
}

export async function quitarUsuario(formData) {
  await exigirMaestro();
  await borrarUsuario(String(formData.get('id') || ''));
  revalidatePath('/admin/usuarios');
  volver('borrado=1');
}
