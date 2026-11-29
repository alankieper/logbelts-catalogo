// Guarda la foto elegida para el producto actual.
// Pestaña "Página web"      -> Descargas/Fotos del catálogo/Página web/...
// Pestaña "Catálogo físico" -> Descargas/Fotos del catálogo/Catálogo físico/...
// Pestaña "Próxima llegada" -> Descargas/Fotos del catálogo/Próxima llegada/...
const MIN_LADO_OK = 600;
// Todo queda en Descargas/Fotos del catálogo/<pestaña>/<Familia>/<Subcategoría>/<codigo>.jpg
const RAIZ = 'Fotos del catálogo';
const MODOS = {
  web: { lista: 'lista.json', carpeta: `${RAIZ}/Página web`, pref: '', orden: 'vistos' },
  fisico: { lista: 'lista-fisico.json', carpeta: `${RAIZ}/Catálogo físico`, pref: 'f_', orden: 'peor' },
  llegada: { lista: 'lista-llegada.json', carpeta: `${RAIZ}/Próxima llegada`, pref: 'l_', orden: 'codigo' },
};
// Catálogos propios (cargados desde un Excel en el panel): viven en chrome.storage, con su lista adentro.
async function cargarPropios() {
  const { catalogos } = await chrome.storage.local.get({ catalogos: [] });
  for (const k of Object.keys(MODOS)) if (MODOS[k].propio) delete MODOS[k];
  for (const c of catalogos) MODOS[c.id] = { lista: null, carpeta: `${RAIZ}/${nombreCarpeta(c.nombre) || 'Catálogo'}`, pref: c.id + '_', orden: 'peor', propio: true };
}
// Nombre de carpeta prolijo y válido en Mac y Windows ("CILINDROS COMPLETOS" → "Cilindros completos").
function nombreCarpeta(t) {
  let x = String(t || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  if (x && x === x.toUpperCase()) x = x.charAt(0) + x.slice(1).toLowerCase();
  x = x.slice(0, 60).replace(/[. -]+$/, '').replace(/^[. -]+/, '');
  return x;
}
// Familia/Subcategoría del producto. En "Próxima llegada" la subcategoría es el proveedor, así que solo va la familia.
function carpetaProducto(p, modo) {
  if (MODOS[modo]?.propio && !p.f) return '';
  const fam = nombreCarpeta(p.f) || 'Sin familia';
  const sub = modo === 'llegada' ? '' : nombreCarpeta(p.s);
  return sub && sub.toLowerCase() !== fam.toLowerCase() ? `${fam}/${sub}` : fam;
}
const clave = (modo, k) => (MODOS[modo]?.pref ?? modo + '_') + k;
const filtroDefecto = (modo) => ({ m: 'todos', f: 'todas', o: MODOS[modo]?.orden || 'peor' });

const LISTAS = {};
async function lista(modo) {
  await cargarPropios();
  if (MODOS[modo]?.propio) {
    const k = clave(modo, 'lista');
    const r = await chrome.storage.local.get({ [k]: [], [clave(modo, 'extras')]: [] });
    return r[k];
  }
  if (!LISTAS[modo]) {
    try {
      LISTAS[modo] = await (await fetch(chrome.runtime.getURL(MODOS[modo].lista))).json();
    } catch {
      LISTAS[modo] = [];
    }
  }
  // + los productos elegidos a mano con la lupa del panel
  const k = clave(modo, 'extras');
  const { [k]: extras } = await chrome.storage.local.get({ [k]: [] });
  const base = LISTAS[modo];
  return [...base, ...extras.filter((x) => !base.some((b) => b.c === x.c))];
}

async function estado() {
  await cargarPropios();
  const { modo: m } = await chrome.storage.local.get({ modo: 'web' });
  const modo = MODOS[m] ? m : 'web';
  const r = await chrome.storage.local.get({
    [clave(modo, 'actual')]: null,
    [clave(modo, 'hechos')]: {},
    [clave(modo, 'huellas')]: {},
    [clave(modo, 'filtro')]: filtroDefecto(modo),
  });
  return {
    modo,
    actual: r[clave(modo, 'actual')],
    hechos: r[clave(modo, 'hechos')],
    huellas: r[clave(modo, 'huellas')],
    filtro: { ...filtroDefecto(modo), ...r[clave(modo, 'filtro')], o: filtroDefecto(modo).o },
  };
}

function configurar() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}
chrome.runtime.onInstalled.addListener(async () => {
  configurar();
  // Las páginas que ya estaban abiertas reciben la versión nueva sin tener que recargarlas.
  chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] }).then((tabs) => {
    for (const t of tabs) chrome.scripting?.executeScript({ target: { tabId: t.id }, files: ['content.js'] }).catch(() => {});
  });
  const { carpetaUnica } = await chrome.storage.local.get({ carpetaUnica: false });
  if (!carpetaUnica) await chrome.storage.local.set({ carpetaUnica: true, destino: 'pc' });
  chrome.contextMenus.removeAll(() =>
    chrome.contextMenus.create({
      id: 'guardar-foto',
      title: 'Guardar foto para el producto actual',
      contexts: ['image'],
    }),
  );
});
chrome.runtime.onStartup.addListener(configurar);

