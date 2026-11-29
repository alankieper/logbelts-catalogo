const SITIO = 'https://logbelts-web.vercel.app';
const RAIZ = 'Fotos del catálogo';
const MODOS = {
  web: {
    lista: 'lista.json',
    pref: '',
    carpeta: `${RAIZ}/Página web`,
    orden: 'vistos',
    motivos: {
      sin_foto: 'Sin foto',
      muy_baja: 'Muy chica (menos de 200px)',
      baja: 'Chica (200 a 399px)',
      regular: 'Regular (400 a 599px)',
    },
  },
  fisico: {
    lista: 'lista-fisico.json',
    pref: 'f_',
    carpeta: `${RAIZ}/Catálogo físico`,
    orden: 'peor',
    motivos: {
      falta: 'Falta foto (placeholder)',
      equivocada: 'Foto de otro producto',
      provisoria: 'Foto con marca de agua o logo',
      mejorar: 'Foto a mejorar (fondo, tamaño)',
    },
  },
  llegada: {
    lista: 'lista-llegada.json',
    pref: 'l_',
    carpeta: `${RAIZ}/Próxima llegada`,
    orden: 'codigo',
    motivos: {
      referencia: 'Solo foto chica del proveedor',
      sin_foto: 'Sin foto',
    },
  },
};
const BASE_MODOS = Object.keys(MODOS);
// igual que en background.js
function nombreCarpeta(t) {
  let x = String(t || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  if (x && x === x.toUpperCase()) x = x.charAt(0) + x.slice(1).toLowerCase();
  return x.slice(0, 60).replace(/[. -]+$/, '').replace(/^[. -]+/, '');
}
// Ruta para mostrar: "Descargas › Fotos del catálogo › Página web"
const rutaVisible = (carpeta, extra = '') => ['Descargas', ...carpeta.split('/'), ...(extra ? [extra] : [])].join(' › ');
// Mac o Windows: los textos dicen la tecla que hay que apretar en esta compu.
const MAC = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || '');
document.querySelectorAll('kbd.tecla').forEach((k) => (k.textContent = MAC ? '⌘ Command' : 'Alt'));
document.querySelectorAll('kbd.atajo').forEach((k) => (k.textContent = MAC ? '⌥ Option' : 'Alt'));
const MOTIVOS_PROPIOS = { sin_foto: 'Sin foto', mejorar: 'Tiene foto (a mejorar)' };
const slug = (t) =>
  String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'catalogo';

// Catálogos propios (cargados desde un Excel): se suman como pestañas.
async function cargarPropios() {
  const { catalogos } = await chrome.storage.local.get({ catalogos: [] });
  for (const k of Object.keys(MODOS)) if (MODOS[k].propio) delete MODOS[k];
  for (const c of catalogos)
    MODOS[c.id] = { lista: null, pref: c.id + '_', carpeta: `${RAIZ}/${nombreCarpeta(c.nombre) || 'Catálogo'}`, orden: 'peor', motivos: MOTIVOS_PROPIOS, propio: true, nombre: c.nombre };
  const cont = $('#pestanas');
  cont.querySelectorAll('[data-modo]').forEach((b) => {
    if (!BASE_MODOS.includes(b.dataset.modo)) b.remove();
  });
  for (const c of catalogos) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.dataset.modo = c.id;
    b.textContent = c.nombre;
    b.title = `${c.nombre} · ${c.cantidad || ''} productos (cargado desde ${c.archivo || 'un Excel'})`;
    b.setAttribute('aria-selected', String(c.id === MODO));
    cont.insertBefore(b, $('#btn-nuevo'));
  }
}

const ETIQUETA = {
  referencia: 'Foto proveedor',
  sin_foto: 'Sin foto', muy_baja: 'Muy chica', baja: 'Chica', regular: 'Regular',
  falta: 'Falta foto', equivocada: 'Foto equivocada', provisoria: 'Foto provisoria', mejorar: 'Mejorar',
  manual: 'Elegido a mano', ok: 'Foto OK', excluido: 'Excluido',
};

const $ = (s) => document.querySelector(s);
let MODO = 'web';
let LISTA = [];
let E = { actual: null, hechos: {}, huellas: {}, extras: [], filtro: { m: 'todos', f: 'todas', o: 'vistos' } };
let OTROS_HECHOS = {};
let BASE = []; // lista del archivo (sin los elegidos a mano)
let CATALOGO = []; // todos los productos, para la lupa

const otroModo = () => (MODO === 'web' ? 'fisico' : 'web');
const clave = (k, modo = MODO) => (MODOS[modo]?.pref ?? modo + '_') + k;
const filtroDefecto = (modo = MODO) => ({ m: 'todos', f: 'todas', o: MODOS[modo]?.orden || 'peor' });

// ---------- orden y filtro (igual que en background.js) ----------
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
const conExtras = () => [...BASE, ...(E.extras || []).filter((x) => !BASE.some((b) => b.c === x.c))];
const filtrada = () => ordenar(LISTA.filter((p) => coincide(p, E.filtro)), E.filtro.o);
const num = (n) => n.toLocaleString('es-AR');

async function leerEstado(modo) {
  const r = await chrome.storage.local.get({
    [clave('actual', modo)]: null,
    [clave('hechos', modo)]: {},
    [clave('huellas', modo)]: {},
    [clave('filtro', modo)]: filtroDefecto(modo),
    [clave('extras', modo)]: [],
  });
  return {
    extras: r[clave('extras', modo)],
    actual: r[clave('actual', modo)],
    hechos: r[clave('hechos', modo)],
    huellas: r[clave('huellas', modo)],
    filtro: { ...filtroDefecto(modo), ...r[clave('filtro', modo)], o: filtroDefecto(modo).o },
  };
}

async function guardarEstado(cambios) {
  Object.assign(E, cambios);
  const obj = {};
  for (const [k, v] of Object.entries(cambios)) obj[clave(k)] = v;
  await chrome.storage.local.set(obj);
  render();
}

function siguientePendiente(desde) {
  const l = filtrada();
  const i = l.findIndex((p) => p.c === desde);
  for (let k = 1; k <= l.length; k++) {
    const p = l[(i + k) % l.length];
    if (!E.hechos[p.c]) return p.c;
  }
  return null;
}

function anterior(desde) {
  const l = filtrada();
  if (!l.length) return null;
  const i = l.findIndex((p) => p.c === desde);
  return l[(i - 1 + l.length) % l.length].c;
}

