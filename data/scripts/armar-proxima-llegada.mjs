// Arma la pestaña "Próxima llegada" de la extensión de fotos.
// Lee el Excel de faltantes del envío y las listas de embarque (PDF) de los proveedores,
// recorta la foto chica de cada producto y genera:
//   extension-fotos/lista-llegada.json
//   extension-fotos/llegada/<codigo>.jpg
//
// Uso: node data/scripts/armar-proxima-llegada.mjs [carpeta]   (por defecto ~/Desktop/extensión)
import * as mupdf from 'mupdf';
import XLSX from 'xlsx';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EXT = path.join(RAIZ, 'extension-fotos');
const SALIDA_FOTOS = path.join(EXT, 'llegada');
const CARPETA = process.argv[2] || path.join(os.homedir(), 'Desktop', 'extensión');
const ESCALA = 4; // las fotos del PDF son chicas: renderizar grande para no perder detalle

const norm = (s) => String(s ?? '').trim().toUpperCase().replace(/\s+/g, '');

// ---------- 1. Leer el PDF: filas con código y recorte de la foto ----------
function lineas(pg) {
  const out = [];
  pg.toStructuredText().walk({
    beginLine(b) { this.l = { b, t: '' }; },
    onChar(c) { this.l.t += c; },
    endLine() { out.push({ x0: this.l.b[0], y0: this.l.b[1], x1: this.l.b[2], y1: this.l.b[3], t: this.l.t.trim() }); },
  });
  return out;
}

async function recortar(pg, [x0, y0, x1, y1]) {
  const m = mupdf.Matrix.scale(ESCALA, ESCALA);
  const png = Buffer.from(pg.toPixmap(m, mupdf.ColorSpace.DeviceRGB, false).asPNG());
  const meta = await sharp(png).metadata();
  const r = {
    left: Math.max(0, Math.round(x0 * ESCALA)),
    top: Math.max(0, Math.round(y0 * ESCALA)),
  };
  r.width = Math.min(meta.width - r.left, Math.round((x1 - x0) * ESCALA));
  r.height = Math.min(meta.height - r.top, Math.round((y1 - y0) * ESCALA));
  if (r.width < 10 || r.height < 10) return null;
  try {
    const recorte = await sharp(png).extract(r).toBuffer();
    // sacar el blanco y las líneas de la tabla que hayan quedado en el borde
    const limpio = await sharp(recorte).trim({ background: '#ffffff', threshold: 30 }).toBuffer({ resolveWithObject: true });
    if (limpio.info.width < 12 || limpio.info.height < 8) return null;
    return limpio.data;
  } catch {
    return null;
  }
}

// ULY: código del proveedor arriba a la izquierda de la celda, foto debajo.
async function leerUly(archivo) {
  const doc = mupdf.Document.openDocument(fs.readFileSync(archivo), 'application/pdf');
  const filas = new Map();
  for (let p = 0; p < doc.countPages(); p++) {
    const pg = doc.loadPage(p);
    const ls = lineas(pg);
    const fin = pg.getBounds()[3] - 20;
    const codigos = ls.filter((l) => l.x0 < 30 && l.x1 < 90 && /^[A-Z0-9][A-Z0-9-]{3,}$/.test(l.t) && /\d/.test(l.t)).sort((a, b) => a.y0 - b.y0);
    for (let i = 0; i < codigos.length; i++) {
      const c = codigos[i];
      const abajo = i + 1 < codigos.length ? codigos[i + 1].y0 - 2 : Math.min(fin, c.y0 + 46);
      const desc = ls.filter((l) => l.x0 > 85 && l.x0 < 120 && l.y0 >= c.y0 - 2 && l.y0 < abajo).map((l) => l.t).join(' ');
      if (filas.has(norm(c.t))) continue;
      filas.set(norm(c.t), { proveedor: 'ULY', desc, foto: await recortar(pg, [18.5, c.y1 + 1, 87.5, abajo - 2]) });
    }
  }
  return filas;
}