// ---------- orden y filtro (igual que en panel.js) ----------
const SEVERIDAD = { manual: -1, sin_foto: 0, muy_baja: 1, baja: 2, regular: 3, falta: 0, equivocada: 1, provisoria: 2, mejorar: 3, referencia: 1 };
const sev = (p) => SEVERIDAD[p.m] ?? 9;
function ordenar(l, o) {
  const c = l.slice();
  if (o === 'codigo') c.sort((a, b) => a.c.localeCompare(b.c));
  else if (o === 'peor') c.sort((a, b) => sev(a) - sev(b) || a.c.localeCompare(b.c));
  else c.sort((a, b) => (b.v || 0) - (a.v || 0) || sev(a) - sev(b) || a.c.localeCompare(b.c));
  return c;
}
// los elegidos a mano con la lupa se muestran siempre, sin importar el filtro
const coincide = (p, f) => p.m === 'manual' || ((f.m === 'todos' || p.m === f.m) && (f.f === 'todas' || p.f === f.f));

function siguientePendiente(todos, desde, hechos, filtro) {
  const l = ordenar(todos.filter((p) => coincide(p, filtro)), filtro.o);
  const i = l.findIndex((p) => p.c === desde);
  for (let k = 1; k <= l.length; k++) {
    const p = l[(i + k) % l.length];
    if (!hechos[p.c]) return p;
  }
  return null;
}

// ---------- bajar y medir imágenes ----------
// Versiones en tamaño original de URLs conocidas (Amazon, Mercado Libre, WordPress, Shopify).
function variantes(url) {
  const v = [];
  if (/media-amazon\.com|ssl-images-amazon\.com/.test(url)) v.push(url.replace(/\._[^/]+?_\.(jpe?g|png|webp)/i, '.$1'));
  if (/mlstatic\.com/.test(url)) v.push(url.replace(/-[A-Z]\.(jpe?g|png|webp)(\?.*)?$/i, '-F.$1'));
  v.push(url.replace(/-\d{2,4}x\d{2,4}(\.(jpe?g|png|webp))(\?.*)?$/i, '$1'));
  v.push(url.replace(/_\d{2,4}x\d{0,4}(\.(jpe?g|png|webp))/i, '$1'));
  v.push(url);
  return v;
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' };
function extDe(tipo, url) {
  if (EXT[tipo]) return EXT[tipo];
  const m = url.match(/\.(jpe?g|png|webp|avif|gif)(\?|#|$)/i);
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
}

async function probarSinCache(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const tipo = (res.headers.get('content-type') || blob.type || '').split(';')[0].trim();
    if (!tipo.startsWith('image/') || blob.size < 1500) return null;
    let ancho = 0;
    let alto = 0;
    try {
      const bmp = await createImageBitmap(blob);
      ancho = bmp.width;
      alto = bmp.height;
      bmp.close();
    } catch {}
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    const huella = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const nitidez = await medirNitidez(blob).catch(() => null);
    return { url, ext: extDe(tipo, url), ancho, alto, bytes: blob.size, huella, nitidez };
  } catch {
    return null;
  }
}

// Nitidez: cuánto cambia el tono entre píxeles vecinos (varianza del laplaciano), sólo sobre el producto
// (se ignora el fondo blanco). Una foto agrandada o movida da un número bajo.
async function medirNitidez(blob) {
  const bmp = await createImageBitmap(blob);
  const esc = Math.min(1, 600 / Math.max(bmp.width, bmp.height));
  const w = Math.max(8, Math.round(bmp.width * esc));
  const h = Math.max(8, Math.round(bmp.height * esc));
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  let n = 0;
  let suma = 0;
  let suma2 = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (g[i] > 242 && g[i - 1] > 242 && g[i + 1] > 242 && g[i - w] > 242 && g[i + w] > 242) continue;
      const l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
      n++;
      suma += l;
      suma2 += l * l;
    }
  if (n < 500) return null; // casi todo blanco: no se puede medir
  const media = suma / n;
  return Math.round(suma2 / n - media * media);
}
const LIMITE_BORROSA = 90; // calibrado con fotos del catálogo: nítidas 144+, agrandadas o movidas 6-121
const esBorrosa = (m) => m?.nitidez != null && m.nitidez < LIMITE_BORROSA;

const CACHE = new Map();
async function probar(url) {
  if (CACHE.has(url)) return CACHE.get(url);
  const r = await probarSinCache(url);
  CACHE.set(url, r);
  if (CACHE.size > 300) CACHE.delete(CACHE.keys().next().value);
  return r;
}

async function mejorDe(candidatos) {
  const urls = [...new Set((candidatos || []).filter(Boolean).flatMap(variantes))].slice(0, 8);
  const ok = (await Promise.all(urls.map(probar))).filter(Boolean);
  if (!ok.length) return null;
  return ok.sort((a, b) => b.ancho * b.alto - a.ancho * a.alto || b.bytes - a.bytes)[0];
}

const esChica = (m) => {
  const lado = Math.max(m.ancho, m.alto);
  return lado > 0 && lado < MIN_LADO_OK;
};

// ---------- búsqueda automática del siguiente producto ----------
const SITIO = 'https://logbelts-web.vercel.app';
// Las fotos de "Próxima llegada" (llegada/...) viven dentro de la extensión: Google Lens no las puede abrir.
const fotoUrl = (foto) => (!foto || foto.startsWith('llegada/') ? null : /^https?:\/\//.test(foto) ? foto : `${SITIO}/fotos/${foto}`);

// ---------- subir a la web (bandeja "Fotos pendientes" del admin de logbelts-web) ----------
// Deja la foto como la deja el importador: cuadrada (máx. 1000px), fondo blanco, centrada con margen, JPG.
async function procesarFoto(url, maximo = 1000) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const mayor = Math.max(bmp.width, bmp.height);
  const lado = Math.min(maximo, Math.round(mayor / 0.88));
  const escala = Math.min(1, (lado * 0.88) / mayor);
  const w = Math.round(bmp.width * escala);
  const h = Math.round(bmp.height * escala);
  const lienzo = new OffscreenCanvas(lado, lado);
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, lado, lado);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, Math.round((lado - w) / 2), Math.round((lado - h) / 2), w, h);
  bmp.close();
  return { blob: await lienzo.convertToBlob({ type: 'image/jpeg', quality: 0.9 }), lado };
}