// Foto pública (sirve para Google Lens). Las de "Próxima llegada" están dentro de la extensión: no son públicas.
function fotoActualUrl(foto) {
  if (!foto || foto.startsWith('llegada/')) return null;
  return /^https?:\/\//.test(foto) ? foto : `${SITIO}/fotos/${foto}`;
}
// Foto para mostrar en el panel
function fotoParaVer(foto) {
  if (foto?.startsWith('llegada/')) return chrome.runtime.getURL(foto);
  return fotoActualUrl(foto);
}

// ---------- pestañas ----------
async function cargarModo(modo) {
  MODO = MODOS[modo] ? modo : 'web';
  try {
    if (MODOS[MODO].propio) BASE = (await chrome.storage.local.get({ [clave('lista')]: [] }))[clave('lista')];
    else BASE = await (await fetch(MODOS[MODO].lista)).json();
  } catch {
    BASE = [];
  }
  $('#borrar-catalogo').hidden = !MODOS[MODO].propio;
  $('#lupa').placeholder = MODOS[MODO].propio ? `Buscar código o artículo en ${MODOS[MODO].nombre}` : 'Buscar código o artículo en todo el catálogo';
  E = await leerEstado(MODO);
  LISTA = conExtras();
  OTROS_HECHOS = (await chrome.storage.local.get({ [clave('hechos', otroModo())]: {} }))[clave('hechos', otroModo())];

  document.querySelectorAll('[data-modo]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.modo === MODO)));
  $('#carpeta').textContent = rutaVisible(MODOS[MODO].carpeta, MODOS[MODO].propio && !LISTA.some((p) => p.f) ? '' : '(familia) › (subcategoría)');

  const motivos = MODOS[MODO].motivos;
  $('#f-motivo').replaceChildren(
    new Option(`Todos (${LISTA.length})`, 'todos'),
    ...Object.entries(motivos).map(([v, t]) => new Option(`${t} (${LISTA.filter((p) => p.m === v).length})`, v)),
  );
  const familias = [...new Set(LISTA.map((p) => p.f))].sort((a, b) => String(a).localeCompare(String(b), 'es'));
  $('#f-familia').replaceChildren(
    new Option('Todas', 'todas'),
    ...familias.map((f) => new Option(`${f} (${LISTA.filter((p) => p.f === f).length})`, f)),
  );
  if (!(E.filtro.m in motivos)) E.filtro.m = 'todos';
  if (!familias.includes(E.filtro.f)) E.filtro.f = 'todas';
  $('#f-motivo').value = E.filtro.m;
  $('#f-familia').value = E.filtro.f;
  $('#q').dataset.c = '';
  $('#miniatura').dataset.c = '';

  const valido = LISTA.some((p) => p.c === E.actual && coincide(p, E.filtro));
  if (!valido) await guardarEstado({ filtro: E.filtro, actual: siguientePendiente(null) });
  else render();
  renderDeshacer();
  renderNube();
}

// ---------- dibujo ----------
// Guardada pero chica: ninguna de sus fotos llega a 600px de lado (se marca para buscar una mejor después).
const MIN_LADO_OK = 600;
const soloChicas = (c) => {
  const fotos = E.hechos[c]?.fotos || [];
  return fotos.length > 0 && fotos.every((f) => f.chica ?? (f.ancho && Math.max(f.ancho, f.alto) < MIN_LADO_OK));
};

function render() {
  const l = filtrada();
  const hechas = l.filter((p) => E.hechos[p.c]).length;
  const chicas = l.filter((p) => soloChicas(p.c)).length;
  $('#progreso-texto').textContent = LISTA.length
    ? `${num(hechas)} de ${num(l.length)} productos con foto nueva${chicas ? ` (${num(chicas)} con foto chica)` : ''}`
    : 'No encontré la lista de este catálogo. Pedile a Claude que la genere.';
  $('#barra').style.width = l.length ? `${(hechas / l.length) * 100}%` : '0';

  const p = LISTA.find((x) => x.c === E.actual && coincide(x, E.filtro));
  $('#tarjeta').hidden = !p;
  $('#vacio').hidden = !!p || !LISTA.length;

  if (p) {
    $('#codigo').textContent = p.c;
    $('#nombre').textContent = p.b;
    const fam = $('#familia');
    fam.textContent = [p.f, p.s].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' · ');
    if (p.v) {
      const v = document.createElement('span');
      v.className = 'vistas';
      v.textContent = ` · ${p.v} ${p.v === 1 ? 'visita' : 'visitas'}`;
      fam.appendChild(v);
    }
    const hecho = E.hechos[p.c];
    const badge = $('#badge');
    const chica = soloChicas(p.c);
    badge.className = 'badge m-' + (chica ? 'chica' : hecho ? 'hecho' : p.m);
    badge.textContent = chica ? 'Foto guardada, pero chica' : hecho ? 'Foto nueva guardada' : (ETIQUETA[p.m] || p.m) + (p.px ? ` · ${p.px}px` : '');

    const nota = $('#nota');
    const textoNota = [p.nota, p.pag ? `Dónde: ${p.pag}` : ''].filter(Boolean).join(' · ');
    nota.hidden = !textoNota;
    nota.textContent = textoNota;

    const otras = MODOS[MODO].propio ? [] : OTROS_HECHOS[p.c]?.fotos || [];
    const otra = $('#otra');
    otra.hidden = !otras.length;
    if (otras.length) {
      const destino = otroModo() === 'web' ? 'la página web' : 'el catálogo físico';
      otra.textContent = `Ya guardaste ${otras.length === 1 ? 'una foto' : otras.length + ' fotos'} de este código para ${destino}: ${otras.map((f) => f.archivo).join(', ')} (en ${rutaVisible(MODOS[otroModo()].carpeta)}).`;
    }

    // Producto con el mismo nombre que otro que ya tiene foto: se ofrece usar esa misma foto.
    const igual = $('#igual');
    const gemelo = !hecho && gemeloCon(p);
    igual.hidden = !gemelo;
    if (gemelo) {
      $('#igual-texto').textContent = `${gemelo.p.c} es el mismo producto y ya tiene foto (${gemelo.f.ancho ? `${gemelo.f.ancho}×${gemelo.f.alto}px` : gemelo.f.archivo}).`;
      $('#igual-usar').dataset.url = gemelo.f.url;
      $('#igual-usar').dataset.pagina = gemelo.f.pagina || '';
    }

    // En "Catálogo físico" no se muestra la foto de la web: confunde (el catálogo impreso no tiene esa foto).
    // Igual queda disponible para buscar con Google Lens.
    const mini = $('#miniatura');
    const fotoWeb = fotoActualUrl(p.foto);
    const propio = MODOS[MODO].propio;
    const src = MODO === 'web' || propio ? fotoWeb : MODO === 'llegada' ? fotoParaVer(p.foto) : null;
    const lens = $('#btn-lens');
    lens.hidden = !fotoWeb;
    $('#btn-ia-datos').hidden = !(MODO === 'llegada' && p.foto);
    $('#btn-ia').textContent =
      MODO === 'llegada' ? (p.foto ? 'Google Modo IA con foto y datos del proveedor' : 'Google Modo IA con los datos del proveedor')
      : fotoWeb ? 'Google Modo IA con la foto actual' : 'Google Modo IA';
    lens.textContent = MODO === 'web' || propio ? 'Buscar con la foto actual (Google Lens)' : 'Buscar con la foto que tiene la página web (Google Lens)';
    if (mini.dataset.c !== MODO + p.c) {
      mini.dataset.c = MODO + p.c;
      mini.replaceChildren();
      if (src) {
        const img = document.createElement('img');
        img.src = src;
        img.alt = MODO === 'llegada' ? 'Foto del proveedor (lista de embarque)' : propio ? 'Foto actual' : 'Foto actual en la página web';
        img.title = MODO === 'llegada' ? 'Foto chica del proveedor, para reconocer el producto' : propio ? 'Foto actual (del Excel)' : 'Foto actual en la página web';
        mini.appendChild(img);
      } else {
        const s = document.createElement('span');
        s.textContent = MODO === 'web' || propio ? 'Sin foto' : MODO === 'llegada' ? 'Sin foto del proveedor' : 'Sin foto en el catálogo';
        mini.appendChild(s);
      }
    }

    const q = $('#q');
    if (q.dataset.c !== p.c) {
      q.dataset.c = p.c;
      q.value = p.b;
      const oem = p.o || [];
      $('#oem').hidden = !oem.length;
      $('#oem-botones').replaceChildren(
        ...oem.map((codigo) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.dataset.oem = codigo;
          b.textContent = `${codigo}${p.mk ? ' · ' + p.mk : ''}`;
          b.title = `Buscar "${codigo}" en Google Imágenes`;
          return b;
        }),
      );
    }

    const fotos = hecho?.fotos || [];
    renderComparar(p, fotos);
    $('#guardadas').hidden = !fotos.length;
    $('#guardadas-lista').replaceChildren(
      ...fotos.map((f) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = f.pagina || f.url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = f.archivo;
        li.append(a, ` · ${f.ancho ? `${f.ancho}×${f.alto}px` : 'medida desconocida'}${f.chica ? ' · chica' : ''}${f.borrosa ? ' · puede estar borrosa' : ''}`);
        if ((f.chica || f.borrosa) && /^https?:/.test(f.url || '')) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'link mas-grande';
          b.textContent = 'Buscar esta foto más grande';
          b.title = 'Google Lens busca la misma foto en otras páginas, donde puede estar en mejor tamaño';
          b.addEventListener('click', () => {
            chrome.storage.local.set({ ultimoMotor: 'lens' });
            abrir(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(f.url)}`);
          });
          li.append(' · ', b);
        }
        return li;
      }),
    );
  }

}


function urlBusqueda(motor, q) {
  const e = encodeURIComponent(q);
  switch (motor) {
    case 'google': return `https://www.google.com/search?tbm=isch&tbs=isz:l&q=${e}`;
    case 'ml': return `https://listado.mercadolibre.com.ar/${encodeURIComponent(q.replace(/\s+/g, '-'))}`;
    case 'amazon': return `https://www.amazon.com/s?k=${e}`;
    case 'ia': return `https://www.google.com/search?udm=50&q=${e}`; // udm=50 = Modo IA de Google
    default: return `https://www.google.com/search?q=${e}`;
  }
}

async function abrir(url) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let id;
  if (tab?.id && !/^chrome(-extension)?:/.test(tab.url || '')) id = (await chrome.tabs.update(tab.id, { url }))?.id ?? tab.id;
  else id = (await chrome.tabs.create({ url })).id;
  // se recuerda como pestaña de trabajo: lo que se abra desde acá vuelve a esta pestaña al guardar
  if (id) chrome.storage.session.set({ pestanaTrabajo: id });
}

function csv(v) {
  const s = String(v ?? '');
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function exportar() {
  const porCodigo = new Map(LISTA.map((p) => [p.c, p]));
  const filas = [['codigo', 'nombre', 'familia', 'problema_anterior', 'nota', 'archivo', 'ancho', 'alto', 'url_imagen', 'pagina', 'fecha']];
  for (const [c, h] of Object.entries(E.hechos)) {
    const p = porCodigo.get(c) || {};
    for (const f of h.fotos) filas.push([c, p.n, p.f, ETIQUETA[p.m] || p.m, p.nota, f.archivo, f.ancho, f.alto, f.url, f.pagina, f.fecha]);
  }
  const texto = '﻿' + filas.map((r) => r.map(csv).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  await chrome.downloads.download({ url, filename: `${MODOS[MODO].carpeta}/registro-fotos.csv`, conflictAction: 'overwrite', saveAs: false });
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------- destino: subir a la web (logbelts-web) o descargar a la PC ----------
async function renderNube() {
  const { destino, nubeToken } = await chrome.storage.local.get({ destino: 'pc', nubeToken: null });
  const quiereNube = destino === 'nube';
  const cuenta = $('#btn-cuenta');
  // La conexión sirve para publicar fotos en la página, se descarguen o no a la compu.
  cuenta.dataset.conectado = String(!!nubeToken);
  cuenta.title = nubeToken ? 'Conectado a la página' : 'Sin conectar: tocá para conectar con la página';
  $('#destino').value = destino;
  $('#nube-login').hidden = !!nubeToken;
  $('#nube-estado').hidden = !nubeToken;
  $('#carpeta').textContent =
    MODO === 'web' && quiereNube && nubeToken ? 'la bandeja "Fotos pendientes" del admin de la web' : rutaVisible(MODOS[MODO].carpeta, '(familia) › (subcategoría)');
}

function abrirDesplegable(cual) {
  for (const [id, boton] of [['cuenta', '#btn-cuenta'], ['ayuda', '#btn-ayuda']]) {
    $(`#${id}`).hidden = cual !== id;
    $(boton).setAttribute('aria-expanded', String(cual === id));
  }
  if (cual === 'cuenta' && !$('#nube-login').hidden) $('#nube-pass').focus();
}

function abrirDesplegable(cual) {
  for (const [id, boton] of [['cuenta', '#btn-cuenta'], ['ayuda', '#btn-ayuda']]) {
    $(`#${id}`).hidden = cual !== id;
    $(boton).setAttribute('aria-expanded', String(cual === id));
  }
  if (cual === 'cuenta' && !$('#nube-login').hidden) $('#nube-pass').focus();
}

// ---------- lupa: buscar en todo el catálogo ----------
const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function buscarEnCatalogo(texto) {
  const q = normalizar(texto).trim();
  if (!q) return [];
  const palabras = q.split(/\s+/);
  const enLista = new Map(LISTA.map((p) => [p.c, p]));
  // pendientes de la lista actual primero (pueden no estar en el catálogo web, ej. catálogo físico)
  const fuente = MODOS[MODO].propio ? LISTA : [...LISTA, ...CATALOGO.filter((p) => !enLista.has(p.c))];
  const res = [];
  for (const p of fuente) {
    const texto = normalizar(`${p.c} ${p.n || ''} ${p.b}`);
    const porCodigo = p.c.startsWith(q);
    if (porCodigo || palabras.every((w) => texto.includes(w))) res.push({ p: enLista.get(p.c) || p, pendiente: enLista.has(p.c), porCodigo });
  }
  res.sort((a, b) => Number(b.porCodigo) - Number(a.porCodigo) || Number(b.pendiente) - Number(a.pendiente));
  return res.slice(0, 20);
}

function renderLupa() {
  const ul = $('#lupa-res');
  const texto = $('#lupa').value;
  if (!texto.trim()) {
    ul.hidden = true;
    return;
  }
  const res = buscarEnCatalogo(texto);
  ul.hidden = false;
  if (!res.length) {
    const li = document.createElement('li');
    li.className = 'vacia';
    li.textContent = 'No encontré ningún artículo con ese código o nombre.';
    ul.replaceChildren(li);
    return;
  }
  ul.replaceChildren(
    ...res.map(({ p, pendiente }) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.c = p.c;
      const c = document.createElement('span');
      c.className = 'codigo';
      c.textContent = p.c;
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = p.b;
      n.title = p.n;
      const est = document.createElement('span');
      const hecho = !!E.hechos[p.c];
      const m = hecho ? 'hecho' : p.m;
      est.className = 'badge m-' + m;
      est.textContent = hecho ? 'Lista' : (ETIQUETA[p.m] || p.m) + (!pendiente && p.m === 'ok' && p.px ? ` · ${p.px}px` : '');
      b.append(c, n, est);
      li.appendChild(b);
      return li;
    }),
  );
}

// Elegir un artículo de la lupa: si está en la lista va directo; si no, se agrega como "Elegido a mano".
async function elegir(codigo) {
  $('#lupa').value = '';
  $('#lupa-res').hidden = true;
  const enLista = LISTA.find((p) => p.c === codigo);
  if (enLista) {
    const filtro = coincide(enLista, E.filtro) ? E.filtro : { ...E.filtro, m: 'todos', f: 'todas' };
    if (filtro !== E.filtro) {
      $('#f-motivo').value = 'todos';
      $('#f-familia').value = 'todas';
    }
    await guardarEstado({ filtro, actual: codigo });
    return;
  }
  const p = CATALOGO.find((x) => x.c === codigo);
  if (!p) return;
  const extra = {
    c: p.c, n: p.n, b: p.b, f: p.f, s: p.s, foto: p.foto, px: p.px,
    m: 'manual', v: 0, o: [], mk: null,
    nota: `Elegido a mano con la lupa${p.m === 'ok' && p.px ? ` (hoy tiene foto de ${p.px}px)` : ''}.`,
  };
  const extras = [...(E.extras || []).filter((x) => x.c !== codigo), extra];
  E.extras = extras;
  LISTA = conExtras();
  await guardarEstado({ extras, actual: codigo });
}

// ---------- eventos ----------
// ---------- Foto de hoy vs. nueva, y publicar en la página ----------
const HOY = new Map(); // código -> { foto } | { error }
function imagenEn(caja, url, alt) {
  if (!url) return caja.replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Sin foto' }));
  if (caja.querySelector('img')?.src === url) return;
  const img = new Image();
  img.alt = alt;
  img.src = url;
  img.onerror = () => caja.replaceChildren(Object.assign(document.createElement('span'), { textContent: 'No se puede mostrar' }));
  caja.replaceChildren(img);
}
function mensajeComparar(texto, tipo = '') {
  const m = $('#cmp-msg');
  m.textContent = texto || '';
  m.className = 'cmp-msg ' + tipo;
}
async function renderComparar(p, fotos) {
  const caja = $('#comparar');
  caja.hidden = MODO !== 'web' || !fotos.length;
  if (caja.hidden) return;
  const f = fotos[fotos.length - 1];
  caja.dataset.c = p.c;
  caja.dataset.fecha = f.fecha;
  $('#cmp-nueva-titulo').textContent = `Nueva${f.ancho ? ` · ${f.ancho}×${f.alto}px` : ''}`;
  imagenEn($('#cmp-nueva'), f.url, 'Foto nueva');
  const pub = f.publicada;
  $('#publicar').hidden = !!pub;
  $('#volver-anterior').hidden = !pub;
  if (pub) {
    $('#cmp-hoy').previousElementSibling.textContent = 'Antes en la página';
    imagenEn($('#cmp-hoy'), pub.anteriorUrl, 'Foto anterior');
    mensajeComparar('✓ Publicada: ya se ve en la página.', 'ok');
    return;
  }
  $('#cmp-hoy').previousElementSibling.textContent = 'Hoy en la página';
  if ($('#cmp-msg').classList.contains('ok')) mensajeComparar('');
  if (!HOY.has(p.c)) {
    HOY.set(p.c, null);
    $('#cmp-hoy').replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Cargando…' }));
    const r = await chrome.runtime.sendMessage({ tipo: 'fotoEnPagina', codigo: p.c }).catch(() => null);
    HOY.set(p.c, r?.ok ? { foto: r.foto } : { error: r?.error || 'No pude ver la página.', conectar: r?.conectar });
  }
  if ($('#comparar').dataset.c !== p.c) return;
  const h = HOY.get(p.c);
  if (!h) return;
  if (h.error) {
    $('#cmp-hoy').replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Sin conexión' }));
    mensajeComparar(h.error, 'error');
  } else imagenEn($('#cmp-hoy'), h.foto, 'Foto que se ve hoy en la página');
}

// ---------- Productos iguales ----------
const normal = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
function gemeloCon(p) {
  const n = normal(p.b);
  if (!n) return null;
  for (const q of LISTA) {
    if (q.c === p.c || normal(q.b) !== n) continue;
    const fotos = E.hechos[q.c]?.fotos || [];
    if (!fotos.length) continue;
    const f = fotos.slice().sort((a, b) => (b.ancho || 0) * (b.alto || 0) - (a.ancho || 0) * (a.alto || 0))[0];
    if (f?.url) return { p: q, f };
  }
  return null;
}

// ---------- Hoy ----------
async function renderHoy() {
  const claves = Object.keys(MODOS).map((m) => clave('hechos', m));
  const r = await chrome.storage.local.get(claves);
  const hoy = new Date().toDateString();
  const tiempos = [];
  for (const k of claves)
    for (const h of Object.values(r[k] || {}))
      for (const f of h.fotos || []) if (f.fecha && new Date(f.fecha).toDateString() === hoy) tiempos.push(Date.parse(f.fecha));
  const el = $('#hoy');
  el.hidden = !tiempos.length;
  if (!tiempos.length) return;
  tiempos.sort((a, b) => a - b);
  // tiempo entre una foto y la siguiente, sin contar las pausas de más de 10 minutos
  const pasos = tiempos.slice(1).map((t, i) => t - tiempos[i]).filter((d) => d < 10 * 60000);
  let ritmo = '';
  if (pasos.length >= 2) {
    const seg = Math.round(pasos.reduce((a, b) => a + b, 0) / pasos.length / 1000);
    ritmo = ` · ${seg >= 60 ? `${Math.floor(seg / 60)} min ${seg % 60 ? (seg % 60) + ' s' : ''}` : seg + ' s'} por foto`;
  }
  el.textContent = `Hoy: ${num(tiempos.length)} ${tiempos.length === 1 ? 'foto' : 'fotos'}${ritmo}`;
}

// ---------- Bajar todas las fotos en un .zip ----------
async function fotoCuadrada(url) {
  const blob = await (await fetch(url)).blob();
  const bmp = await createImageBitmap(blob);
  const mayor = Math.max(bmp.width, bmp.height);
  const lado = Math.min(2000, Math.round(mayor / 0.88));
  const esc = Math.min(1, (lado * 0.88) / mayor);
  const w = Math.round(bmp.width * esc);
  const h = Math.round(bmp.height * esc);
  const c = new OffscreenCanvas(lado, lado);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lado, lado);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, Math.round((lado - w) / 2), Math.round((lado - h) / 2), w, h);
  bmp.close();
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(d) {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// .zip sin comprimir (las fotos JPG ya vienen comprimidas): se abre con doble clic en Mac y Windows.
function crearZip(archivos) {
  const enc = new TextEncoder();
  const partes = [];
  const centro = [];
  let pos = 0;
  const ahora = new Date();
  const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
  const dia = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
  for (const { nombre, datos } of archivos) {
    const n = enc.encode(nombre);
    const crc = crc32(datos);
    const loc = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, hora, 2], [12, dia, 2], [14, crc, 4], [18, datos.length, 4], [22, datos.length, 4], [26, n.length, 2], [28, 0, 2]]
      .forEach(([o, v, t]) => (t === 4 ? loc.setUint32(o, v, true) : loc.setUint16(o, v, true)));
    const cen = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, hora, 2], [14, dia, 2], [16, crc, 4], [20, datos.length, 4], [24, datos.length, 4], [28, n.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, pos, 4]]
      .forEach(([o, v, t]) => (t === 4 ? cen.setUint32(o, v, true) : cen.setUint16(o, v, true)));
    partes.push(loc, n, datos);
    centro.push(cen, n);
    pos += 30 + n.length + datos.length;
  }
  const tam = centro.reduce((a, x) => a + x.byteLength, 0);
  const fin = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [8, archivos.length, 2], [10, archivos.length, 2], [12, tam, 4], [16, pos, 4]]
    .forEach(([o, v, t]) => (t === 4 ? fin.setUint32(o, v, true) : fin.setUint16(o, v, true)));
  return new Blob([...partes, ...centro, fin], { type: 'application/zip' });
}

