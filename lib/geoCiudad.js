import { CIUDADES_AR, normalizarCiudad } from '../app/admin/metricas/mapaArgentina';

/**
 * Coordenadas de una ciudad argentina, para ubicar en el mapa las visitas que no trajeron
 * coordenadas (las viejas, de antes de guardarlas) y las direcciones de los distribuidores.
 * Primero la tabla propia; si no está, la API oficial de datos del Estado (georef, datos.gob.ar),
 * guardada un mes en la caché de Next para no consultarla de nuevo.
 */

// Código de provincia que manda Vercel (ISO 3166-2:AR) -> nombre como en el mapa.
export const PROVINCIA_POR_CODIGO = {
  A: 'Salta', B: 'Buenos Aires', C: 'CABA', D: 'San Luis', E: 'Entre Ríos', F: 'La Rioja', G: 'Santiago del Estero',
  H: 'Chaco', J: 'San Juan', K: 'Catamarca', L: 'La Pampa', M: 'Mendoza', N: 'Misiones', P: 'Formosa', Q: 'Neuquén',
  R: 'Río Negro', S: 'Santa Fe', T: 'Tucumán', U: 'Chubut', V: 'Tierra del Fuego', W: 'Corrientes', X: 'Córdoba',
  Y: 'Jujuy', Z: 'Santa Cruz',
};

const GEOREF = 'https://apis.datos.gob.ar/georef/api';
const memoria = new Map();

async function georef(ruta, params) {
  const q = new URLSearchParams({ ...params, max: '1', aplanar: 'true', campos: 'basico' });
  try {
    const r = await fetch(`${GEOREF}/${ruta}?${q}`, { next: { revalidate: 60 * 60 * 24 * 30 }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const j = await r.json();
    const f = (j.localidades || j.direcciones || j.localidades_censales || [])[0];
    const lat = f?.centroide_lat ?? f?.ubicacion_lat;
    const lon = f?.centroide_lon ?? f?.ubicacion_lon;
    return Number.isFinite(lat) && Number.isFinite(lon) ? [lon, lat] : null;
  } catch {
    return null;
  }
}

/** [lon, lat] de una ciudad argentina, o null. `provincia` ayuda a no confundir homónimas. */
export async function coordsDeCiudad(ciudad, provincia) {
  const n = normalizarCiudad(ciudad);
  if (!n) return null;
  if (CIUDADES_AR[n]) return CIUDADES_AR[n];
  const clave = `${n}|${provincia || ''}`;
  if (memoria.has(clave)) return memoria.get(clave);
  const params = { nombre: ciudad };
  if (provincia) params.provincia = provincia === 'CABA' ? 'Ciudad Autónoma de Buenos Aires' : provincia;
  const c = (await georef('localidades', params)) || (provincia ? await georef('localidades', { nombre: ciudad }) : null);
  memoria.set(clave, c);
  return c;
}

/** [lon, lat] de una dirección ("Av. Rivadavia 1234", localidad, provincia), o de su localidad si no se encuentra. */
export async function coordsDeDireccion(direccion, localidad, provincia) {
  if (direccion) {
    const params = { direccion };
    if (localidad) params.localidad = localidad;
    if (provincia) params.provincia = provincia === 'CABA' ? 'Ciudad Autónoma de Buenos Aires' : provincia;
    const c = await georef('direcciones', params);
    if (c) return c;
  }
  return localidad ? coordsDeCiudad(localidad, provincia) : null;
}
