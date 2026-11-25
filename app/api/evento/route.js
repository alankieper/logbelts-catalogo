import { registrar } from '../../../lib/eventos';
import { COOKIE_SESION, leerSesion } from '../../../lib/sesion';
import { esAdmin } from '../../../lib/admins';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    // lo que hace la gente del panel (probar búsquedas, mirar productos) no entra en las métricas
    const s = await leerSesion(req.cookies.get(COOKIE_SESION)?.value);
    if (s && esAdmin(s.usuario)) return new Response(null, { status: 204 });
    const body = await req.json().catch(() => null);
    const visitanteId = req.cookies.get('lb_visitante')?.value || null;
    if (body && body.tipo) await registrar({ ...body, visitanteId });
  } catch {
    /* nada */
  }
  return new Response(null, { status: 204 });
}
