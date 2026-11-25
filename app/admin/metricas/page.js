import '../admin-extra.css';
import AdminHeader from '../AdminHeader';
import { leerEventos, leerVisitas, leerUltimaActividadPorVisitante, contarEstadisticas, leerPeriodoAnterior } from '../../../lib/eventos';
import { usuarioPanel } from '../../../lib/sesionServidor';
import { puede } from '../../../lib/usuariosAdmin';
import { coordsDeCiudad, PROVINCIA_POR_CODIGO } from '../../../lib/geoCiudad';
import MapaVisitas from './MapaVisitas';
import { leerAjustes } from '../../../lib/ajustes';
import { datosDemo } from '../../../lib/metricasDemo';
import { leerTodosRaw } from '../../../lib/catalogo';
import { leerVisitantes } from '../../../lib/visitantes';
import { reiniciarEstadisticasAccion } from '../configActions';
import { normalizarCiudad } from './mapaArgentina';
import { provinciaDePunto } from '../../../lib/mapaArgentinaReal';

/* ---- íconos chicos para las tarjetas de KPI ---- */
const trazo = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' };
const IconoPersona = () => (
  <svg viewBox="0 0 24 24" {...trazo} aria-hidden="true"><circle cx="12" cy="8" r="3.4" /><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7" /></svg>
);
const IconoLupa = () => (
  <svg viewBox="0 0 24 24" {...trazo} aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
const IconoCaja = () => (
  <svg viewBox="0 0 24 24" {...trazo} aria-hidden="true"><path d="M3 8l9-5 9 5-9 5-9-5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></svg>
);

const PAISES = {
  AR: 'Argentina', UY: 'Uruguay', CL: 'Chile', BR: 'Brasil', PY: 'Paraguay', BO: 'Bolivia',
  PE: 'Perú', CO: 'Colombia', MX: 'México', EC: 'Ecuador', VE: 'Venezuela', US: 'Estados Unidos',
  ES: 'España', DE: 'Alemania', CN: 'China',
};
const nombrePais = (c) => (c ? PAISES[c] || c : 'Desconocido');

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const RANGOS = [
  { d: 7, label: '7 días' },
  { d: 30, label: '30 días' },
  { d: 90, label: '90 días' },
];

function fmt(n) {
  return (n || 0).toLocaleString('es-AR');
}
function diaISO(d) {
  return new Date(d).toISOString().slice(0, 10);
}
function etiquetaDia(iso) {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/* ---- barras verticales (serie por día), animadas: arrancan en 0 y crecen al cargar ---- */
function BarrasDias({ dias, series }) {
  const W = 720, H = 190, padB = 22, padL = 6, padT = 8;
  // sin datos no se dibuja una grilla vacía que parece rota
  const total = dias.reduce((s, k) => s + series.reduce((a, ser) => a + (ser.data[k] || 0), 0), 0);
  if (!total) {
    return <p className="mvacio">Todavía no hay suficientes datos para graficar esta tendencia.</p>;
  }
  const base = padT + (H - padT - padB);
  const max = Math.max(1, ...dias.map((k) => series.reduce((s, ser) => s + (ser.data[k] || 0), 0)));
  const bw = (W - padL * 2) / dias.length;
  const paso = Math.ceil(dias.length / 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mchart" role="img" aria-label="Actividad por día">
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={padL} x2={W - padL} y1={padT + (H - padT - padB) * (1 - f)} y2={padT + (H - padT - padB) * (1 - f)} className="grid" />
      ))}
      {dias.map((k, i) => {
        let acc = 0;
        return (
          <g key={k} transform={`translate(${padL + i * bw},0)`}>
            {series.map((ser) => {
              const v = ser.data[k] || 0;
              const h = ((H - padT - padB) * v) / max;
              const y = base - acc - h;
              acc += h;
              if (!v) return null;
              return (
                <rect
                  key={ser.key}
                  className="mbar"
                  data-final-h={h.toFixed(2)}
                  data-final-y={y.toFixed(2)}
                  x={bw * 0.15} y={base} width={bw * 0.7} height={0}
                  fill={ser.color} rx="1.5"
                >
                  <title>{`${ser.label}: ${v} · ${etiquetaDia(k)}`}</title>
                </rect>
              );
            })}
            {i % paso === 0 ? (
              <text x={bw / 2} y={H - 7} textAnchor="middle" className="axis">{etiquetaDia(k)}</text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/* ---- barras horizontales (ranking), animadas: arrancan en 0 y crecen al cargar ---- */
function Ranking({ filas, color = 'var(--brand-ink)', href }) {
  const max = Math.max(1, ...filas.map((f) => f.n));
  if (!filas.length) return <p className="mut">Sin datos todavía.</p>;
  return (
    <ul className="mrank">
      {filas.map((f, i) => (
        <li key={f.k + i}>
          <span className="mrank-lbl">
            {href ? <a href={href(f)}>{f.label}</a> : f.label}
          </span>
          <span className="mrank-bar">
            <span className="bar-fill" data-final-w={((f.n / max) * 100).toFixed(1)} style={{ width: '0%', background: color }} />
          </span>
          <span className="mrank-n">{fmt(f.n)}</span>
        </li>
      ))}
    </ul>
  );
}

/* ---- podio: top 3 destacado (oro/plata/bronce) + lista compacta numerada del 4 en adelante ---- */
const MEDALLAS = [
  { clase: 'oro', nombre: 'Primer puesto' },
  { clase: 'plata', nombre: 'Segundo puesto' },
  { clase: 'bronce', nombre: 'Tercer puesto' },
];
function Podio({ filas, href, unidad, chip = 'azul' }) {
  if (!filas.length) return <p className="mut">Sin datos todavía.</p>;
  const top = filas.slice(0, 3).map((f, i) => ({ ...f, puesto: i + 1, medalla: MEDALLAS[i] }));
  // se ve 2 · 1 · 3, con el primero en el centro y más alto
  const escalones = top.length === 3 ? [top[1], top[0], top[2]] : top;
  const resto = filas.slice(3);
  return (
    <>
      <ol className={`mpodio mpodio--${top.length}`} aria-label="Los 3 primeros">
        {escalones.map((f) => (
          <li key={f.k} className={`mpodio-item mpodio-item--${f.medalla.clase}`} style={{ '--d': `${(f.puesto - 1) * 110}ms` }}>
            <a href={href(f)} className="mpodio-link">
              <span className="mpodio-medalla" aria-label={f.medalla.nombre}>{f.puesto}</span>
              <span className="mpodio-cod">{f.k}</span>
              <span className="mpodio-nom" title={f.titulo}>{f.titulo}</span>
              <span className="mpodio-n">{fmt(f.n)}</span>
              <span className="mpodio-u">{unidad}</span>
            </a>
          </li>
        ))}
      </ol>
      {resto.length ? (
        <ol className="mlista" start={4}>
          {resto.map((f, i) => (
            <li key={f.k} style={{ '--d': `${330 + i * 40}ms` }}>
              <span className="mlista-pos">{i + 4}</span>
              <a href={href(f)} className="mlista-nom" title={f.label}>
                <span className="mlista-cod">{f.k}</span> {f.titulo}
              </a>
              <span className={`mchip mchip--${chip}`}>{fmt(f.n)}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

/* ---- clientes más activos: tarjetas tipo leaderboard (avatar con iniciales) ---- */
const AVATARES = ['azul', 'verde', 'violeta', 'ambar', 'turquesa', 'coral'];
function iniciales(nombre = '') {
  const pal = nombre.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((p) => p && !/^(de|del|la|las|el|los|y|srl|sa|sas)$/i.test(p));
  return ((pal[0]?.[0] || '?') + (pal[1]?.[0] || '')).toUpperCase();
}
function TarjetasClientes({ filas }) {
  if (!filas.length) return <p className="mut">Sin datos todavía.</p>;
  return (
    <ol className="mclientes">
      {filas.map((f, i) => (
        <li key={f.k} style={{ '--d': `${i * 50}ms` }}>
          <a href={`/admin/visitantes/${encodeURIComponent(f.k)}`} className="mcli">
            <span className="mcli-pos">{i + 1}</span>
            <span className={`mcli-av mcli-av--${AVATARES[i % AVATARES.length]}`} aria-hidden="true">{iniciales(f.empresa)}</span>
            <span className="mcli-txt">
              <span className="mcli-nom">{f.empresa}</span>
              <span className="mcli-tel">{f.telefono || 'Sin teléfono'}</span>
            </span>
            <span className="mcli-num">
              <b>{fmt(f.n)}</b>
              <small>{f.n === 1 ? 'acción' : 'acciones'}</small>
            </span>
            <span className="mcli-ir" aria-hidden="true">›</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

/* ---- gráfico de torta: mezcla de tipos de actividad, animado (crece el arco) ---- */
function Donut({ segmentos, size = 148, grosor = 20, unidad = 'eventos', porcentaje = false, etiqueta = 'Mezcla de actividad' }) {
  const total = segmentos.reduce((s, x) => s + x.v, 0);
  const r = (size - grosor) / 2;
  const c = 2 * Math.PI * r;
  if (!total) return <p className="mut">Sin datos todavía.</p>;
  let acc = 0;
  const arcos = segmentos.filter((s) => s.v > 0).map((s) => {
    const frac = s.v / total;
    const len = frac * c;
    const offset = -acc;
    acc += len;
    return { ...s, len, offset };
  });
  return (
    <div className="mdonut-row">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="mdonut-svg" role="img" aria-label={etiqueta}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={grosor} />
        {arcos.map((a) => (
          <circle
            key={a.label}
            className="mdonut-seg"
            cx={size / 2} cy={size / 2} r={r} fill="none"
            stroke={a.color} strokeWidth={grosor}
            strokeDasharray={`0 ${c.toFixed(2)}`}
            data-final-dash={`${a.len.toFixed(2)} ${(c - a.len).toFixed(2)}`}
            strokeDashoffset={a.offset.toFixed(2)}
          >
            <title>{`${a.label}: ${fmt(a.v)}`}</title>
          </circle>
        ))}
        <g className="mdonut-total">
          <text x={size / 2} y={size / 2 - 4} textAnchor="middle"><tspan className="n">{fmt(total)}</tspan></text>
          <text x={size / 2} y={size / 2 + 13} textAnchor="middle"><tspan className="l">{unidad}</tspan></text>
        </g>
      </svg>
      <ul className="mdonut-legend">
        {segmentos.map((s) => (
          <li key={s.label}>
            <i style={{ background: s.color }} />
            <span className="mdonut-lbl">{s.label}</span>
            <b>{fmt(s.v)}{porcentaje ? <small> · {Math.round((s.v / total) * 100)}%</small> : null}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---- rosa de los vientos: de dónde llegó la gente, en pétalos en vez de barras ---- */
function RosaVientos({ filas }) {
  const COLORES = ['var(--brand-ink)', 'var(--ok)', 'var(--warn)', 'var(--accent2)'];
  if (!filas.length) return <p className="mut">Sin datos todavía.</p>;
  const SZ = 190, cx = SZ / 2, cy = SZ / 2, R = 72;
  const maxN = Math.max(...filas.map((f) => f.n));
  const n = filas.length;
  const petalo = (r, a0, a1) => {
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const grande = a1 - a0 > Math.PI ? 1 : 0;
    return `M${cx.toFixed(1)},${cy.toFixed(1)} L${x0.toFixed(1)},${y0.toFixed(1)} A${r.toFixed(1)},${r.toFixed(1)} 0 ${grande} 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z`;
  };
  return (
    <div className="mrose-row">
      <svg viewBox={`0 0 ${SZ} ${SZ}`} width={SZ} height={SZ} className="mrose-svg" role="img" aria-label="De dónde llegó la gente">
        <circle cx={cx} cy={cy} r={R} className="mrose-ring" />
        <circle cx={cx} cy={cy} r={R * 0.5} className="mrose-ring" />
        {filas.map((f, i) => {
          const a0 = (i / n) * 2 * Math.PI - Math.PI / 2;
          const a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
          const rf = Math.max(10, R * Math.sqrt(f.n / maxN));
          return (
            <path
              key={f.k}
              className="mrose-petal"
              d={petalo(1, a0, a1)}
              data-final-d={petalo(rf, a0, a1)}
              fill={COLORES[i % COLORES.length]}
            >
              <title>{`${f.label}: ${fmt(f.n)}`}</title>
            </path>
          );
        })}
      </svg>
      <ul className="mdonut-legend">
        {filas.map((f, i) => (
          <li key={f.k}><i style={{ background: COLORES[i % COLORES.length] }} />{f.label}<b>{fmt(f.n)}</b></li>
        ))}
      </ul>
    </div>
  );
}

/* ---- comparación con el período anterior: ↑ 12 % / ↓ 5 % ---- */
function Cambio({ ahora, antes }) {
  if (!antes && !ahora) return null;
  if (!antes) return <span className="mcambio mcambio--sube" title="El período anterior no tenía datos">nuevo</span>;
  const pct = Math.round(((ahora - antes) / antes) * 100);
  if (pct === 0) return <span className="mcambio" title={`Igual que el período anterior (${fmt(antes)})`}>= igual</span>;
  return (
    <span className={`mcambio ${pct > 0 ? 'mcambio--sube' : 'mcambio--baja'}`} title={`Período anterior: ${fmt(antes)}`}>
      {pct > 0 ? '↑' : '↓'} {Math.abs(pct)}%
    </span>
  );
}

/* ---- días y horarios: grilla de 7 días × 24 horas, más oscuro = más gente ---- */
const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
function Horarios({ visitas }) {
  const grilla = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const v of visitas) {
    // hora de Argentina (UTC-3, sin horario de verano)
    const d = new Date(new Date(v.creado).getTime() - 3 * 3600000);
    grilla[(d.getUTCDay() + 6) % 7][d.getUTCHours()] += 1;
  }
  const max = Math.max(1, ...grilla.flat());
  if (!visitas.length) return <p className="mut">Sin datos todavía.</p>;
  let mejor = { d: 0, h: 0, n: -1 };
  grilla.forEach((fila, d) => fila.forEach((n, h) => { if (n > mejor.n) mejor = { d, h, n }; }));
  return (
    <>
      <div className="mhoras" role="img" aria-label="Visitas por día de la semana y hora">
        <span />
        {Array.from({ length: 24 }, (_, h) => <span key={h} className="mhoras-h">{h % 3 === 0 ? h : ''}</span>)}
        {grilla.map((fila, d) => (
          <div key={d} className="mhoras-fila">
            <span className="mhoras-d">{DIAS_SEMANA[d]}</span>
            {fila.map((n, h) => (
              <span key={h} className="mhoras-c" style={{ '--f': n ? (0.15 + 0.85 * (n / max)).toFixed(2) : 0 }} title={`${DIAS_SEMANA[d]} ${h}:00 a ${h + 1}:00 · ${n} ${n === 1 ? 'visita' : 'visitas'}`} />
            ))}
          </div>
        ))}
      </div>
      <p className="mut" style={{ marginTop: 10 }}>
        El momento con más gente: <b>{['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados', 'domingos'][mejor.d]} de {mejor.h} a {mejor.h + 1} h</b>. Buen horario para publicar o mandar promociones.
      </p>
    </>
  );
}

/* ---- camino hasta el pedido: entraron → buscaron → miraron un producto → agregaron → enviaron ---- */
function Embudo({ pasos }) {
  const max = Math.max(1, pasos[0]?.n || 0);
  return (
    <ol className="membudo">
      {pasos.map((p, i) => (
        <li key={p.t}>
          <span className="membudo-t">{p.t}</span>
          <span className="membudo-bar"><span className="bar-fill" data-final-w={((p.n / max) * 100).toFixed(1)} style={{ width: '0%' }} /></span>
          <span className="membudo-n">{fmt(p.n)}{i > 0 && pasos[0].n ? <small> · {Math.round((p.n / pasos[0].n) * 100)}%</small> : null}</span>
        </li>
      ))}
    </ol>
  );
}

const fechaCorta = (iso) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });

export default async function Metricas({ searchParams }) {
  const yo = await usuarioPanel();
  const ver = (k) => puede(yo, k);
  const dias = RANGOS.some((r) => String(r.d) === searchParams?.d) ? Number(searchParams.d) : 30;
  let [eventos, visitas, productos, visitantes, ultimaActividad, acumulado, ajustes, anterior] = await Promise.all([
    leerEventos(dias), leerVisitas(dias), leerTodosRaw(), leerVisitantes(), leerUltimaActividadPorVisitante(),
    contarEstadisticas(), leerAjustes(), ver('metricas-comparar') ? leerPeriodoAnterior(dias) : null,
  ]);
  const demo = searchParams?.demo === '1' && ver('metricas-demo');
  const reinicio = searchParams?.reinicio; // 'ok' | 'confirmar' | 'error'
  const desde = ajustes.estadisticasDesde ? new Date(ajustes.estadisticasDesde) : null;
  const nombre = new Map(productos.map((p) => [p.codigo, p.nombre || p.clave_producto || p.codigo]));
  // Modo demostración: se reemplazan los datos que se MUESTRAN por otros inventados
  // (ver lib/metricasDemo.js). Lo real se sigue guardando y vuelve al apagar el modo.
  const reales = { eventos, visitas, visitantes };
  if (demo) {
    const d = datosDemo(dias, productos.filter((p) => !p.oculto).slice(0, 400).map((p) => p.codigo));
    eventos = d.eventos;
    visitas = d.visitas;
    visitantes = d.visitantes;
    anterior = null;
  }
  const qsDemo = demo ? '&demo=1' : '';

  const por = (t) => eventos.filter((e) => e.tipo === t);
  const busquedas = por('busqueda');
  const vistas = por('ver');
  const pedidos = por('lista_envio');
  const adds = por('lista_add');

  // serie por día
  const listaDias = [];
  for (let i = dias - 1; i >= 0; i--) listaDias.push(diaISO(Date.now() - i * 86400000));

  const rank = (arr, keyFn, labelFn, limit = 12) => {
    const m = new Map();
    for (const e of arr) {
      const k = keyFn(e);
      if (!k) continue;
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([k, n]) => ({ k, n, label: labelFn(k) }));
  };

  const conNombre = (filas) => filas.map((f) => ({ ...f, titulo: nombre.get(f.k) || 'Producto' }));
  const topPedidos = conNombre(rank(adds, (e) => e.codigo, (c) => `${c} · ${nombre.get(c) || 'producto'}`));
  const topVistos = conNombre(rank(vistas, (e) => e.codigo, (c) => `${c} · ${nombre.get(c) || 'producto'}`));
  const topBusquedas = rank(busquedas, (e) => (e.q || '').toLowerCase().trim(), (q) => q, 15);
  const itemsPorPedido = pedidos.length ? Math.round((pedidos.reduce((s, e) => s + (e.n || 0), 0) / pedidos.length) * 10) / 10 : 0;

  // ---- visitantes (login clientes: empresa/nombre + teléfono) ----
  const visitanteInfo = new Map(visitantes.map((v) => [v.id, v]));
  const topVisitantes = rank(
    eventos.filter((e) => e.visitante_id && visitanteInfo.has(e.visitante_id)),
    (e) => e.visitante_id,
    (id) => {
      const v = visitanteInfo.get(id);
      return `${v.empresa_nombre} · ${v.telefono}`;
    },
    15
  ).map((f) => ({ ...f, empresa: visitanteInfo.get(f.k).empresa_nombre, telefono: visitanteInfo.get(f.k).telefono }));

  // ---- alerta: clientes que dejaron de entrar (15+ días sin actividad) ----
  const UMBRAL_INACTIVO_DIAS = 15;
  const ahoraMs = Date.now();
  const inactivos = visitantes
    .map((v) => {
      const ultima = ultimaActividad.get(v.id);
      if (!ultima) return null;
      const diasSinEntrar = Math.floor((ahoraMs - new Date(ultima).getTime()) / 86400000);
      return diasSinEntrar >= UMBRAL_INACTIVO_DIAS ? { ...v, ultima, diasSinEntrar } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.diasSinEntrar - a.diasSinEntrar)
    .slice(0, 20);

  // ---- visitas ----
  const quien = (v) => v.ip_hash || v.id;
  const personas = new Set(visitas.map(quien)).size;
  const personasPorDia = {};
  for (const v of visitas) {
    const d = diaISO(v.creado);
    (personasPorDia[d] = personasPorDia[d] || new Set()).add(quien(v));
  }
  const seriePersonas = [{ key: 'per', label: 'Personas', color: 'var(--brand-ink)', data: Object.fromEntries(Object.entries(personasPorDia).map(([d, s]) => [d, s.size])) }];
  const rankPersonas = (keyFn, labelFn, limit = 12) => {
    const m = new Map();
    for (const v of visitas) {
      const k = keyFn(v) ?? '—';
      if (!m.has(k)) m.set(k, new Set());
      m.get(k).add(quien(v));
    }
    return [...m.entries()].map(([k, s]) => ({ k, n: s.size, label: labelFn(k) })).sort((a, b) => b.n - a.n).slice(0, limit);
  };
  const porOrigen = rankPersonas((v) => v.ref, (r) => (r === '—' ? 'Directo / guardado' : r), 12);

  // ---- ciudades: registro de dónde nos vieron (con coordenadas para el mapa) ----
  const ciudadesMap = new Map();
  for (const v of visitas) {
    if (!v.ciudad) continue;
    const key = `${normalizarCiudad(v.ciudad)}|${v.pais || ''}`;
    if (!ciudadesMap.has(key)) {
      ciudadesMap.set(key, { nombre: v.ciudad, pais: v.pais, region: v.region, coord: null, ids: new Set(), ultima: v.creado });
    }
    const c = ciudadesMap.get(key);
    c.ids.add(quien(v));
    if (v.creado > c.ultima) c.ultima = v.creado;
    if (!c.coord && Number.isFinite(v.lat) && Number.isFinite(v.lon)) c.coord = [v.lon, v.lat];
    if (!c.region && v.region) c.region = v.region;
  }
  const ciudades = await Promise.all(
    [...ciudadesMap.values()].map(async (c) => {
      let provincia = c.pais === 'AR' ? PROVINCIA_POR_CODIGO[c.region] || null : null;
      let coord = c.coord;
      if (!coord && c.pais === 'AR') coord = await coordsDeCiudad(c.nombre, provincia);
      if (!provincia && coord) provincia = provinciaDePunto(coord);
      return { nombre: c.nombre, pais: c.pais, provincia, coord, n: c.ids.size, ultima: c.ultima };
    })
  );
  ciudades.sort((a, b) => b.n - a.n || (b.ultima > a.ultima ? 1 : -1));
  const porProvincia = {};
  for (const v of visitas) {
    if (v.pais !== 'AR') continue;
    const c = ciudadesMap.get(`${normalizarCiudad(v.ciudad || '')}|AR`);
    const prov = PROVINCIA_POR_CODIGO[v.region] || (c && ciudades.find((x) => x.nombre === c.nombre && x.pais === 'AR')?.provincia);
    if (!prov) continue;
    (porProvincia[prov] = porProvincia[prov] || new Set()).add(quien(v));
  }
  const provincias = Object.fromEntries(Object.entries(porProvincia).map(([k, s]) => [k, s.size]));
  const fueraDeArgentina = new Set(visitas.filter((v) => v.pais && v.pais !== 'AR').map(quien)).size;

  // ---- dispositivos ----
  const porDispositivo = { celular: new Set(), computadora: new Set(), tablet: new Set() };
  for (const v of visitas) if (porDispositivo[v.dispositivo]) porDispositivo[v.dispositivo].add(quien(v));
  const conDispositivo = Object.values(porDispositivo).reduce((a, s) => a + s.size, 0);

  // ---- camino hasta el pedido (por persona/visitante cuando se puede; si no, por evento) ----
  const embudo = [
    { t: 'Entraron a la web', n: personas },
    { t: 'Buscaron algo', n: busquedas.length ? new Set(busquedas.map((e) => e.visitante_id || e.creado)).size : 0 },
    { t: 'Abrieron un producto', n: vistas.length ? new Set(vistas.map((e) => e.visitante_id || e.creado)).size : 0 },
    { t: 'Agregaron al pedido', n: adds.length ? new Set(adds.map((e) => e.visitante_id || e.creado)).size : 0 },
    { t: 'Enviaron el pedido', n: pedidos.length },
  ];
  // cada paso no puede tener más gente que el anterior (sin login de clientes, algunos se cuentan por acción)
  for (let i = 1; i < embudo.length; i++) embudo[i].n = Math.min(embudo[i].n, embudo[i - 1].n);

  // ---- período anterior (comparación) ----
  const ant = anterior
    ? {
        personas: new Set(anterior.visitas.map((v) => v.ip_hash || v.id)).size,
        busquedas: anterior.eventos.filter((e) => e.tipo === 'busqueda').length,
        vistas: anterior.eventos.filter((e) => e.tipo === 'ver').length,
        pedidos: anterior.eventos.filter((e) => e.tipo === 'lista_envio').length,
      }
    : null;

  const kpis = [
    { t: 'Personas que lo vieron', v: personas, a: ant?.personas, s: `${fmt(visitas.length)} visitas en total`, icon: <IconoPersona />, tono: 'brand' },
    { t: 'Búsquedas', v: busquedas.length, a: ant?.busquedas, s: 'veces que usaron el buscador', icon: <IconoLupa />, tono: 'accent2' },
    { t: 'Productos vistos', v: vistas.length, a: ant?.vistas, s: `${new Set(vistas.map((e) => e.codigo)).size} productos distintos`, icon: '👀', tono: 'ojos' },
    { t: 'Pedidos enviados', v: pedidos.length, a: ant?.pedidos, s: pedidos.length ? `${itemsPorPedido} productos por pedido` : 'lista enviada por WhatsApp', icon: <IconoCaja />, tono: 'warn' },
  ];

  const hayDatos = eventos.length > 0 || visitas.length > 0;

  return (
    <>
      <AdminHeader activo="metricas" />
      <main className="adm">
        <div className="wrap">
          <div className="mtop">
            <h1>Métricas</h1>
            <div className="mrange">
              {RANGOS.map((r) => (
                <a key={r.d} href={`/admin/metricas?d=${r.d}${qsDemo}`} data-on={r.d === dias ? 'true' : undefined}>{r.label}</a>
              ))}
              {ver('metricas-demo') ? (
                <a className="mdemo-sw" href={`/admin/metricas?d=${dias}${demo ? '' : '&demo=1'}`} data-on={demo ? 'true' : undefined}>
                  {demo ? '● Modo demostración' : '○ Modo demostración'}
                </a>
              ) : null}
            </div>
          </div>

          {demo ? (
            <div className="mdemo-aviso" role="status">
              <strong>Modo demostración activado.</strong> Todo lo que ves en esta pantalla son <strong>números simulados</strong>, para
              mostrar el panel. Los datos reales de este rango son {fmt(reales.visitas.length)} visitas y {fmt(reales.eventos.length)} eventos,
              y se siguen guardando igual. <a href={`/admin/metricas?d=${dias}`}>Ver los números reales</a>.
            </div>
          ) : null}

          {inactivos.length ? (
            <section className="mcard mgate" style={{ borderColor: 'var(--warn)', alignItems: 'flex-start' }}>
              <div className="mgate-txt">
                <h2>⚠ Clientes que dejaron de entrar</h2>
                <p className="mut">Hace {UMBRAL_INACTIVO_DIAS} días o más que no tienen actividad. Puede ser buen momento para escribirles.</p>
                <ul className="mrank" style={{ marginTop: 10 }}>
                  {inactivos.map((v) => (
                    <li key={v.id}>
                      <span className="mrank-lbl"><a href={`/admin/visitantes/${v.id}`}>{v.empresa_nombre} · {v.telefono}</a></span>
                      <span className="mrank-bar"><span className="bar-fill" data-final-w="100" style={{ width: '0%', background: 'var(--warn)' }} /></span>
                      <span className="mrank-n">{v.diasSinEntrar}d</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          {!hayDatos ? (
            <div className="ok-msg" style={{ background: 'var(--surface-2)', color: 'var(--ink-soft)' }}>
              Todavía no hay visitas registradas en este rango. Se van acumulando a medida que la gente entra a la web.
            </div>
          ) : null}

          <div className="mkpis">
            {kpis.map((k) => (
              <div className="mkpi" key={k.t}>
                <span className={`mkpi-ic mkpi-ic-${k.tono}`}>{k.icon}</span>
                <div className="mkpi-txt">
                  <span className="mkpi-t">{k.t}</span>
                  <span className="mkpi-v">{fmt(k.v)} {ant ? <Cambio ahora={k.v} antes={k.a} /> : null}</span>
                  <span className="mkpi-s">{k.s}</span>
                </div>
              </div>
            ))}
          </div>

          <section className="mcard mdonde">
            <div className="mdonde-mapa">
              <h2>{ver('metricas-envivo') && !demo ? 'Mapa en vivo' : 'Mapa de dónde entran'}</h2>
              <p className="mut">
                Cada provincia se pinta más fuerte cuanta más gente entró desde ahí.
                {ver('metricas-envivo') && !demo ? ' Los puntos verdes que laten son las personas que están en la web ahora; se actualiza solo.' : ''}
              </p>
              <MapaVisitas
                provincias={provincias}
                ciudades={ciudades.filter((c) => c.pais === 'AR').map(({ nombre: n, provincia, coord, n: cant }) => ({ nombre: n, provincia, coord, n: cant }))}
                enVivo={ver('metricas-envivo') && !demo}
              />
            </div>
            <div className="mdonde-datos">
              <h2>Personas por día</h2>
              <p className="mut">Cada persona se cuenta una vez por día, aunque haya entrado varias veces.</p>
              <BarrasDias dias={listaDias} series={seriePersonas} />

              <h2 style={{ marginTop: 18 }}>Ciudades donde nos vieron</h2>
              <p className="mut">Registro de cada ciudad, con la última vez que alguien entró desde ahí.</p>
              {ciudades.length ? (
                <div className="mciudades">
                  <table>
                    <thead><tr><th>Ciudad</th><th>Provincia</th><th className="n">Personas</th><th>Última vez</th></tr></thead>
                    <tbody>
                      {ciudades.slice(0, 40).map((c) => (
                        <tr key={c.nombre + c.pais}>
                          <td>{c.nombre}</td>
                          <td>{c.pais === 'AR' ? c.provincia || '—' : nombrePais(c.pais)}</td>
                          <td className="n">{fmt(c.n)}</td>
                          <td>{fechaCorta(c.ultima)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="mut">Sin datos todavía.</p>}
              {fueraDeArgentina ? <p className="mut" style={{ marginTop: 8 }}>{fmt(fueraDeArgentina)} {fueraDeArgentina === 1 ? 'persona entró' : 'personas entraron'} desde fuera de Argentina.</p> : null}
            </div>
          </section>

          <div className="mcols">
            <section className="mcard">
              <h2>Productos más vistos</h2>
              <Podio filas={topVistos} unidad="vistas" href={(f) => `/admin/productos/${encodeURIComponent(f.k)}`} />
            </section>
            <section className="mcard">
              <h2>Búsquedas más frecuentes</h2>
              <p className="mut">Lo que más escriben en el buscador. Tocá una para ver qué encuentran.</p>
              <Ranking filas={topBusquedas} href={(f) => `/buscar?q=${encodeURIComponent(f.k)}`} />
            </section>
            <section className="mcard">
              <h2>Productos más pedidos</h2>
              <p className="mut">Los que más se agregan a la lista de pedido.</p>
              <Podio filas={topPedidos} unidad="veces" chip="verde" href={(f) => `/admin/productos/${encodeURIComponent(f.k)}`} />
            </section>
            <section className="mcard">
              <h2>Clientes más activos</h2>
              <p className="mut">Quién completó el acceso y qué tan activo estuvo en este rango. Tocá uno para ver qué buscó y qué vio.</p>
              <TarjetasClientes filas={topVisitantes} />
            </section>
          </div>

          {ver('metricas-embudo') || ver('metricas-horarios') ? (
            <div className="mcols" style={{ marginTop: 16 }}>
              {ver('metricas-embudo') ? (
                <section className="mcard">
                  <h2>Camino hasta el pedido</h2>
                  <p className="mut">De toda la gente que entró, cuántos llegaron a cada paso. Muestra dónde se pierden.</p>
                  <Embudo pasos={embudo} />
                </section>
              ) : null}
              {ver('metricas-horarios') ? (
                <section className="mcard">
                  <h2>Días y horarios en que entran</h2>
                  <p className="mut">Más oscuro = más gente. Hora de Argentina.</p>
                  <Horarios visitas={visitas} />
                </section>
              ) : null}
            </div>
          ) : null}

          <div className="mcols" style={{ marginTop: 16 }}>
            <section className="mcard">
              <h2>Cómo llegaron</h2>
              <p className="mut">Sitio de origen. “Directo / guardado” = escribieron la dirección o la tienen guardada.</p>
              <RosaVientos filas={porOrigen} />
            </section>
            {ver('metricas-dispositivos') ? (
              <section className="mcard">
                <h2>Celular o computadora</h2>
                <p className="mut">Desde qué aparato entran.{conDispositivo ? '' : ' Se empieza a medir desde ahora.'}</p>
                <Donut
                  unidad="personas"
                  porcentaje
                  etiqueta="Personas por tipo de aparato"
                  segmentos={[
                    { label: 'Celular', v: porDispositivo.celular.size, color: 'var(--brand-ink)' },
                    { label: 'Computadora', v: porDispositivo.computadora.size, color: 'var(--ok)' },
                    { label: 'Tablet', v: porDispositivo.tablet.size, color: 'var(--warn)' },
                  ]}
                />
              </section>
            ) : null}
          </div>

          {demo || !ver('metricas-reiniciar') ? null : (
          <section className="mcard mreset" id="reiniciar" style={{ marginTop: 16 }}>
            <div className="mgate-txt">
              <h2>Reiniciar estadísticas</h2>
              <p className="mut">
                {desde ? `Estadísticas acumuladas desde el ${desde.toLocaleDateString('es-AR')}. ` : ''}
                Hay {fmt(acumulado.eventos)} eventos y {fmt(acumulado.visitas)} visitas guardados.
              </p>
              {reinicio === 'ok' ? <p className="ok-msg" style={{ margin: '8px 0 0' }}>Listo: las estadísticas empezaron de cero.</p> : null}
              {reinicio === 'confirmar' ? <p className="acceso-err" style={{ margin: '8px 0 0' }}>Para confirmar tenés que escribir REINICIAR.</p> : null}
              {reinicio === 'error' ? <p className="acceso-err" style={{ margin: '8px 0 0' }}>{searchParams?.msg || 'No se pudo reiniciar.'}</p> : null}
            </div>
            <details className="mreset-det">
              <summary className="mgate-btn">Reiniciar estadísticas…</summary>
              <form action={reiniciarEstadisticasAccion} className="mreset-form">
                <p>
                  <strong>Se borra para siempre:</strong> búsquedas, productos vistos, listas y pedidos
                  enviados y las visitas (personas, ciudades y de dónde llegaron). También se vacía el
                  historial de actividad de cada cliente y el aviso de &quot;clientes que dejaron de entrar&quot;.
                </p>
                <p>
                  <strong>No se toca:</strong> productos, fotos, clientes registrados, contactos, pedidos, vendedores ni distribuidores.
                </p>
                <label htmlFor="confirmar-reinicio">Para confirmar, escribí <strong>REINICIAR</strong>:</label>
                <input id="confirmar-reinicio" name="confirmacion" autoComplete="off" required pattern="REINICIAR" placeholder="REINICIAR" />
                <input type="hidden" name="d" value={String(dias)} />
                <button type="submit" className="mreset-btn">Borrar estadísticas y empezar de cero</button>
              </form>
            </details>
          </section>
          )}

          <p className="mut" style={{ marginTop: 20 }}>
            {demo ? 'MODO DEMOSTRACIÓN (números simulados) · ' : ''}Rango: últimos {dias} días · {fmt(visitas.length)} visitas.
            Las personas se cuentan por conexión (no se guarda la IP, sólo un código). Las visitas de quienes usan el panel no se cuentan.
          </p>
        </div>
      </main>
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){
            function activar(root){
              root.querySelectorAll('.bar-fill[data-final-w]').forEach(function(el,i){
                setTimeout(function(){ el.style.width = el.getAttribute('data-final-w') + '%'; }, 26 + i * 16);
              });
              root.querySelectorAll('rect.mbar[data-final-h]').forEach(function(el,i){
                setTimeout(function(){
                  el.setAttribute('height', el.getAttribute('data-final-h'));
                  el.setAttribute('y', el.getAttribute('data-final-y'));
                }, 26 + i * 4);
              });
              root.querySelectorAll('.mdonut-seg[data-final-dash]').forEach(function(el,i){
                setTimeout(function(){ el.setAttribute('stroke-dasharray', el.getAttribute('data-final-dash')); }, 156 + i * 182);
              });
              root.querySelectorAll('.mrose-petal[data-final-d]').forEach(function(el,i){
                setTimeout(function(){ el.setAttribute('d', el.getAttribute('data-final-d')); }, 26 + i * 117);
              });
              root.querySelectorAll('.mmap-pin[data-final-r]').forEach(function(el,i){
                setTimeout(function(){ el.setAttribute('r', el.getAttribute('data-final-r')); }, 104 + i * 91);
              });
            }
            function conectar(){
              var tarjetas = document.querySelectorAll('.mcard, .mgate');
              if (!('IntersectionObserver' in window)) { tarjetas.forEach(function(t){ activar(t); }); return; }
              var vistos = new WeakSet();
              var obs = new IntersectionObserver(function(entries){
                entries.forEach(function(entry){
                  if (entry.isIntersecting && !vistos.has(entry.target)) {
                    vistos.add(entry.target);
                    activar(entry.target);
                    obs.unobserve(entry.target);
                  }
                });
              }, { threshold: 0.15 });
              tarjetas.forEach(function(t){ obs.observe(t); });
            }
            if (document.readyState === 'complete') conectar();
            else window.addEventListener('load', conectar);
          })();`,
        }}
      />
    </>
  );
}
