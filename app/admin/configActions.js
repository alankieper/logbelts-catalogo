'use server';
import { exigirAdmin, exigirPermiso, exigirMaestro } from '../../lib/sesionServidor';

import { revalidatePath } from 'next/cache';
import { refrescarCatalogo } from '../../lib/revalidar';
import { redirect } from 'next/navigation';
import { setGateClientes } from '../../lib/config';
import { reiniciarEstadisticas } from '../../lib/eventos';
import { guardarAjustes } from '../../lib/ajustes';
import { MODOS } from '../../lib/temporada';

export async function cambiarGateClientes(formData) {
  await exigirPermiso('ajustes');
  const activo = formData.get('activo') === '1';
  const d = (formData.get('d') || '30').toString();
  const r = await setGateClientes(activo);
  revalidatePath('/admin/ajustes');
  redirect(`/admin/ajustes?${r.ok ? 'ok=1' : 'errGate=1'}`);
}

// Reinicia las estadísticas (eventos y visitas). Exige escribir REINICIAR para evitar accidentes.
export async function reiniciarEstadisticasAccion(formData) {
  await exigirPermiso('metricas-reiniciar');
  const d = (formData.get('d') || '30').toString();
  const volver = (q) => redirect(`/admin/metricas?d=${encodeURIComponent(d)}&${q}#reiniciar`);
  if ((formData.get('confirmacion') || '').toString().trim() !== 'REINICIAR') volver('reinicio=confirmar');
  const r = await reiniciarEstadisticas();
  if (!r.ok) volver(`reinicio=error&msg=${encodeURIComponent(r.error)}`);
  await guardarAjustes({ estadisticasDesde: new Date().toISOString() });
  revalidatePath('/admin/metricas');
  volver('reinicio=ok');
}

// Cambia la temporada que tiene protagonismo en la web (o la deja automática por fecha).
export async function cambiarMostrarOem(formData) {
  await exigirAdmin();
  const r = await guardarAjustes({ mostrarOem: formData.get('mostrar') === '1' });
  refrescarCatalogo();
  redirect(r.ok ? '/admin/oem?vis=1' : `/admin/oem?err=${encodeURIComponent(r.error)}`);
}

export async function guardarTemporada(formData) {
  await exigirAdmin();
  const modo = (formData.get('modo') || 'auto').toString();
  if (!MODOS.some((m) => m.id === modo)) redirect('/admin/temporada?err=1');
  const r = await guardarAjustes({ temporada: modo });
  refrescarCatalogo();
  redirect(r.ok ? '/admin/temporada?ok=1' : `/admin/temporada?err=${encodeURIComponent(r.error)}`);
}

// "Material para tu comercio" en la web pública: sólo el maestro lo prende o apaga.
export async function cambiarMostrarMaterial(formData) {
  await exigirMaestro();
  const r = await guardarAjustes({ mostrarMaterial: formData.get('mostrar') === '1' });
  refrescarCatalogo();
  revalidatePath('/admin/ajustes');
  redirect(r.ok ? '/admin/ajustes?ok=1' : '/admin/ajustes?errGate=1');
}

// Protección de las fotos de la web contra descarga (clic derecho, arrastrar, mantener apretado).
export async function cambiarProtegerFotos(formData) {
  await exigirPermiso('ajustes');
  const r = await guardarAjustes({ protegerFotos: formData.get('activo') === '1' });
  revalidatePath('/admin/ajustes');
  redirect(r.ok ? '/admin/ajustes?ok=1' : '/admin/ajustes?errGate=1');
}