async function aDataUrl(blob) {
  const b = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(s)}`;
}

async function subirALaWeb(urlFoto, codigo, pagina, token) {
  try {
    const { blob, lado } = await procesarFoto(urlFoto);
    const fd = new FormData();
    fd.set('foto', blob, `${codigo}.jpg`);
    fd.set('codigo', codigo);
    fd.set('origen', urlFoto.startsWith('data:') ? '' : urlFoto);
    fd.set('pagina', pagina || '');
    fd.set('lado', String(lado));
    const res = await fetch(`${SITIO}/api/extension/fotos`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
    const j = await res.json().catch(() => ({}));
    if (res.status === 401) {
      await chrome.storage.local.remove('nubeToken');
      return { ok: false, error: 'La conexión con la web venció. Conectala de nuevo en el panel (Destino de las fotos).' };
    }
    if (!res.ok || !j.ok) return { ok: false, error: j.error || `La web respondió con error ${res.status}.` };
    return { ok: true, nombre: j.nombre, lado };
  } catch (err) {
    return { ok: false, error: 'No se pudo subir a la web: ' + err.message };
  }
}

async function conectarWeb(password) {
  try {
    const res = await fetch(`${SITIO}/api/extension/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.token) return { ok: false, error: j.error || `La web respondió con error ${res.status}.` };
    await chrome.storage.local.set({ nubeToken: j.token });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: 'No me pude conectar con la web: ' + err.message };
  }
}

// igual que urlBusqueda() de panel.js
function urlBusqueda(motor, q) {
  const e = encodeURIComponent(q);
  switch (motor) {
    case 'google': return `https://www.google.com/search?tbm=isch&tbs=isz:l&q=${e}`;
    case 'ml': return `https://listado.mercadolibre.com.ar/${encodeURIComponent(q.replace(/\s+/g, '-'))}`;
    case 'amazon': return `https://www.amazon.com/s?k=${e}`;
    case 'ia': return `https://www.google.com/search?udm=50&q=${e}`;
    default: return `https://www.google.com/search?q=${e}`;
  }
}

// ---------- Modo IA para "Próxima llegada" ----------
// La foto del proveedor vive dentro de la extensión (no tiene link público), así que no se puede pasar por Lens.
// Se deja preparada la consulta (foto + texto) y content.js la pega en el cuadro del Modo IA y la envía.
// Pedido para el Modo IA de Google: foto (si hay) + qué es, para qué máquina/modelo y para qué buscamos.
function textoIA(p, conFoto = !!p.foto, modo = 'llegada', buscar = '') {
  const proveedor = modo === 'llegada';
  const nombre = (p.b && p.b !== p.n ? p.b : p.n || p.b || '').trim();
  const oem = (p.o || []).filter(Boolean);
  const tipo = [p.f && p.f !== 'Otros' ? p.f : '', p.s && p.s.toLowerCase() !== String(p.f).toLowerCase() ? p.s : ''].filter(Boolean).join(' › ');
  return [
    proveedor
      ? 'Necesito identificar este repuesto y conseguir fotos buenas de él para el catálogo de una distribuidora de repuestos de motores, motosierras y máquinas de jardín.'
      : 'Necesito una foto mejor de este repuesto para la página web de una distribuidora de repuestos de motosierras, desmalezadoras y máquinas de jardín (LOGBELTS). La foto que tenemos hoy es chica o de mala calidad.',
    conFoto
      ? proveedor
        ? 'La foto adjunta es la que manda el proveedor chino: es chica y de baja calidad, usala sólo como ayuda para reconocer el producto.'
        : 'La foto adjunta es la que tenemos hoy en la página: usala para reconocer el producto exacto (forma, conectores, largo), no como modelo de calidad.'
      : '',
    conFoto ? 'IMPORTANTE: si la foto está borrosa o no se entiende, trabajá con los datos de abajo. No me pidas otra foto: respondé igual.' : '',
    'Datos del producto:',
    p.c && !proveedor ? `- Código LOGBELTS: ${p.c}` : '',
    p.prov ? `- Código del proveedor: ${p.prov}` : '',
    `- Descripción: ${nombre}`,
    buscar && buscar !== nombre ? `- También lo buscamos como: ${buscar}` : '',
    p.mk ? `- Marca o compatible con: ${p.mk}` : '',
    tipo ? `- Tipo de producto: ${tipo}` : '',
    oem.length ? `- Códigos originales (OEM): ${oem.join(', ')}` : '',
    'FUNDAMENTAL: tiene que ser para la MISMA máquina y el MISMO modelo de la descripción (marca y números de modelo). Un repuesto parecido de otro modelo no sirve.',
    '\nRespondé corto, sólo con esto:',
    '1. QUÉ ES: nombre en español y en inglés, para qué máquinas y modelos sirve, y códigos OEM o equivalentes si los hay.',
    `2. LAS 3 MEJORES FOTOS del mismo producto y modelo, ordenadas de la más parecida a la menos. MOSTRÁ CADA FOTO COMO IMAGEN en la respuesta (que se vea la foto, no sólo el nombre de la página). Para cada una: la imagen, el link, un porcentaje de coincidencia (0 a 100 %) con ${conFoto ? 'la foto adjunta y ' : ''}la descripción, y en una sola línea por qué (qué coincide y qué no: forma, conectores, agujeros, modelo, medidas).`,
    '3. Marcá con ⭐ la que recomendás usar. Si ninguna supera el 70 %, decilo claramente en vez de forzar una.',
    'Preferí fotos grandes (de 800 px o más), nítidas, con fondo blanco y sin marcas de agua. No agregues más opciones ni explicaciones largas.',
  ].filter(Boolean).join('\n');
}