async function bajarZip() {
  const b = $('#zip');
  if (b.disabled) return;
  const lista = Object.entries(E.hechos).flatMap(([c, h]) => (h.fotos || []).map((f, i) => ({ c, f, i })));
  if (!lista.length) {
    b.textContent = 'Sin fotos todavía';
    setTimeout(() => (b.textContent = 'Bajar fotos (.zip)'), 4000);
    return;
  }
  b.disabled = true;
  const archivos = [];
  const fallas = [];
  let hechas = 0;
  const cola = lista.slice();
  const trabajar = async () => {
    for (let x = cola.shift(); x; x = cola.shift()) {
      try {
        const datos = await fotoCuadrada(x.f.url);
        archivos.push({ nombre: `${x.c}${x.i ? '-' + (x.i + 1) : ''}.jpg`, datos });
      } catch {
        fallas.push(`${x.c}${x.i ? '-' + (x.i + 1) : ''}\t${x.f.pagina || x.f.url}`);
      }
      b.textContent = `Preparando ${++hechas}/${lista.length}…`;
    }
  };
  await Promise.all([trabajar(), trabajar(), trabajar(), trabajar()]);
  archivos.sort((a, z) => a.nombre.localeCompare(z.nombre, 'es', { numeric: true }));
  if (fallas.length)
    archivos.push({
      nombre: 'no-se-pudieron-bajar.txt',
      datos: new TextEncoder().encode('Estas fotos ya no están en la página de donde salieron. Hay que buscarlas de nuevo:\r\n\r\n' + fallas.join('\r\n')),
    });
  const fecha = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(crearZip(archivos));
  await chrome.downloads.download({ url, filename: `${MODOS[MODO].carpeta}/fotos-${slug(MODOS[MODO].carpeta.split('/').pop())}-${fecha}.zip`, conflictAction: 'uniquify', saveAs: false });
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  b.disabled = false;
  b.textContent = `✓ ${archivos.length - (fallas.length ? 1 : 0)} fotos en Descargas${fallas.length ? ` · ${fallas.length} fallaron` : ''}`;
  if (fallas.length) b.title = 'Las que fallaron están listadas dentro del .zip';
  setTimeout(() => (b.textContent = 'Bajar fotos (.zip)'), 10000);
}