// EASTAR: código Logbelts (7 dígitos) a la izquierda, foto en la columna PHOTO, modelo al lado.
async function leerEastar(archivo) {
  const doc = mupdf.Document.openDocument(fs.readFileSync(archivo), 'application/pdf');
  const porCodigo = new Map();
  const porModelo = new Map();
  for (let p = 0; p < doc.countPages(); p++) {
    const pg = doc.loadPage(p);
    const ls = lineas(pg);
    const codigos = ls.filter((l) => l.x0 > 35 && l.x0 < 50 && /^\d{7}$/.test(l.t)).sort((a, b) => a.y0 - b.y0);
    for (let i = 0; i < codigos.length; i++) {
      const c = codigos[i];
      const cy = (c.y0 + c.y1) / 2;
      const ant = i > 0 ? (codigos[i - 1].y0 + codigos[i - 1].y1) / 2 : cy - 44;
      const sig = i + 1 < codigos.length ? (codigos[i + 1].y0 + codigos[i + 1].y1) / 2 : cy + 44;
      const arriba = cy - Math.min(21, (cy - ant) / 2 - 1);
      const abajo = cy + Math.min(21, (sig - cy) / 2 - 1);
      const modelo = ls.find((l) => l.x0 > 180 && l.x0 < 200 && Math.abs((l.y0 + l.y1) / 2 - cy) < 8)?.t || '';
      const desc = ls.filter((l) => l.x0 > 245 && l.x0 < 260 && l.y0 > arriba - 2 && l.y1 < abajo + 2).map((l) => l.t).join(' ');
      if (porCodigo.has(c.t)) continue;
      const fila = { proveedor: 'Eastar', modelo, desc, foto: await recortar(pg, [101, arriba, 184, abajo]) };
      porCodigo.set(c.t, fila);
      if (modelo && !porModelo.has(norm(modelo))) porModelo.set(norm(modelo), fila);
    }
  }
  return { porCodigo, porModelo };
}

// ---------- 2. Marca y familia aproximadas a partir del texto en inglés ----------
const MARCAS = [
  ['STIHL', /\bSTIHL\b|\bSTL\b|\bST\s?(MS|FS|BR|TS)|^ST[A-Z]{2}\d/], ['Husqvarna', /HUSQ|\bHUS\b|^HU[A-Z]{2}\d/],
  ['Honda', /HONDA|^HD[A-Z]{2}\d/], ['Kohler', /KOHLER|^KH[A-Z]{2}\d/], ['Briggs & Stratton', /BRIGGS|B&S|^BS[A-Z]{2}\d/],
  ['Robin / Subaru', /ROBIN|SUBARU|^RB[A-Z]{2}\d/], ['Wacker', /WACKER|^WM[A-Z]{2}\d/], ['John Deere', /JOHN DEERE/],
  ['Kawasaki', /KAWASAKI|^KW/], ['Zama', /\bZAMA\b|^ZM/], ['Walbro', /WALBRO|^WB/], ['Oleo-Mac', /OLEO/],
  ['Loncin', /LONCIN|^LX/], ['Rato', /\bRATO\b/], ['MTD', /\bMTD\b|^MT[A-Z]{2}\d/], ['Zenoah', /ZENOAH|^ZE/],
  ['Generac', /GENERAC/], ['Yamaha', /YAMAHA/], ['Tillotson', /TILLOT/], ['Echo', /\bECHO\b/],
];
const TIPOS = [
  ['Carburadores', /CARBURET|CARBURADOR|^[A-Z]{2}(BC|CS|BL|LM|RM|GE)\d/], ['Filtros de aire', /AIR FILTER|AIR CLEANER|^[A-Z]{2}AF\d/],
  ['Filtros de combustible', /FUEL FILTER|^[A-Z]{2}FF\d/], ['Filtros de aceite', /OIL FILTER|^[A-Z]{2}OF\d/],
  ['Kits de reparación', /REPAIR KIT|GASKET|DIAPHRAGM|^[A-Z]{2}RP\d/], ['Cuchillas', /BLADE/], ['Correas', /BELT/],
  ['Arranques', /RECOIL|STARTER|CRANK/], ['Encendido', /IGNITION/], ['Dirección', /STEERING/], ['Cables', /CABLE/],
  ['Limas', /FILE/], ['Herramientas de limpieza', /CLEAN TOOL|PCS SET/],
];
// Palabra que se suma al texto de búsqueda según el tipo (sin ella Google no sabe qué es "Husqvarna 128R").
const PALABRA_TIPO = {
  Carburadores: ['carburador', /CARBURE|CARBURAD/], 'Filtros de aire': ['filtro de aire', /AIR FILTER|FILTRO DE AIRE/],
  'Filtros de combustible': ['filtro de combustible', /FUEL FILTER|FILTRO DE COMB/], 'Filtros de aceite': ['filtro de aceite', /OIL FILTER|FILTRO DE ACEITE/],
  'Kits de reparación': ['kit de reparación', /REPAIR KIT|KIT DE REPAR/], Cuchillas: ['cuchilla', /BLADE|CUCHILLA/], Correas: ['correa', /BELT|CORREA/],
  Arranques: ['arranque', /STARTER|RECOIL|ARRANQUE/], Encendido: ['bobina de encendido', /IGNITION|ENCENDIDO/], Cables: ['cable', /CABLE/], Limas: ['lima', /\bFILE\b|\bLIMA\b/],
};
const textoBusqueda = (prov, desc, familia) => {
  const t = PALABRA_TIPO[familia];
  const tipo = t && !t[1].test(String(desc || '').toUpperCase()) ? t[0] : '';
  return [tipo, desc, prov].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
};
const detectar = (tabla, ...textos) => {
  for (const t of textos) for (const [n, re] of tabla) if (t && re.test(String(t).toUpperCase())) return n;
  return null;
};

