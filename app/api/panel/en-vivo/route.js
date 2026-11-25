import { leerEnVivo } from '../../../../lib/eventos';
import { usuarioPanel } from '../../../../lib/sesionServidor';
import { puede } from '../../../../lib/usuariosAdmin';
import { coordsDeCiudad, PROVINCIA_POR_CODIGO } from '../../../../lib/geoCiudad';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Quién está en la web AHORA (latido en los últimos 3 minutos), agrupado por persona. Sólo para el panel.
export async function GET() {
  const u = await usuarioPanel();
  if (!u || !puede(u, 'metricas-envivo')) return Response.json({ error: 'sin permiso' }, { status: 403 });

  const filas = await leerEnVivo(3);
  const porPersona = new Map();
  for (const f of filas) {
    const k = f.ip_hash || f.id;
    if (!porPersona.has(k)) porPersona.set(k, f); // la más reciente (vienen ordenadas)
  }
  const personas = await Promise.all(
    [...porPersona.values()].map(async (f) => {
      const provincia = f.pais === 'AR' ? PROVINCIA_POR_CODIGO[f.region] || null : null;
      let coord = Number.isFinite(f.lat) && Number.isFinite(f.lon) ? [f.lon, f.lat] : null;
      if (!coord && f.pais === 'AR' && f.ciudad) coord = await coordsDeCiudad(f.ciudad, provincia);
      return {
        ciudad: f.ciudad || 'Ciudad desconocida',
        provincia,
        pais: f.pais,
        coord,
        dispositivo: f.dispositivo || null,
        pagina: f.path || null,
        desde: f.creado,
      };
    })
  );
  return Response.json({ personas, hora: new Date().toISOString() }, { headers: { 'Cache-Control': 'no-store' } });
}
