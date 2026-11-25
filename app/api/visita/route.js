import crypto from 'crypto';
import { registrarVisita, latidoVisita } from '../../../lib/eventos';
import { COOKIE_SESION, leerSesion } from '../../../lib/sesion';
import { esAdmin } from '../../../lib/admins';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const num = (s) => {
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
};

function dispositivoDe(ua = '') {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return 'tablet';
  if (/Mobi|iPhone|Android|IEMobile|Opera Mini/i.test(ua)) return 'celular';
  return ua ? 'computadora' : null;
}

/** Quien está con sesión del panel (Alan, el dueño, los vendedores) no cuenta como visita. */
async function esDelPanel(req) {
  const s = await leerSesion(req.cookies.get(COOKIE_SESION)?.value);
  return !!(s && esAdmin(s.usuario));
}

// POST {path, ref}  -> registra la visita y devuelve { id } para los latidos.
// POST {latido: id} -> "sigo acá" (lo manda la página cada minuto mientras está abierta): alimenta el mapa en vivo.
export async function POST(req) {
  try {
    if (await esDelPanel(req)) return Response.json({ id: null });
    const body = await req.json().catch(() => ({}));

    if (body && body.latido) {
      await latidoVisita(Number(body.latido));
      return new Response(null, { status: 204 });
    }

    const h = req.headers;
    const ipRaw =
      (h.get('x-forwarded-for') || '').split(',')[0].trim() ||
      h.get('x-real-ip') ||
      h.get('cf-connecting-ip') ||
      '';
    const salt = process.env.VISITA_SALT || 'logbelts-catalogo';
    const ip_hash = ipRaw
      ? crypto.createHash('sha256').update(ipRaw + salt).digest('hex').slice(0, 24)
      : null;

    const pais = h.get('x-vercel-ip-country') || null;
    let ciudad = h.get('x-vercel-ip-city') || null;
    try { if (ciudad) ciudad = decodeURIComponent(ciudad); } catch {}
    const region = h.get('x-vercel-ip-country-region') || null;
    // Coordenadas aproximadas de la ciudad (las da Vercel a partir de la IP): ubican el punto en el mapa.
    const lat = num(h.get('x-vercel-ip-latitude'));
    const lon = num(h.get('x-vercel-ip-longitude'));

    const path = (body && body.path) || null;
    let ref = null;
    try {
      if (body && body.ref) {
        const host = new URL(body.ref).hostname.replace(/^www\./, '');
        const propio = (h.get('host') || '').replace(/^www\./, '').split(':')[0];
        // sólo si viene de OTRO sitio (antes se contaba la propia web como "de dónde llegaron")
        if (host && host !== propio && !/logbelts(-web|-catalogo)?\.(vercel\.app|com|com\.ar)$/i.test(host)) ref = host;
      }
    } catch {}

    const visitanteId = req.cookies.get('lb_visitante')?.value || null;
    const id = await registrarVisita({
      ip_hash, pais, ciudad, region, path, ref, visitanteId, lat, lon,
      dispositivo: dispositivoDe(h.get('user-agent') || ''),
    });
    return Response.json({ id });
  } catch {
    return Response.json({ id: null });
  }
}
