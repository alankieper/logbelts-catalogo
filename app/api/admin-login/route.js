import { NextResponse } from 'next/server';
import { verificarIngreso } from '../../../lib/usuariosAdmin';
import { COOKIE_PANEL } from '../../../lib/admins';
import { crearSesion, opcionesCookie, COOKIE_SESION, COOKIE_NOMBRE, DURACION_SEGUNDOS } from '../../../lib/sesion';
import { esperaAntiFuerzaBruta, olvidarIntentos } from '../../../lib/intentosLogin';

export const runtime = 'nodejs';

// Entrar al panel con usuario + contraseña (tabla admin_usuarios).
export async function POST(request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'sin-ip';
  const espera = esperaAntiFuerzaBruta(ip);
  if (espera > 0) {
    return NextResponse.json(
      { ok: false, error: `Demasiados intentos. Probá de nuevo en ${Math.ceil(espera / 1000)} segundos.` },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const u = await verificarIngreso(body.usuario, body.password);
  if (!u) {
    esperaAntiFuerzaBruta(ip, true); // cuenta el intento fallido
    return NextResponse.json({ ok: false, error: 'Usuario o contraseña incorrectos.' }, { status: 401 });
  }

  olvidarIntentos(ip);
  const sesion = await crearSesion(`adm:${u.usuario}`);
  if (!sesion) {
    return NextResponse.json({ ok: false, error: 'Falta configurar el secreto de sesión en el servidor.' }, { status: 500 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(COOKIE_SESION, sesion, opcionesCookie());
  // sólo para mostrar en pantalla; no autorizan nada
  const vis = { path: '/', maxAge: DURACION_SEGUNDOS, sameSite: 'lax' };
  response.cookies.set(COOKIE_NOMBRE, u.nombre, vis);
  response.cookies.set(COOKIE_PANEL, '1', vis);
  return response;
}
