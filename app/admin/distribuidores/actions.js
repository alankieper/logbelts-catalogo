'use server';
import { exigirAdmin } from '../../../lib/sesionServidor';

import { revalidatePath } from 'next/cache';
import { refrescarCatalogo } from '../../../lib/revalidar';
import { redirect } from 'next/navigation';
import * as XLSX from 'xlsx';
import { borrarDistribuidor, guardarDistribuidor } from '../../../lib/distribuidores';
import { coordsDeDireccion } from '../../../lib/geoCiudad';

// Busca el lugar en el mapa por la dirección; si no lo encuentra, deja el que tenía.
async function ubicar(datos) {
  const c = await coordsDeDireccion(datos.direccion, datos.localidad, datos.provincia);
  return c ? { ...datos, lat: c[1], lng: c[0] } : datos;
}

export async function guardarDistribuidorAction(formData) {
  await exigirAdmin();
  const r = await guardarDistribuidor(await ubicar({
    id: formData.get('id') || null,
    nombre: formData.get('nombre'),
    direccion: formData.get('direccion'),
    localidad: formData.get('localidad'),
    provincia: formData.get('provincia'),
    telefono: formData.get('telefono'),
    whatsapp: formData.get('whatsapp'),
    lat: formData.get('lat'),
    lng: formData.get('lng'),
    orden: formData.get('orden'),
    publico: formData.get('publico') === 'on',
  }));
  revalidatePath('/admin/distribuidores');
  refrescarCatalogo();
  redirect(`/admin/distribuidores?${r.ok ? 'ok=1' : `err=${encodeURIComponent(r.error || '1')}`}`);
}

export async function borrarDistribuidorAction(formData) {
  await exigirAdmin();
  await borrarDistribuidor(formData.get('id'));
  revalidatePath('/admin/distribuidores');
  refrescarCatalogo();
  redirect('/admin/distribuidores?ok=1');
}

// Carga masiva: una fila por comercio. Acepta los encabezados con o sin tilde / mayúsculas.
export async function importarDistribuidoresAction(formData) {
  await exigirAdmin();
  const archivo = formData.get('archivo');
  if (!archivo || typeof archivo.arrayBuffer !== 'function') redirect('/admin/distribuidores?err=' + encodeURIComponent('Elegí un archivo.'));
  let filas = [];
  try {
    const wb = XLSX.read(Buffer.from(await archivo.arrayBuffer()), { type: 'buffer' });
    filas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  } catch {
    redirect('/admin/distribuidores?err=' + encodeURIComponent('No se pudo leer el archivo. ¿Es un Excel?'));
  }
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  const campo = (fila, ...nombres) => {
    for (const [k, v] of Object.entries(fila)) if (nombres.includes(norm(k))) return String(v).trim();
    return '';
  };
  let cargados = 0;
  let sinUbicar = 0;
  for (const fila of filas.slice(0, 1000)) {
    const datos = {
      nombre: campo(fila, 'nombre', 'comercio', 'razonsocial', 'negocio'),
      direccion: campo(fila, 'direccion', 'domicilio', 'calle'),
      localidad: campo(fila, 'localidad', 'ciudad', 'partido'),
      provincia: campo(fila, 'provincia'),
      telefono: campo(fila, 'telefono', 'tel'),
      whatsapp: campo(fila, 'whatsapp', 'celular', 'wsp'),
      publico: true,
      orden: 0,
    };
    if (!datos.nombre) continue;
    const ubicado = await ubicar(datos);
    if (ubicado.lat == null) sinUbicar++;
    const r = await guardarDistribuidor(ubicado);
    if (r.ok) cargados++;
  }
  revalidatePath('/admin/distribuidores');
  refrescarCatalogo();
  redirect(`/admin/distribuidores?importados=${cargados}&sinUbicar=${sinUbicar}`);
}