// ---------- Catálogo nuevo desde un Excel ----------
function iniciarNuevoCatalogo() {
  let filas = [];
  let desde = 0;
  let archivoNombre = '';
  const msg = (t, error) => {
    $('#nuevo-msg').textContent = t || '';
    $('#nuevo-msg').classList.toggle('error', !!error);
  };
  const campos = ['c', 'b', 'f', 's', 'mk', 'foto'];
  const columnas = () => Object.fromEntries(campos.map((k) => [k, $('#col-' + k).value === '' ? null : Number($('#col-' + k).value)]));

  $('#btn-nuevo').addEventListener('click', () => {
    const abrir = $('#nuevo').hidden;
    $('#nuevo').hidden = !abrir;
    $('#btn-nuevo').setAttribute('aria-expanded', String(abrir));
  });

  const vista = () => {
    const col = columnas();
    if (col.c == null || col.b == null) {
      $('#nuevo-vista').textContent = 'Elegí la columna del código y la del nombre.';
      $('#nuevo-crear').disabled = true;
      return;
    }
    const prods = armarProductos(filas, desde, col);
    $('#nuevo-crear').disabled = !prods.length;
    const ej = prods.slice(0, 2).map((p) => `${p.c} · ${p.b}${p.f ? ` (${p.f})` : ''}`).join('\n');
    $('#nuevo-vista').textContent = prods.length
      ? `Se van a cargar ${num(prods.length)} productos${prods.some((p) => p.foto) ? `, ${num(prods.filter((p) => p.foto).length)} con foto actual` : ''}.\nEj.: ${ej}`
      : 'Con esas columnas no hay ningún producto con código.';
  };

  $('#nuevo-archivo').addEventListener('change', async (e) => {
    const archivo = e.target.files?.[0];
    $('#nuevo-columnas').hidden = true;
    msg('');
    if (!archivo) return;
    msg('Leyendo la planilla…');
    try {
      filas = (await leerPlanilla(archivo)).filter((f) => f.some((x) => x));
    } catch (err) {
      msg(err.message || 'No pude leer ese archivo.', true);
      return;
    }
    if (filas.length < 2) return msg('La planilla está vacía o tiene una sola fila.', true);
    archivoNombre = archivo.name;
    desde = filaTitulos(filas);
    const titulos = filas[desde];
    const ancho = Math.max(...filas.slice(desde, desde + 50).map((f) => f.length));
    const ejemplo = (i) => filas.slice(desde + 1).map((f) => f[i]).find((x) => x) || '';
    const opciones = (opcional) => [
      ...(opcional ? [new Option('— No tiene —', '')] : [new Option('Elegí una columna', '')]),
      ...Array.from({ length: ancho }, (_, i) => {
        const letra = (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
        const t = titulos[i] || '(sin título)';
        const ej = String(ejemplo(i)).slice(0, 28);
        return new Option(`${letra} · ${t}${ej ? ` (ej. ${ej})` : ''}`, String(i));
      }),
    ];
    const adivinadas = adivinarColumnas(titulos);
    for (const k of campos) {
      const sel = $('#col-' + k);
      sel.replaceChildren(...opciones(!['c', 'b'].includes(k)));
      sel.value = adivinadas[k] != null ? String(adivinadas[k]) : '';
    }
    $('#nuevo-nombre').value = archivo.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 30);
    $('#nuevo-columnas').hidden = false;
    msg('');
    vista();
  });
  campos.forEach((k) => $('#col-' + k).addEventListener('change', vista));

  $('#nuevo-crear').addEventListener('click', async () => {
    const nombre = $('#nuevo-nombre').value.trim();
    if (!nombre) return msg('Ponele un nombre al catálogo (por ejemplo, el del cliente).', true);
    const productos = armarProductos(filas, desde, columnas());
    if (!productos.length) return msg('No hay productos para cargar.', true);
    const { catalogos } = await chrome.storage.local.get({ catalogos: [] });
    // Mismo nombre que uno existente: se actualiza la lista y se conserva lo ya hecho.
    const existente = catalogos.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase());
    const id = existente?.id || `cat${Date.now().toString(36)}`;
    const dato = { id, nombre, carpeta: `${RAIZ}/${nombreCarpeta(nombre)}`, archivo: archivoNombre, cantidad: productos.length, fecha: new Date().toISOString() };
    const nuevos = existente ? catalogos.map((c) => (c.id === id ? dato : c)) : [...catalogos, dato];
    await chrome.storage.local.set({ [`${id}_lista`]: productos, catalogos: nuevos, modo: id });
    await cargarPropios();
    await cargarModo(id);
    $('#nuevo').hidden = true;
    $('#btn-nuevo').setAttribute('aria-expanded', 'false');
    $('#nuevo-archivo').value = '';
    $('#nuevo-columnas').hidden = true;
    msg('');
  });

  let confirmar = null;
  $('#borrar-catalogo').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    if (!MODOS[MODO]?.propio) return;
    if (!confirmar) {
      b.textContent = `¿Borrar «${MODOS[MODO].nombre}» y su progreso? Clic de nuevo (las fotos ya bajadas quedan)`;
      confirmar = setTimeout(() => {
        b.textContent = 'Borrar este catálogo';
        confirmar = null;
      }, 5000);
      return;
    }
    clearTimeout(confirmar);
    confirmar = null;
    b.textContent = 'Borrar este catálogo';
    const id = MODO;
    const { catalogos } = await chrome.storage.local.get({ catalogos: [] });
    const todo = await chrome.storage.local.get(null);
    await chrome.storage.local.remove(Object.keys(todo).filter((k) => k.startsWith(id + '_')));
    await chrome.storage.local.set({ catalogos: catalogos.filter((c) => c.id !== id), modo: 'web' });
    await cargarPropios();
    await cargarModo('web');
  });
}