async function prepararIA(p, sinFoto = false, modo = 'llegada', buscar = '') {
  let foto = null;
  // La foto se pasa ya armada (data:) para que content.js la pueda pegar en Google sin problemas de permisos.
  const origen = sinFoto ? null : p.foto?.startsWith('llegada/') ? chrome.runtime.getURL(p.foto) : fotoUrl(p.foto);
  if (origen) {
    try {
      const res = await fetch(origen);
      if (res.ok) foto = await aDataUrl(await res.blob());
    } catch {}
  }
  await chrome.storage.local.set({ iaPegar: { ts: Date.now(), texto: textoIA(p, !!foto, modo, buscar), foto, nombre: `${p.c}.jpg` } });
  return 'https://www.google.com/search?udm=50&q=';
}

// Después de guardar, abre la búsqueda del siguiente producto en la misma pestaña.
// Modo IA con foto: se abre Lens con la foto y content.js la pasa al Modo IA.
async function urlParaBuscar(prod, motor, modo) {
  await chrome.storage.local.set({ ultimoMotor: motor });
  const foto = fotoUrl(prod.foto);
  if (motor === 'ia') return prepararIA(prod, false, modo);
  return urlBusqueda(motor, prod.b);
}

async function buscarSiguiente(tabId, prod, motor, modo) {
  if (!tabId || !prod || motor === 'no') return;
  const url = await urlParaBuscar(prod, motor, modo);
  // Si la foto se guardó en una pestaña que se abrió desde la búsqueda (Google abre los resultados aparte),
  // la búsqueda siguiente va a la pestaña de trabajo y la pestaña abierta se cierra: siempre se trabaja en una sola.
  const destino = await pestanaDeTrabajo(tabId);
  // un momento para que se vea el aviso de "Guardada" antes de cambiar de página
  setTimeout(async () => {
    try {
      await chrome.tabs.update(destino, { url, active: true });
      if (destino !== tabId) await chrome.tabs.remove(tabId);
    } catch {
      chrome.tabs.update(tabId, { url }).catch(() => {});
    }
  }, 1500);
}

// La pestaña de trabajo es la última donde el panel (o la búsqueda automática) abrió una búsqueda.
// Sólo se usa si la pestaña actual salió de ella (abierta desde un resultado), así nunca se cierra otra pestaña.
async function pestanaDeTrabajo(tabId) {
  const { pestanaTrabajo } = await chrome.storage.session.get('pestanaTrabajo');
  let id = tabId;
  for (let i = 0; i < 6; i++) {
    const t = await chrome.tabs.get(id).catch(() => null);
    if (!t?.openerTabId) break;
    const padre = await chrome.tabs.get(t.openerTabId).catch(() => null);
    if (!padre || padre.windowId !== t.windowId) break;
    id = padre.id;
    if (id === pestanaTrabajo) break;
  }
  const final = id === tabId ? tabId : id;
  await chrome.storage.session.set({ pestanaTrabajo: final });
  return final;
}

// ---------- acciones ----------
async function medir(candidatos) {
  const [e, m] = await Promise.all([estado(), mejorDe(candidatos)]);
  if (!m) return null;
  const usado = e.huellas[m.huella] || null;
  return {
    ancho: m.ancho,
    alto: m.alto,
    chica: esChica(m),
    borrosa: esBorrosa(m),
    duplicado: usado && usado !== e.actual ? usado : null,
    mismo: usado === e.actual,
  };
}

