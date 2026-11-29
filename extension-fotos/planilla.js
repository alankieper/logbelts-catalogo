// Lee una planilla (.xlsx de Excel o .csv) y devuelve sus filas: [['Código', 'Descripción', ...], ['2101001', 'Cilindro', ...]].
// Sin librerías: el .xlsx es un .zip con archivos XML adentro; se descomprime con el navegador.

async function leerPlanilla(archivo) {
  const nombre = archivo.name.toLowerCase();
  if (nombre.endsWith('.xls')) throw new Error('Ese es un Excel viejo (.xls). Abrilo en Excel y guardalo como .xlsx (o .csv) y probá de nuevo.');
  const datos = new Uint8Array(await archivo.arrayBuffer());
  const esZip = datos[0] === 0x50 && datos[1] === 0x4b;
  if (esZip) return leerXlsx(datos);
  return leerCsv(new TextDecoder(utf8Valido(datos) ? 'utf-8' : 'windows-1252').decode(datos));
}

function utf8Valido(datos) {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(datos);
    return true;
  } catch {
    return false;
  }
}

// ---------- CSV ----------
function leerCsv(texto) {
  texto = texto.replace(/^﻿/, '');
  const primera = texto.split(/\r?\n/, 1)[0];
  const sep = [';', '\t', ','].sort((a, b) => primera.split(b).length - primera.split(a).length)[0];
  const filas = [];
  let fila = [];
  let celda = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (ch === '"') comillas = false;
      else celda += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) {
      fila.push(celda);
      celda = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = '';
    } else celda += ch;
  }
  if (celda || fila.length) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas.map((f) => f.map((c) => c.trim()));
}

// ---------- XLSX ----------
async function archivosZip(datos) {
  const dv = new DataView(datos.buffer, datos.byteOffset, datos.byteLength);
  let fin = -1;
  for (let i = datos.length - 22; i >= Math.max(0, datos.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error('El archivo no se puede abrir: no parece un Excel válido.');
  const cuantos = dv.getUint16(fin + 10, true);
  let p = dv.getUint32(fin + 16, true);
  const salida = {};
  for (let k = 0; k < cuantos; k++) {
    const metodo = dv.getUint16(p + 10, true);
    const tam = dv.getUint32(p + 20, true);
    const largoNombre = dv.getUint16(p + 28, true);
    const largoExtra = dv.getUint16(p + 30, true);
    const largoComent = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nombre = new TextDecoder().decode(datos.subarray(p + 46, p + 46 + largoNombre));
    salida[nombre] = async () => {
      const ini = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      const bruto = datos.subarray(ini, ini + tam);
      if (metodo === 0) return new TextDecoder().decode(bruto);
      const flujo = new Blob([bruto]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(flujo).text();
    };
    p += 46 + largoNombre + largoExtra + largoComent;
  }
  return salida;
}

const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
const hijos = (el, nombre) => [...el.getElementsByTagName('*')].filter((x) => x.localName === nombre);

function columnaDe(ref) {
  let n = 0;
  for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

async function leerXlsx(datos) {
  const zip = await archivosZip(datos);
  // primera hoja del libro
  let hoja = 'xl/worksheets/sheet1.xml';
  if (zip['xl/workbook.xml'] && zip['xl/_rels/workbook.xml.rels']) {
    const libro = xml(await zip['xl/workbook.xml']());
    const primera = hijos(libro, 'sheet')[0];
    const rid = primera?.getAttribute('r:id') || [...(primera?.attributes || [])].find((a) => a.localName === 'id')?.value;
    const rels = xml(await zip['xl/_rels/workbook.xml.rels']());
    const rel = hijos(rels, 'Relationship').find((r) => r.getAttribute('Id') === rid);
    if (rel) {
      const destino = rel.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, '');
      if (zip['xl/' + destino]) hoja = 'xl/' + destino;
    }
  }
  if (!zip[hoja]) throw new Error('No encontré ninguna hoja dentro del Excel.');

  const textos = [];
  if (zip['xl/sharedStrings.xml']) {
    const ss = xml(await zip['xl/sharedStrings.xml']());
    for (const si of hijos(ss, 'si')) textos.push(hijos(si, 't').map((t) => t.textContent).join(''));
  }

  const doc = xml(await zip[hoja]());
  const filas = [];
  for (const fila of hijos(doc, 'row')) {
    const salida = [];
    for (const c of hijos(fila, 'c')) {
      const col = columnaDe(c.getAttribute('r') || '');
      const tipo = c.getAttribute('t');
      const v = hijos(c, 'v')[0]?.textContent ?? '';
      let valor;
      if (tipo === 's') valor = textos[Number(v)] ?? '';
      else if (tipo === 'inlineStr') valor = hijos(c, 't').map((t) => t.textContent).join('');
      else if (tipo === 'b') valor = v === '1' ? 'VERDADERO' : 'FALSO';
      else valor = /^-?\d+\.0+$/.test(v) ? v.replace(/\.0+$/, '') : v;
      salida[col >= 0 ? col : salida.length] = String(valor).trim();
    }
    const r = Number(fila.getAttribute('r')) - 1;
    filas[r >= 0 ? r : filas.length] = Array.from(salida, (x) => x ?? '');
  }
  return Array.from(filas, (x) => x ?? []);
}

// ---------- de filas a productos ----------
const PISTAS = {
  c: /c[oó]d|sku|^ref|art[ií]culo\s*n|n[uú]mero de parte|part ?n|^id$|^item$/i,
  b: /desc|nombre|producto|detalle|art[ií]culo|t[ií]tulo|name/i,
  f: /familia|categor|rubro|l[ií]nea|grupo/i,
  s: /sub/i,
  mk: /marca|brand|fabricante/i,
  foto: /foto|imagen|image|url|link/i,
};

// Fila de títulos: la primera con al menos dos celdas escritas.
function filaTitulos(filas) {
  const i = filas.findIndex((f) => f.filter((x) => x).length >= 2);
  return i < 0 ? 0 : i;
}

function adivinarColumnas(titulos) {
  const usadas = new Set();
  const elegida = {};
  for (const campo of ['s', 'c', 'mk', 'foto', 'f', 'b']) {
    const i = titulos.findIndex((t, k) => t && !usadas.has(k) && PISTAS[campo].test(t) && !(campo === 'f' && /sub/i.test(t)));
    if (i >= 0) {
      elegida[campo] = i;
      usadas.add(i);
    }
  }
  return elegida;
}

function armarProductos(filas, desde, col) {
  const vistos = new Set();
  const productos = [];
  for (const f of filas.slice(desde + 1)) {
    const c = String(f[col.c] ?? '').trim();
    if (!c || vistos.has(c)) continue;
    vistos.add(c);
    const nombre = String(f[col.b] ?? '').trim() || c;
    const marca = col.mk != null ? String(f[col.mk] ?? '').trim() : '';
    const foto = col.foto != null ? String(f[col.foto] ?? '').trim() : '';
    productos.push({
      c,
      n: nombre,
      b: marca && !nombre.toLowerCase().includes(marca.toLowerCase()) ? `${nombre} ${marca}` : nombre,
      f: col.f != null ? String(f[col.f] ?? '').trim() || 'Sin familia' : '',
      s: col.s != null ? String(f[col.s] ?? '').trim() : '',
      mk: marca || null,
      foto: /^https?:\/\//.test(foto) ? foto : null,
      m: /^https?:\/\//.test(foto) ? 'mejorar' : 'sin_foto',
      v: 0,
      o: [],
    });
  }
  return productos;
}