// ---------- Deshacer última foto ----------
async function renderDeshacer() {
  const { ultima } = await chrome.storage.local.get({ ultima: null });
  const b = $('#deshacer');
  b.hidden = !ultima || ultima.modo !== MODO;
  if (!b.hidden) b.textContent = `↶ Deshacer última foto (${ultima.codigo})`;
}

// ---------- De dónde salieron tus fotos ----------
const NOMBRE_MOTOR = {
  ia: 'Google Modo IA',
  lens: 'Google Lens',
  google: 'Google Imágenes',
  ml: 'Mercado Libre',
  amazon: 'Amazon',
  web: 'Google (web)',
  otra: 'Otra página',
};
const MOTOR_AUTO = { ia: 'ia', lens: 'ia', google: 'google', ml: 'ml', amazon: 'amazon', web: 'web' };

function motorDeUrl(u = '') {
  if (/lens\.google|[?&](vsrid|lns_mode)=/.test(u)) return 'lens';
  if (/google\.[^/]+\/search/.test(u)) return /udm=50/.test(u) ? 'ia' : /tbm=isch|udm=2\b/.test(u) ? 'google' : 'web';
  if (/mercadoli[bv]re\./.test(u)) return 'ml';
  if (/amazon\./.test(u)) return 'amazon';
  return 'otra';
}

