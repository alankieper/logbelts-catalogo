import { db, usandoDB } from './db';

/**
 * Registro de eventos (búsquedas, consultas, pedidos) y lectura para el panel
 * de métricas. Si la tabla cat_eventos todavía no existe (falta la migración 0006)
 * o no hay DB, todo devuelve vacío sin romper el sitio.
 */

const TIPOS = new Set(['busqueda', 'consulta', 'lista_add', 'lista_envio', 'ver', 'favorito', 'maquina', 'asistente', 'placa']);

export async function registrar(ev) {
  if (!usandoDB || !ev || !TIPOS.has(ev.tipo)) return;
  try {
    const fila = {
      tipo: ev.tipo,
      q: ev.q ? String(ev.q).slice(0, 160) : null,
      codigo: ev.codigo ? String(ev.codigo).slice(0, 20) : null,
      n: Number.isFinite(ev.n) ? Math.trunc(ev.n) : null,
      meta: ev.meta && typeof ev.meta === 'object' ? ev.meta : null,
      visitante_id: ev.visitanteId || null,
    };
    await db.from('cat_eventos').insert(fila);
  } catch {
    /* silencioso: nunca frenar la navegación por un evento */
  }
}

/** Guarda una visita y devuelve su id (para los latidos del mapa en vivo), o null. */
export async function registrarVisita(v) {
  if (!usandoDB || !v) return null;
  const fila = {
    ip_hash: v.ip_hash || null,
    pais: v.pais || null,
    ciudad: v.ciudad ? String(v.ciudad).slice(0, 80) : null,
    region: v.region || null,
    path: v.path ? String(v.path).slice(0, 120) : null,
    ref: v.ref ? String(v.ref).slice(0, 80) : null,
    visitante_id: v.visitanteId || null,
  };
  const extra = { lat: v.lat ?? null, lon: v.lon ?? null, dispositivo: v.dispositivo || null, ultimo: new Date().toISOString() };
  try {
    let r = await db.from('cat_visitas').insert({ ...fila, ...extra }).select('id').single();
    // sin la migración 0016 (columnas nuevas) se guarda igual, sin coordenadas
    if (r.error) r = await db.from('cat_visitas').insert(fila).select('id').single();
    return r.data?.id ?? null;
  } catch {
    return null;
  }
}

/** "Sigo en la página": actualiza la hora del último latido de esa visita. */
export async function latidoVisita(id) {
  if (!usandoDB || !Number.isFinite(id) || id <= 0) return;
  try {
    await db.from('cat_visitas').update({ ultimo: new Date().toISOString() }).eq('id', id);
  } catch {
    /* silencioso */
  }
}

/** Visitas con latido en los últimos `minutos`: la gente que está en la web ahora. */
export async function leerEnVivo(minutos = 3) {
  if (!usandoDB) return [];
  const desde = new Date(Date.now() - minutos * 60000).toISOString();
  try {
    const { data, error } = await db
      .from('cat_visitas')
      .select('id,ip_hash,ciudad,region,pais,lat,lon,dispositivo,path,creado,ultimo')
      .gte('ultimo', desde)
      .order('ultimo', { ascending: false })
      .limit(300);
    if (error) throw error;
    return data || [];
  } catch {
    return [];
  }
}

/**
 * Lee todas las filas de una consulta (PostgREST entrega de a 1000). Pide la primera página con el
 * total y las demás juntas, en paralelo: antes eran viajes uno detrás del otro a la base.
 * `armar(desde, hasta, opciones)` devuelve la consulta ya ordenada; `tope` limita cuántas filas se leen.
 */
async function leerEnPaginas(armar, tope) {
  const PAGINA = 1000;
  const primera = await armar(0, PAGINA - 1, { count: 'exact' });
  if (primera.error) throw primera.error;
  let todos = primera.data || [];
  const total = Math.min(primera.count ?? todos.length, tope);
  if (todos.length === PAGINA && total > PAGINA) {
    const desdes = [];
    for (let d = PAGINA; d < total; d += PAGINA) desdes.push(d);
    const resto = await Promise.all(desdes.map((d) => armar(d, d + PAGINA - 1)));
    for (const r of resto) {
      if (r.error) throw r.error;
      todos = todos.concat(r.data || []);
    }
  }
  return todos;
}

async function leerTabla(tabla, dias, cols, corrimiento = 0) {
  if (!usandoDB) return [];
  const desde = new Date(Date.now() - (dias + corrimiento) * 86400000).toISOString();
  const hasta = new Date(Date.now() - corrimiento * 86400000).toISOString();
  try {
    return await leerEnPaginas(
      (d, h, opc) => db.from(tabla).select(cols, opc).gte('creado', desde).lt('creado', hasta).order('creado', { ascending: false }).range(d, h),
      40000
    );
  } catch {
    return [];
  }
}