async function guardar(candidatos, pagina, forzar, tabId) {
  const e = await estado();
  const todos = await lista(e.modo);
  const prod = todos.find((p) => p.c === e.actual);
  if (!prod) return { ok: false, error: 'Abrí el panel y elegí un producto antes de guardar.' };

  const mejor = await mejorDe(candidatos);
  if (!mejor) return { ok: false, error: 'No pude bajar esa imagen. Abrila más grande y probá de nuevo.' };

  const usado = e.huellas[mejor.huella];
  if (usado === prod.c) return { ok: false, error: 'Esa foto ya está guardada para este producto.' };
  // Foto repetida (ya usada para otro producto): se guarda igual con el código de este producto.
  const repetidaDe = usado && usado !== prod.c ? usado : null;

  // Cada producto en la carpeta de su familia y subcategoría:
  // Descargas/<carpeta de la pestaña>/<Familia>/<Subcategoría>/<codigo>.<ext>
  const sub = carpetaProducto(prod, e.modo);
  const carpeta = sub ? `${MODOS[e.modo].carpeta}/${sub}` : MODOS[e.modo].carpeta;
  const previas = e.hechos[prod.c]?.fotos || [];
  // Se guarda ya cuadrada, centrada y con fondo blanco (JPG), salvo que se apague en el panel.
  const { cuadrar } = await chrome.storage.local.get({ cuadrar: true });
  let archivo = `${prod.c}${previas.length ? '-' + (previas.length + 1) : ''}.${cuadrar ? 'jpg' : mejor.ext}`;
  let destinoTexto = `${carpeta}/${archivo}`;
  let nube = false;
  let avisoNube = null;
  let descargaId = null;
  // Pestaña "Página web": por defecto sube a la bandeja de aprobación de logbelts-web.
  const { destino, nubeToken } = await chrome.storage.local.get({ destino: 'pc', nubeToken: null });
  if (e.modo === 'web' && destino === 'nube' && nubeToken) {
    const r = await subirALaWeb(mejor.url, prod.c, pagina, nubeToken);
    if (!r.ok) return { ok: false, error: r.error };
    archivo = r.nombre;
    destinoTexto = 'la web (pendiente de aprobar)';
    nube = true;
  } else {
    if (e.modo === 'web' && destino === 'nube') avisoNube = 'No estás conectado a la web: la guardé en la PC.';
    try {
      const url = cuadrar ? await aDataUrl((await procesarFoto(mejor.url, 2000)).blob) : mejor.url;
      descargaId = await chrome.downloads.download({
        url,
        filename: `${carpeta}/${archivo}`,
        conflictAction: 'overwrite',
        saveAs: false,
      });
    } catch (err) {
      return { ok: false, error: 'Chrome no pudo guardar el archivo: ' + err.message };
    }
  }

  const chica = esChica(mejor);
  if (!nube && sub) archivo = `${sub}/${archivo}`;
  const { ultimoMotor } = await chrome.storage.local.get({ ultimoMotor: null });
  const foto = { archivo, url: mejor.url, pagina, motor: ultimoMotor || motorDeUrl(pagina), ancho: mejor.ancho, alto: mejor.alto, huella: mejor.huella, chica, borrosa: esBorrosa(mejor), fecha: new Date().toISOString() };
  const hechos = { ...e.hechos, [prod.c]: { fotos: [...previas, foto] } };
  const huellas = { ...e.huellas, [mejor.huella]: prod.c };
  // Siempre avanza. Si la foto es chica queda marcada ("Foto chica") para buscar una mejor después.
  // Si vino de la página web (Command + clic sobre una foto), se queda en ese producto para publicarla.
  const sig = siguientePendiente(todos, prod.c, hechos, e.filtro);
  const { mejorando: m0 } = await chrome.storage.local.get({ mejorando: null });
  const volverDespues = m0?.codigo === prod.c;
  await chrome.storage.local.set({
    [clave(e.modo, 'hechos')]: hechos,
    [clave(e.modo, 'huellas')]: huellas,
    [clave(e.modo, 'actual')]: volverDespues ? prod.c : sig ? sig.c : prod.c,
    // para el botón "Deshacer última foto" del panel
    ultima: { modo: e.modo, codigo: prod.c, nombre: prod.b, huella: mejor.huella, descargaId, nube, archivo, fecha: foto.fecha },
  });

  const { autoBusqueda, mejorando } = await chrome.storage.local.get({ autoBusqueda: 'ia', mejorando: null });
  const volverALaWeb = mejorando && mejorando.codigo === prod.c;
  const auto = !volverALaWeb && sig && sig.c !== prod.c && autoBusqueda !== 'no';
  if (auto) buscarSiguiente(tabId, sig, autoBusqueda, e.modo);
  if (volverALaWeb) {
    await chrome.storage.local.remove('mejorando');
    setTimeout(async () => {
      try {
        await chrome.tabs.update(mejorando.tabOrigen, { active: true });
        for (const id of new Set([tabId, mejorando.tabBusqueda])) if (id && id !== mejorando.tabOrigen) chrome.tabs.remove(id).catch(() => {});
        avisarEnPagina(mejorando.tabOrigen, `✓ Foto nueva para ${prod.c}`, nube ? 'Quedó en Fotos pendientes para que la apruebes.' : 'Para que se vea en la página: «Publicar en la página» en el panel.', 'ok');
      } catch {}
    }, 1500);
  }

  return {
    ok: true,
    auto,
    modo: e.modo,
    codigo: prod.c,
    nombre: prod.b,
    archivo: destinoTexto,
    nube,
    avisoNube,
    ancho: mejor.ancho,
    alto: mejor.alto,
    chica,
    borrosa: esBorrosa(mejor),
    siguiente: volverALaWeb ? null : sig && sig.c !== prod.c ? sig.b : null,
    volviendo: !!volverALaWeb,
    repetidaDe,
  };
}