async function renderAnalisis() {
  const claves = Object.keys(MODOS).map((m) => clave('hechos', m));
  const r = await chrome.storage.local.get([...claves, 'autoBusqueda']);
  const cuenta = {};
  let total = 0;
  for (const k of claves)
    for (const h of Object.values(r[k] || {}))
      for (const f of h.fotos || []) {
        const m = f.motor || motorDeUrl(f.pagina);
        cuenta[m] = (cuenta[m] || 0) + 1;
        total++;
      }
  const orden = Object.entries(cuenta).sort((a, b) => b[1] - a[1]);
  const caja = $('#analisis');
  caja.hidden = total < 3;
  document.querySelectorAll('.buscadores [data-motor]').forEach((b) => b.classList.remove('preferido'));
  if (caja.hidden) return;

  const [top] = orden.filter(([m]) => m !== 'otra');
  $('#analisis-lista').replaceChildren(
    ...orden.map(([m, n]) => {
      const li = document.createElement('li');
      if (top && m === top[0]) li.className = 'top';
      const pct = Math.round((n / total) * 100);
      const barra = document.createElement('span');
      barra.className = 'barrita';
      barra.innerHTML = `<span style="width:${pct}%"></span>`;
      li.append(NOMBRE_MOTOR[m] || m, `${n} · ${pct}%`, barra);
      return li;
    }),
  );

  // La búsqueda que más fotos te dio queda marcada con ★ y se ofrece como la búsqueda automática.
  const usar = $('#analisis-usar');
  usar.hidden = true;
  if (!top || top[1] < 3) return;
  const boton = top[0] === 'lens' ? $('#btn-ia') : document.querySelector(`.buscadores [data-motor="${top[0]}"]`);
  boton?.classList.add('preferido');
  const auto = MOTOR_AUTO[top[0]];
  if (auto && (r.autoBusqueda || 'ia') !== auto) {
    usar.hidden = false;
    usar.dataset.motor = auto;
    usar.textContent = `Buscar el siguiente siempre en ${NOMBRE_MOTOR[auto]} (es la que más fotos te dio)`;
  }
}