/** Visitas de los últimos `dias` días. */
export async function leerVisitas(dias = 30) {
  const cols = 'id,ip_hash,pais,ciudad,region,ref,visitante_id,creado';
  const nuevas = await leerTabla('cat_visitas', dias, cols + ',lat,lon,dispositivo');
  // sin la migración 0016 la consulta con columnas nuevas falla y vuelve vacía: se reintenta sin ellas
  return nuevas.length ? nuevas : leerTabla('cat_visitas', dias, cols);
}

/** Visitas y eventos del período ANTERIOR del mismo largo (para comparar: ¿subió o bajó?). */
export async function leerPeriodoAnterior(dias = 30) {
  const [visitas, eventos] = await Promise.all([
    leerTabla('cat_visitas', dias, 'id,ip_hash,creado', dias),
    leerTabla('cat_eventos', dias, 'tipo,n,creado', dias),
  ]);
  return { visitas, eventos };
}

/** Trae los eventos de los últimos `dias` días (máx 20000). */
export async function leerEventos(dias = 30) {
  if (!usandoDB) return [];
  const desde = new Date(Date.now() - dias * 86400000).toISOString();
  try {
    return await leerEnPaginas(
      (d, h, opc) =>
        db.from('cat_eventos').select('tipo,q,codigo,n,meta,visitante_id,creado', opc).gte('creado', desde).order('creado', { ascending: false }).range(d, h),
      20000
    );
  } catch {
    return [];
  }
}

/** Todos los eventos de un visitante puntual (para ver qué buscó/vio). */
export async function leerEventosDeVisitante(visitanteId, limite = 500) {
  if (!usandoDB || !visitanteId) return [];
  try {
    const { data, error } = await db
      .from('cat_eventos')
      .select('tipo,q,codigo,n,meta,creado')
      .eq('visitante_id', visitanteId)
      .order('creado', { ascending: false })
      .limit(limite);
    if (error) throw error;
    return data || [];
  } catch {
    return [];
  }
}

/** Última actividad (de cualquier tipo) de cada visitante que alguna vez hizo algo, sin límite de días. */
export async function leerUltimaActividadPorVisitante(limite = 8000) {
  if (!usandoDB) return new Map();
  try {
    const { data, error } = await db
      .from('cat_eventos')
      .select('visitante_id, creado')
      .not('visitante_id', 'is', null)
      .order('creado', { ascending: false })
      .limit(limite);
    if (error) throw error;
    const m = new Map();
    for (const row of data || []) {
      if (!m.has(row.visitante_id)) m.set(row.visitante_id, row.creado);
    }
    return m;
  } catch {
    return new Map();
  }
}

/** Días (sesiones) en que entró un visitante puntual, para ver "entró el 2/7, 5/7...". */
export async function leerVisitasDeVisitante(visitanteId, limite = 500) {
  if (!usandoDB || !visitanteId) return [];
  try {
    const { data, error } = await db
      .from('cat_visitas')
      .select('creado')
      .eq('visitante_id', visitanteId)
      .order('creado', { ascending: false })
      .limit(limite);
    if (error) throw error;
    return data || [];
  } catch {
    return [];
  }
}

/** Cuántas filas de estadísticas hay acumuladas (para mostrar antes de reiniciar). */
export async function contarEstadisticas() {
  if (!usandoDB) return { eventos: 0, visitas: 0 };
  const contar = async (tabla) => {
    try {
      const { count, error } = await db.from(tabla).select('id', { count: 'exact', head: true });
      if (error) throw error;
      return count || 0;
    } catch {
      return 0;
    }
  };
  const [eventos, visitas] = await Promise.all([contar('cat_eventos'), contar('cat_visitas')]);
  return { eventos, visitas };
}

/**
 * Reinicia las estadísticas: borra TODOS los eventos (búsquedas, productos vistos, consultas,
 * listas, asistente) y TODAS las visitas (personas, país, ciudad, origen).
 * No toca productos, clientes registrados, contactos, pedidos, vendedores ni distribuidores.
 */
export async function reiniciarEstadisticas() {
  if (!usandoDB) return { ok: false, error: 'No disponible sin base de datos.' };
  const antes = await contarEstadisticas();
  for (const tabla of ['cat_eventos', 'cat_visitas']) {
    const { error } = await db.from(tabla).delete().gte('id', 0);
    if (error) return { ok: false, error: `No se pudo borrar ${tabla}: ${error.message}` };
  }
  return { ok: true, borrados: antes };
}