// De qué búsqueda salió una foto, para las fotos viejas que no lo tienen anotado.
function motorDeUrl(u = '') {
  if (/lens\.google|[?&](vsrid|lns_mode)=/.test(u)) return 'lens';
  if (/google\.[^/]+\/search/.test(u)) return /udm=50/.test(u) ? 'ia' : /tbm=isch|udm=2\b/.test(u) ? 'google' : 'web';
  if (/mercadoli[bv]re\./.test(u)) return 'ml';
  if (/amazon\./.test(u)) return 'amazon';
  return 'otra';
}

// Deshace la última foto guardada: la saca del producto, borra el archivo de la PC y vuelve a ese producto.
async function deshacer() {
  await cargarPropios();
  const { ultima } = await chrome.storage.local.get({ ultima: null });
  if (!ultima || !MODOS[ultima.modo]) return { ok: false, error: 'No hay ninguna foto para deshacer.' };
  const kH = clave(ultima.modo, 'hechos');
  const kU = clave(ultima.modo, 'huellas');
  const r = await chrome.storage.local.get({ [kH]: {}, [kU]: {} });
  const hechos = { ...r[kH] };
  const fotos = (hechos[ultima.codigo]?.fotos || []).filter((f) => f.fecha !== ultima.fecha);
  if (fotos.length) hechos[ultima.codigo] = { fotos };
  else delete hechos[ultima.codigo];
  const huellas = { ...r[kU] };
  if (huellas[ultima.huella] === ultima.codigo) delete huellas[ultima.huella];
  let borrada = false;
  if (ultima.descargaId != null) {
    try {
      await chrome.downloads.removeFile(ultima.descargaId);
      borrada = true;
    } catch {}
    chrome.downloads.erase({ id: ultima.descargaId }).catch(() => {});
  }
  await chrome.storage.local.set({ [kH]: hechos, [kU]: huellas, [clave(ultima.modo, 'actual')]: ultima.codigo, ultima: null });
  return { ok: true, codigo: ultima.codigo, nube: ultima.nube, borrada };
}

// ---------- Publicar directo en la página ----------
async function conToken() {
  const { nubeToken } = await chrome.storage.local.get({ nubeToken: null });
  return nubeToken;
}
const SIN_CONEXION = { ok: false, conectar: true, error: 'Primero conectá la extensión con la página (botón «Conectar con mi sesión del admin», arriba).' };

async function conectarConSesion() {
  const tabs = await chrome.tabs.query({ url: [`${SITIO}/*`] });
  for (const t of tabs) {
    const ok = await chrome.tabs.sendMessage(t.id, { tipo: 'conectarConSesion' }).catch(() => false);
    if (ok) return { ok: true };
  }
  // Ninguna pestaña de la página sirvió: se abre el panel; al cargar con la sesión abierta se conecta solo.
  await chrome.tabs.create({ url: `${SITIO}/admin`, active: true });
  return { ok: false, abierta: true, error: 'Abrí el panel de administración en una pestaña nueva. Si te pide entrar, entrá con tu usuario: la extensión se conecta sola.' };
}

async function fotoEnPagina(codigo) {
  const token = await conToken();
  if (!token) return SIN_CONEXION;
  const res = await fetch(`${SITIO}/api/extension/publicar?codigo=${encodeURIComponent(codigo)}`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401) return { ...SIN_CONEXION, error: 'La conexión con la página venció. Conectala de nuevo (ícono de cuenta).' };
  return j;
}

async function cambiarFoto(codigo, fecha, cambio) {
  const k = clave('web', 'hechos');
  const { [k]: hechos } = await chrome.storage.local.get({ [k]: {} });
  const fotos = (hechos[codigo]?.fotos || []).map((f) => (f.fecha === fecha ? { ...f, ...cambio } : f));
  await chrome.storage.local.set({ [k]: { ...hechos, [codigo]: { fotos } } });
}

