import { notFound } from 'next/navigation';
import '../despiece-visor.css';
import CatalogoHeader from '../components/CatalogoHeader';
import CatalogoPie from '../components/CatalogoPie';
import { catalogoModelos, leerCurados } from '../../lib/despieces';
import { linkDespiece } from '../../lib/despieceLinks';
import { tieneDespieceOnline } from '../../lib/despieceOnline';
import { despiecePropio } from '../../lib/despiecePropio';
import { MARCA, modulo } from '../../lib/marca';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Despieces por máquina',
  description: `Despieces y diagramas de partes por marca y modelo de ${MARCA.maquinas.singular}, con acceso directo a cada modelo y a los repuestos ${MARCA.nombre} compatibles.`,
};

const VISIBLES = 15; // por marca; el resto queda en «Ver más»
const TIPOS = [
  { v: 'motosierra', label: 'Motosierras' },
  { v: 'desmalezadora', label: 'Desmalezadoras' },
  { v: 'otra', label: 'Otras máquinas' },
];
// orden dentro de cada marca: primero las que tienen despiece Logbelts, después las que tienen despiece, después el resto
const peso = (m) => (despiecePropio(m.clave) ? 2 : tieneDespieceOnline(m.clave) ? 1 : 0);

const plano = (s) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export default async function DespiecePage({ searchParams }) {
  if (!modulo('despiece')) notFound();
  const gruposTodos = await catalogoModelos();
  // las máquinas con despiece van primero dentro de cada marca
  const grupos = gruposTodos.map((g) => ({
    ...g,
    modelos: [...g.modelos].sort((a, b) => peso(b) - peso(a)),
  }));
  const conDespiece = grupos.reduce((n, g) => n + g.modelos.filter((m) => tieneDespieceOnline(m.clave)).length, 0);
  const curados = (await leerCurados()).filter((c) => c.publico);
  const marcaF = searchParams?.marca || '';
  const q = (searchParams?.q || '').toLowerCase().trim();
  const tipoF = TIPOS.some((t) => t.v === searchParams?.tipo) ? searchParams.tipo : '';
  const enlace = (cambios) => {
    const u = new URLSearchParams();
    const x = { marca: marcaF, tipo: tipoF, q, ...cambios };
    for (const k of ['marca', 'tipo', 'q']) if (x[k]) u.set(k, x[k]);
    const t = u.toString();
    return t ? `/despiece?${t}` : '/despiece';
  };
  const cuenta = (t) => grupos.filter((g) => !marcaF || g.marca === marcaF).reduce((n, g) => n + g.modelos.filter((m) => m.tipo === t).length, 0);

  let vista = grupos;
  if (tipoF) vista = vista.map((g) => ({ ...g, modelos: g.modelos.filter((m) => m.tipo === tipoF) })).filter((g) => g.modelos.length);
  if (marcaF) vista = vista.filter((g) => g.marca === marcaF);
  if (q) {
    vista = vista
      .map((g) => ({ ...g, modelos: g.modelos.filter((m) => (g.marca + ' ' + m.modelo).toLowerCase().includes(q)) }))
      .filter((g) => g.modelos.length);
  }

  function tile(g, m) {
    const logbelts = despiecePropio(m.clave);
    const conDespiece = logbelts || tieneDespieceOnline(m.clave);
    const cur = curados.find((c) => c.marca === g.marca && plano(c.modelo) === plano(m.modelo));
    const link = conDespiece
      ? { url: `/maquinas/${g.marcaSlug}/${m.slug}#despiece`, interno: true }
      : cur ? { url: cur.archivo ? `/despieces/${cur.archivo}` : cur.url } : linkDespiece(g.marca, m.modelo);
    return (
      <div key={m.modelo} className={`despiece-tile${logbelts ? ' despiece-tile--logbelts' : ''}`}>
        <h3>{m.modelo}</h3>
        {link ? (
          link.interno ? (
            <a href={link.url} className="directo">{logbelts ? 'Ver despiece Logbelts' : 'Ver despiece'}</a>
          ) : (
            <a href={link.url} target="_blank" rel="noreferrer" className="directo">Ver despiece ↗</a>
          )
        ) : (
          <span className="sin">Sin despiece</span>
        )}
        <a href={`/maquinas/${g.marcaSlug}/${m.slug}`} className="repuestos">
          {m.n} repuesto{m.n === 1 ? '' : 's'} compatible{m.n === 1 ? '' : 's'}
        </a>
      </div>
    );
  }

  return (
    <>
      <CatalogoHeader />
      <main className="cat">
        <div className="wrap">
          <nav className="crumb">
            <a href="/#catalogo">Catálogo</a><span className="sep">/</span>
            <span aria-current="page">Despieces</span>
          </nav>
          <h1 className="page">Despieces</h1>
          <p className="lead">
            Elegí el modelo de la {MARCA.maquinas.singular} y mirá su despiece (diagrama de partes). Desde cada modelo también
            ves los repuestos {MARCA.nombre} compatibles.
          </p>

          <p className="mut" style={{ margin: '-6px 0 16px', fontSize: 13 }}>
            {conDespiece} máquinas con despiece: tocá <b>Ver despiece</b> para ver los dibujos de cada parte y los repuestos que van en cada una.
          </p>

          <form method="get" className="admbar" style={{ marginBottom: 18 }}>
            <input name="q" defaultValue={q} placeholder="Buscar modelo (MS 250, FS 160, GX160…)" style={{ minWidth: 260, border: '1px solid var(--rule-strong)', borderRadius: 8, padding: '9px 12px', fontFamily: 'inherit', fontSize: 13 }} />
            {marcaF ? <input type="hidden" name="marca" value={marcaF} /> : null}
            {tipoF ? <input type="hidden" name="tipo" value={tipoF} /> : null}
            <button className="btn" type="submit" style={{ background: 'var(--brand)', color: '#fff', border: 0, borderRadius: 8, padding: '9px 14px', fontWeight: 700, cursor: 'pointer' }}>Buscar</button>
          </form>

          <div className="despiece-tipos" role="group" aria-label="Tipo de máquina">
            <a href={enlace({ tipo: '' })} className="despiece-tipo" data-on={!tipoF}>Todas</a>
            {TIPOS.map((t) => (
              <a key={t.v} href={enlace({ tipo: t.v })} className="despiece-tipo" data-on={tipoF === t.v}>
                {t.label} <span>{cuenta(t.v)}</span>
              </a>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 20 }}>
            <a href={enlace({ marca: '' })} className="chip-lnk" data-on={!marcaF}>Todas las marcas</a>
            {grupos.map((g) => (
              <a key={g.marca} href={enlace({ marca: g.marca })} className="chip-lnk" data-on={marcaF === g.marca}>
                {g.marca} <span style={{ opacity: .6 }}>{tipoF ? g.modelos.filter((m) => m.tipo === tipoF).length : g.modelos.length}</span>
              </a>
            ))}
          </div>

          {vista.map((g) => (
            <section key={g.marca} style={{ marginBottom: 28 }}>
              <h2 className="page" style={{ fontSize: '1.15rem', margin: '0 0 10px' }}>{g.marca}</h2>
              <div className="despiece-grilla">{g.modelos.slice(0, VISIBLES).map((m) => tile(g, m))}</div>
              {g.modelos.length > VISIBLES ? (
                <details className="despiece-mas">
                  <summary>
                    <span className="despiece-mas-ver">Ver {g.modelos.length - VISIBLES} más de {g.marca}</span>
                    <span className="despiece-mas-menos">Ver menos</span>
                  </summary>
                  <div className="despiece-grilla">{g.modelos.slice(VISIBLES).map((m) => tile(g, m))}</div>
                </details>
              ) : null}
            </section>
          ))}
          {!vista.length ? <div className="empty">Sin resultados.</div> : null}
          <p className="note">
            En cada máquina te mostramos sus partes y qué repuestos {MARCA.nombre} van en cada una.
          </p>
        </div>
      </main>
      <CatalogoPie />
    </>
  );
}