async function init() {
  $('#pestanas').addEventListener('click', async (e) => {
    const t = e.target.closest('[data-modo]');
    if (!t || t.dataset.modo === MODO) return;
    await chrome.storage.local.set({ modo: t.dataset.modo });
    await cargarModo(t.dataset.modo);
  });
  iniciarNuevoCatalogo();

  const cambiarFiltro = async () => {
    const filtro = { m: $('#f-motivo').value, f: $('#f-familia').value, o: filtroDefecto().o };
    E.filtro = filtro;
    const sigue = LISTA.some((p) => p.c === E.actual && coincide(p, filtro));
    await guardarEstado({ filtro, actual: sigue ? E.actual : siguientePendiente(null) });
  };
  $('#f-motivo').addEventListener('change', cambiarFiltro);
  $('#f-familia').addEventListener('change', cambiarFiltro);

  document.querySelectorAll('[data-motor]').forEach((b) =>
    b.addEventListener('click', async () => {
      const m = b.dataset.motor;
      chrome.storage.local.set({ ultimoMotor: m === 'ia-datos' ? 'ia' : m === 'ia' && !LISTA.find((x) => x.c === E.actual)?.foto ? 'ia' : m });
      if (b.dataset.motor === 'ia-datos') {
        const p = LISTA.find((x) => x.c === E.actual);
        if (!p) return;
        const url = await chrome.runtime.sendMessage({ tipo: 'prepararIA', c: p.c, sinFoto: true });
        if (url) abrir(url);
        return;
      }
      if (b.dataset.motor === 'ia') {
        const p = LISTA.find((x) => x.c === E.actual);
        const foto = fotoActualUrl(p?.foto);
        if (MODO === 'llegada' && p) {
          // Foto del proveedor + todos los datos: content.js los pega en el Modo IA y envía la consulta.
          const url = await chrome.runtime.sendMessage({ tipo: 'prepararIA', c: p.c });
          if (url) abrir(url);
        } else if (foto) {
          // Se abre Lens con la foto y content.js pasa esa búsqueda al Modo IA apenas carga.
          await chrome.storage.local.set({ iaConFoto: Date.now() });
          abrir(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(foto)}`);
        } else {
          const q = $('#q').value.trim();
          if (q) abrir(urlBusqueda('ia', q));
        }
        return;
      }
      if (b.dataset.motor === 'lens') {
        const p = LISTA.find((x) => x.c === E.actual);
        const foto = fotoActualUrl(p?.foto);
        if (foto) abrir(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(foto)}`);
        return;
      }
      const q = $('#q').value.trim();
      if (q) abrir(urlBusqueda(b.dataset.motor, q));
    }),
  );
  $('#oem-botones').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-oem]');
    if (!b) return;
    chrome.storage.local.set({ ultimoMotor: 'google' });
    abrir(urlBusqueda('google', `"${b.dataset.oem}"`));
  });
  $('#q').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      chrome.storage.local.set({ ultimoMotor: 'google' });
      abrir(urlBusqueda('google', e.target.value.trim()));
    }
  });

  $('#saltar').addEventListener('click', () => guardarEstado({ actual: siguientePendiente(E.actual) || E.actual }));
  $('#anterior').addEventListener('click', () => guardarEstado({ actual: anterior(E.actual) }));

  $('#desmarcar').addEventListener('click', () => {
    const hechos = { ...E.hechos };
    delete hechos[E.actual];
    const huellas = Object.fromEntries(Object.entries(E.huellas).filter(([, c]) => c !== E.actual));
    guardarEstado({ hechos, huellas });
  });

  $('#exportar').addEventListener('click', exportar);
  $('#zip').addEventListener('click', bajarZip);

  $('#publicar').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    const { c, fecha } = $('#comparar').dataset;
    b.disabled = true;
    b.textContent = 'Publicando…';
    mensajeComparar('');
    const r = await chrome.runtime.sendMessage({ tipo: 'publicar', codigo: c, fecha }).catch(() => null);
    b.disabled = false;
    b.textContent = 'Publicar en la página';
    if (!r?.ok) {
      mensajeComparar(r?.error || 'No se pudo publicar.', 'error');
      if (r?.conectar) {
        abrirDesplegable('cuenta');
        scrollTo({ top: 0, behavior: 'smooth' });
        $('#nube-sesion').focus();
      }
      return;
    }
    HOY.delete(c);
  });

  $('#volver-anterior').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    const { c, fecha } = $('#comparar').dataset;
    b.disabled = true;
    const r = await chrome.runtime.sendMessage({ tipo: 'volverAnterior', codigo: c, fecha }).catch(() => null);
    b.disabled = false;
    if (!r?.ok) return mensajeComparar(r?.error || 'No se pudo volver a la anterior.', 'error');
    HOY.delete(c);
    mensajeComparar('Listo: volvió la foto anterior.', 'ok');
  });

  $('#igual-usar').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'Guardando…';
    const r = await chrome.runtime.sendMessage({ tipo: 'copiarFoto', url: b.dataset.url, pagina: b.dataset.pagina });
    b.disabled = false;
    b.textContent = 'Usar la misma foto';
    if (!r?.ok) $('#igual-texto').textContent = r?.error || 'No se pudo copiar la foto: buscala de nuevo.';
  });

  const { cuadrar } = await chrome.storage.local.get({ cuadrar: true });
  $('#cuadrar').checked = cuadrar;
  $('#cuadrar').addEventListener('change', (e) => chrome.storage.local.set({ cuadrar: e.target.checked }));
  const { revisarWeb } = await chrome.storage.local.get({ revisarWeb: true });
  $('#revisar-web').checked = revisarWeb;
  $('#revisar-web').addEventListener('change', (e) => chrome.storage.local.set({ revisarWeb: e.target.checked }));

  $('#deshacer').addEventListener('click', async () => {
    const r = await chrome.runtime.sendMessage({ tipo: 'deshacer' });
    const msg = $('#deshacer-msg');
    msg.hidden = false;
    msg.textContent = !r?.ok
      ? r?.error || 'No se pudo deshacer.'
      : r.nube
        ? `Listo, volviste a ${r.codigo}. Esa foto ya se había subido a la web: rechazala en Fotos pendientes.`
        : `Listo, volviste a ${r.codigo}${r.borrada ? ' y se borró la foto de la PC' : ''}. Buscá otra.`;
    clearTimeout(msg._t);
    msg._t = setTimeout(() => (msg.hidden = true), 8000);
  });

  $('#analisis-usar').addEventListener('click', async (e) => {
    const m = e.currentTarget.dataset.motor;
    if (!m) return;
    await chrome.storage.local.set({ autoBusqueda: m });
    $('#auto-busqueda').value = m;
    renderAnalisis();
  });

  let confirmar = null;
  $('#reiniciar').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    if (!confirmar) {
      b.textContent = '¿Seguro? Clic de nuevo';
      confirmar = setTimeout(() => {
        b.textContent = 'Reiniciar progreso';
        confirmar = null;
      }, 4000);
      return;
    }
    clearTimeout(confirmar);
    confirmar = null;
    b.textContent = 'Reiniciar progreso';
    E.hechos = {};
    await guardarEstado({ hechos: {}, huellas: {}, actual: siguientePendiente(null) });
  });

  chrome.storage.onChanged.addListener((cambios, area) => {
    if (area !== 'local') return;
    if ('catalogos' in cambios) cargarPropios().then(() => !MODOS[MODO] && cargarModo('web'));
    if ('ultima' in cambios || 'autoBusqueda' in cambios || Object.keys(cambios).some((k) => k.endsWith('hechos'))) {
      renderDeshacer();
      renderAnalisis();
      renderHoy();
    }
    if (cambios.modo?.newValue && cambios.modo.newValue !== MODO) {
      cargarModo(cambios.modo.newValue);
      return;
    }
    let cambio = false;
    for (const k of ['actual', 'hechos', 'huellas', 'filtro', 'extras']) {
      if (clave(k) in cambios) {
        const vacio = k === 'filtro' ? filtroDefecto() : k === 'actual' ? null : k === 'extras' ? [] : {};
        E[k] = cambios[clave(k)].newValue ?? vacio;
        if (k === 'extras') LISTA = conExtras();
        cambio = true;
      }
    }
    if (clave('hechos', otroModo()) in cambios) {
      OTROS_HECHOS = cambios[clave('hechos', otroModo())].newValue || {};
      cambio = true;
    }
    E.filtro = { ...filtroDefecto(), ...E.filtro };
    if (cambio) render();
  });

  // destino de las fotos
  $('#destino').addEventListener('change', async (e) => {
    await chrome.storage.local.set({ destino: e.target.value });
    renderNube();
  });
  const conectar = async () => {
    const pass = $('#nube-pass').value;
    if (!pass) return;
    $('#nube-msg').textContent = 'Conectando…';
    const r = await chrome.runtime.sendMessage({ tipo: 'conectar', password: pass });
    $('#nube-pass').value = '';
    $('#nube-msg').textContent = r?.ok ? '' : r?.error || 'No se pudo conectar.';
    await renderNube();
    if (r?.ok) abrirDesplegable(null); // conectado: se cierra el cuadro y queda sólo el ícono en verde
  };
  $('#nube-entrar').addEventListener('click', conectar);
  $('#nube-sesion').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    b.textContent = 'Conectando…';
    const r = await chrome.runtime.sendMessage({ tipo: 'conectarConSesion' }).catch(() => null);
    b.disabled = false;
    b.textContent = 'Conectar con mi sesión del admin';
    $('#nube-msg').textContent = r?.ok ? '' : r?.error || 'No se pudo conectar.';
  });
  $('#nube-pass').addEventListener('keydown', (e) => e.key === 'Enter' && conectar());
  $('#nube-salir').addEventListener('click', async () => {
    await chrome.storage.local.remove('nubeToken');
    renderNube();
  });
  chrome.storage.onChanged.addListener((cambios, area) => {
    if (area === 'local' && ('nubeToken' in cambios || 'destino' in cambios)) {
      renderNube();
      if ('nubeToken' in cambios) {
        HOY.clear();
        render();
      }
    }
  });

  // ícono de cuenta y ayuda "?": se abre uno a la vez
  $('#btn-cuenta').addEventListener('click', () => abrirDesplegable($('#cuenta').hidden ? 'cuenta' : null));
  $('#btn-ayuda').addEventListener('click', () => abrirDesplegable($('#ayuda').hidden ? 'ayuda' : null));

  // lupa
  try {
    CATALOGO = await (await fetch('catalogo.json')).json();
  } catch {
    CATALOGO = [];
  }
  let tLupa = null;
  $('#lupa').addEventListener('input', () => {
    clearTimeout(tLupa);
    tLupa = setTimeout(renderLupa, 120);
  });
  $('#lupa').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.target.value = '';
      $('#lupa-res').hidden = true;
    }
    if (e.key === 'Enter') {
      const primero = $('#lupa-res button[data-c]');
      if (primero) elegir(primero.dataset.c);
    }
  });
  $('#lupa-res').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]');
    if (b) elegir(b.dataset.c);
  });

  const { autoBusqueda } = await chrome.storage.local.get({ autoBusqueda: 'ia' });
  $('#auto-busqueda').value = autoBusqueda;
  $('#auto-busqueda').addEventListener('change', (e) => chrome.storage.local.set({ autoBusqueda: e.target.value }));
  renderDeshacer();
  renderAnalisis();
  renderHoy();

  await cargarPropios();
  const { modo } = await chrome.storage.local.get({ modo: 'web' });
  await cargarModo(modo);
}

init();