async function publicar(codigo, fecha) {
  const token = await conToken();
  if (!token) return SIN_CONEXION;
  const k = clave('web', 'hechos');
  const { [k]: hechos } = await chrome.storage.local.get({ [k]: {} });
  const f = (hechos[codigo]?.fotos || []).find((x) => x.fecha === fecha);
  if (!f) return { ok: false, error: 'No encontré esa foto guardada.' };
  let blob;
  try {
    blob = (await procesarFoto(f.url, 1000)).blob;
  } catch {
    return { ok: false, error: 'La foto ya no está en la página de donde salió. Buscala de nuevo.' };
  }
  const fd = new FormData();
  fd.set('foto', blob, `${codigo}.jpg`);
  fd.set('codigo', codigo);
  const res = await fetch(`${SITIO}/api/extension/publicar`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
  const j = await res.json().catch(() => ({}));
  if (res.status === 401) return { ...SIN_CONEXION, error: 'La conexión con la página venció. Conectala de nuevo (ícono de cuenta).' };
  if (!res.ok || !j.ok) return { ok: false, error: j.error || `La página respondió con error ${res.status}.` };
  const publicada = { url: j.url, anterior: j.anterior, anteriorUrl: j.anteriorUrl, fecha: new Date().toISOString() };
  await cambiarFoto(codigo, fecha, { publicada });
  return { ok: true, publicada };
}

async function volverAnterior(codigo, fecha) {
  const token = await conToken();
  if (!token) return SIN_CONEXION;
  const k = clave('web', 'hechos');
  const { [k]: hechos } = await chrome.storage.local.get({ [k]: {} });
  const f = (hechos[codigo]?.fotos || []).find((x) => x.fecha === fecha);
  if (!f?.publicada) return { ok: false, error: 'Esa foto no está publicada.' };
  const fd = new FormData();
  fd.set('accion', 'volver');
  fd.set('codigo', codigo);
  fd.set('anterior', f.publicada.anterior || '');
  fd.set('actual', f.publicada.url);
  const res = await fetch(`${SITIO}/api/extension/publicar`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.ok) return { ok: false, error: j.error || `La página respondió con error ${res.status}.` };
  await cambiarFoto(codigo, fecha, { publicada: null });
  return { ok: true };
}

// ---------- Revisar la página web de Logbelts ----------
let CATALOGO_WEB = null;
async function catalogoWeb() {
  if (!CATALOGO_WEB) {
    try {
      CATALOGO_WEB = await (await fetch(chrome.runtime.getURL('catalogo.json'))).json();
    } catch {
      CATALOGO_WEB = [];
    }
  }
  return CATALOGO_WEB;
}

// Estado de la foto de cada código: nueva (ya guardaste una), mala, regular, buena.
async function infoWeb(codigos) {
  const todos = await lista('web');
  const hechos = (await chrome.storage.local.get({ [clave('web', 'hechos')]: {} }))[clave('web', 'hechos')];
  const cat = await catalogoWeb();
  const salida = {};
  for (const c of codigos) {
    const enLista = todos.find((p) => p.c === c && p.m !== 'manual');
    const enCat = cat.find((p) => p.c === c);
    let estado = null;
    if (hechos[c] && !hechos[c].fotos?.some((f) => f.publicada)) estado = 'nueva';
    else if (enLista && ['sin_foto', 'muy_baja', 'baja'].includes(enLista.m)) estado = 'mala';
    else if (enLista?.m === 'regular') estado = 'regular';
    else if (enCat) estado = enCat.px && enCat.px < MIN_LADO_OK ? (enCat.px < 400 ? 'mala' : 'regular') : 'buena';
    salida[c] = estado && { estado, px: enLista?.px ?? enCat?.px ?? null, nombre: (enLista || enCat)?.b || '' };
  }
  return salida;
}

// Alt + clic sobre una foto de la página web: ese producto pasa a ser el actual y se abre su búsqueda en una pestaña nueva.
async function mejorar(codigo, foto, tabOrigen, nombrePagina) {
  await cargarPropios();
  const todos = await lista('web');
  let p = todos.find((x) => x.c === codigo);
  if (!p) {
    // Producto nuevo que todavía no está en la lista de la extensión: se arma con el nombre que muestra la página.
    const nombre = String(nombrePagina || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const q = (await catalogoWeb()).find((x) => x.c === codigo) || (nombre ? { c: codigo, n: nombre, b: nombre, f: '', s: '', foto: null, px: null } : null);
    if (!q) return { ok: false, error: `No encontré el código ${codigo} en el catálogo de la extensión.` };
    p = { c: q.c, n: q.n, b: q.b, f: q.f, s: q.s, foto: foto || q.foto, px: q.px, m: 'manual', v: 0, o: [], mk: null, nota: 'Elegido desde la página web.' };
    const k = clave('web', 'extras');
    const { [k]: extras } = await chrome.storage.local.get({ [k]: [] });
    await chrome.storage.local.set({ [k]: [...extras.filter((x) => x.c !== codigo), p] });
  }
  const filtroK = clave('web', 'filtro');
  await chrome.storage.local.set({ modo: 'web', [clave('web', 'actual')]: codigo, [filtroK]: filtroDefecto('web') });
  const { autoBusqueda } = await chrome.storage.local.get({ autoBusqueda: 'ia' });
  const motor = autoBusqueda === 'no' ? 'ia' : autoBusqueda;
  const url = await urlParaBuscar({ ...p, foto: foto || p.foto }, motor, 'web');
  const origen = tabOrigen ? await chrome.tabs.get(tabOrigen).catch(() => null) : null;
  const nueva = await chrome.tabs.create({ url, active: true, ...(origen ? { index: origen.index + 1, openerTabId: origen.id, windowId: origen.windowId } : {}) });
  await chrome.storage.session.set({ pestanaTrabajo: nueva.id });
  await chrome.storage.local.set({ mejorando: { codigo, tabOrigen, tabBusqueda: nueva.id } });
  return { ok: true, codigo, nombre: p.b };
}

async function pestanaActiva() {
  const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return t?.id;
}

// Avisa en la página (el mismo cartelito de "Guardada").
function avisarEnPagina(tabId, titulo, detalle, tipo = 'info') {
  if (tabId) chrome.tabs.sendMessage(tabId, { tipo: 'aviso', titulo, detalle, clase: tipo }).catch(() => {});
}

// Teclas rápidas (se cambian en chrome://extensions/shortcuts).
async function moverYBuscar(tabId, haciaAtras) {
  const e = await estado();
  const todos = await lista(e.modo);
  let p;
  if (haciaAtras) {
    const l = ordenar(todos.filter((x) => coincide(x, e.filtro)), e.filtro.o);
    const i = l.findIndex((x) => x.c === e.actual);
    p = l.length ? l[(i - 1 + l.length) % l.length] : null;
  } else {
    p = siguientePendiente(todos, e.actual, e.hechos, e.filtro);
  }
  if (!p) return avisarEnPagina(tabId, 'No quedan productos pendientes con este filtro.', null, 'alerta');
  await chrome.storage.local.set({ [clave(e.modo, 'actual')]: p.c });
  const { autoBusqueda } = await chrome.storage.local.get({ autoBusqueda: 'ia' });
  avisarEnPagina(tabId, `${haciaAtras ? '← Anterior' : 'Siguiente →'}: ${p.c}`, p.b + (autoBusqueda !== 'no' ? ' · abriendo la búsqueda…' : ''));
  if (autoBusqueda !== 'no') buscarSiguiente(tabId, p, autoBusqueda, e.modo);
}

chrome.commands?.onCommand.addListener(async (cmd, tab) => {
  const tabId = tab?.id || (await pestanaActiva());
  if (cmd === 'saltar') return moverYBuscar(tabId, false);
  if (cmd === 'anterior') return moverYBuscar(tabId, true);
  if (cmd === 'deshacer') {
    const r = await deshacer();
    if (!r.ok) return avisarEnPagina(tabId, r.error, null, 'alerta');
    avisarEnPagina(tabId, `↶ Deshecha la última foto de ${r.codigo}`, r.nube ? 'Ya estaba subida a la web: rechazala en Fotos pendientes.' : 'Buscá otra para ese producto.', 'ok');
  }
});

chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (msg?.tipo === 'conectarConSesion') {
    conectarConSesion().catch((e) => ({ ok: false, error: e.message })).then(responder);
    return true;
  }
  if (msg?.tipo === 'fotoEnPagina') {
    fotoEnPagina(msg.codigo).catch((e) => ({ ok: false, error: e.message })).then(responder);
    return true;
  }
  if (msg?.tipo === 'publicar') {
    publicar(msg.codigo, msg.fecha).catch((e) => ({ ok: false, error: 'No se pudo publicar: ' + e.message })).then(responder);
    return true;
  }
  if (msg?.tipo === 'volverAnterior') {
    volverAnterior(msg.codigo, msg.fecha).catch((e) => ({ ok: false, error: e.message })).then(responder);
    return true;
  }
  if (msg?.tipo === 'infoWeb') {
    infoWeb(msg.codigos || []).then(responder);
    return true;
  }
  if (msg?.tipo === 'mejorar') {
    // el panel lateral se abre con el clic (gesto del usuario), si todavía no estaba abierto
    if (sender.tab?.windowId) chrome.sidePanel.open({ windowId: sender.tab.windowId }).catch(() => {});
    mejorar(msg.codigo, msg.foto, sender.tab?.id, msg.nombre)
      .catch((err) => ({ ok: false, error: 'No pude abrir la búsqueda: ' + (err?.message || err) }))
      .then(responder);
    return true;
  }
  if (msg?.tipo === 'copiarFoto') {
    pestanaActiva().then((tabId) => guardar([msg.url], msg.pagina, true, tabId)).then(responder);
    return true;
  }
  if (msg?.tipo === 'deshacer') {
    deshacer().then(responder);
    return true;
  }
  if (msg?.tipo === 'guardar') {
    guardar(msg.candidatos, msg.pagina, !!msg.forzar, sender.tab?.id).then(responder);
    return true;
  }
  if (msg?.tipo === 'medir') {
    medir(msg.candidatos).then(responder);
    return true;
  }
  if (msg?.tipo === 'prepararIA') {
    estado()
      .then(async (e) => {
        const p = (await lista(e.modo)).find((x) => x.c === msg.c);
        return p ? prepararIA(p, !!msg.sinFoto, e.modo, msg.buscar || '') : null;
      })
      .then(responder);
    return true;
  }
  if (msg?.tipo === 'conectar') {
    conectarWeb(msg.password).then(responder);
    return true;
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'guardar-foto' || !tab?.id) return;
  const r = await guardar([info.srcUrl], info.pageUrl, true, tab.id);
  chrome.tabs.sendMessage(tab.id, { tipo: 'resultado', r }).catch(() => {});
});