// ---------- 3. Juntar todo ----------
const archivos = fs.readdirSync(CARPETA);
const excel = archivos.find((f) => /\.xlsx$/i.test(f) && /faltante/i.test(f));
if (!excel) throw new Error(`No encontré el Excel de faltantes en ${CARPETA}`);
const pdfUly = archivos.find((f) => /^ULY.*\.pdf$/i.test(f));
const pdfEastar = archivos.find((f) => /^EASTAR.*\.pdf$/i.test(f));

const uly = pdfUly ? await leerUly(path.join(CARPETA, pdfUly)) : new Map();
const eastar = pdfEastar ? await leerEastar(path.join(CARPETA, pdfEastar)) : { porCodigo: new Map(), porModelo: new Map() };
console.log(`PDF ULY: ${uly.size} productos · PDF Eastar: ${eastar.porCodigo.size} productos`);

const wb = XLSX.readFile(path.join(CARPETA, excel));
const filas = (hoja) => (wb.Sheets[hoja] ? XLSX.utils.sheet_to_json(wb.Sheets[hoja], { defval: null }) : []);

const lista = [];
const vistos = new Set();
function agregar({ c, prov, desc, cant, obs, pl }) {
  c = String(c ?? '').trim();
  if (!c || vistos.has(c)) return;
  vistos.add(c);
  const texto = [desc, pl?.desc].filter(Boolean).join(' ');
  const descLarga = pl?.desc && pl.desc.length > String(desc || '').length ? pl.desc : desc || pl?.desc || '';
  const f = detectar(TIPOS, prov, texto) || 'Otros';
  lista.push({
    c,
    n: descLarga || prov || c,
    b: textoBusqueda(prov, descLarga, f),
    f,
    s: pl?.proveedor || 'Sin lista de embarque',
    m: pl?.foto ? 'referencia' : 'sin_foto',
    mk: detectar(MARCAS, texto, prov),
    prov: prov || null,
    cant: cant ?? null,
    nota: [prov ? `Código proveedor: ${prov}` : '', cant ? `Vienen ${cant} u.` : '', obs || ''].filter(Boolean).join(' · '),
    foto: null,
    _foto: pl?.foto || null,
    v: 0,
    o: [],
  });
}

for (const r of filas('PL depósito - faltantes')) {
  const prov = r['Código proveedor'] == null ? '' : String(r['Código proveedor']).trim();
  const pl = uly.get(norm(prov)) || eastar.porCodigo.get(String(r['Código Logbelts']).trim()) || null;
  agregar({ c: r['Código Logbelts'], prov, desc: r['Descripción'], cant: r['Cantidad total (pcs)'], pl });
}
for (const r of filas('Eastar - faltantes')) {
  const modelo = r['Modelo'] == null ? '' : String(r['Modelo']).trim();
  const pl = eastar.porCodigo.get(String(r['Código Logbelts']).trim()) || eastar.porModelo.get(norm(modelo)) || null;
  agregar({ c: r['Código Logbelts'], prov: modelo, desc: pl?.desc || '', cant: r['Cantidad total (pcs)'], obs: r['Observación'], pl: pl && { ...pl, proveedor: 'Eastar' } });
}

// ---------- 4. Guardar fotos y lista ----------
fs.rmSync(SALIDA_FOTOS, { recursive: true, force: true });
fs.mkdirSync(SALIDA_FOTOS, { recursive: true });
for (const p of lista) {
  if (p._foto) {
    const archivo = `${p.c}.jpg`;
    await sharp(p._foto).flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toFile(path.join(SALIDA_FOTOS, archivo));
    p.foto = `llegada/${archivo}`;
  }
  delete p._foto;
}
fs.writeFileSync(path.join(EXT, 'lista-llegada.json'), JSON.stringify(lista));

const conFoto = lista.filter((p) => p.foto).length;
console.log(`Listo: ${lista.length} productos en "Próxima llegada" (${conFoto} con foto de referencia del proveedor, ${lista.length - conFoto} sin foto).`);
const sin = lista.filter((p) => !p.foto).map((p) => `${p.c} ${p.prov || ''}`);
if (sin.length) console.log('Sin foto en los PDF:', sin.join(' | '));
