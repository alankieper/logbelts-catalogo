'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CONTACTO } from '../../../lib/sitio';

// Escena en unidades fijas: el SVG de líneas y las etiquetas usan el mismo sistema.
const ANCHO = 1000;
const ALTO = 500;
const FOTO = { x: 170, y: 85, w: 660, h: 330 }; // las fotos son 2:1
const COL_IZQ = 162; // borde derecho de las etiquetas de la izquierda
const COL_DER = 838; // borde izquierdo de las etiquetas de la derecha
const MARGEN = 40;
const SEPARACION = 64;

const aEscena = ([px, py]) => ({ x: FOTO.x + px * FOTO.w, y: FOTO.y + py * FOTO.h });

// Reparte las etiquetas en una columna cerca de la altura de su pieza, sin que se pisen.
function repartir(items) {
  const orden = [...items].sort((a, b) => a.punto.y - b.punto.y);
  let previo = -Infinity;
  for (const it of orden) {
    it.y = Math.max(it.punto.y, previo + SEPARACION, MARGEN);
    previo = it.y;
  }
  const exceso = (orden.at(-1)?.y ?? 0) - (ALTO - MARGEN);
  if (exceso > 0) {
    let siguiente = Infinity;
    for (let i = orden.length - 1; i >= 0; i--) {
      orden[i].y = Math.min(orden[i].y - exceso, siguiente - SEPARACION);
      siguiente = orden[i].y;
    }
  }
  return orden;
}

const CAPACIDAD = 7; // etiquetas por columna

// Ordena las etiquetas de una columna según el ángulo hacia su pieza, visto desde el centro de la foto:
// así las líneas salen en abanico y casi no se cruzan.
function ordenarPorAngulo(items, lado) {
  const cx = FOTO.x + FOTO.w / 2;
  const cy = FOTO.y + FOTO.h / 2;
  const angulo = it => {
    const dx = Math.max(Math.abs(it.punto.x - cx), FOTO.w * 0.18);
    return Math.atan2(it.punto.y - cy, dx);
  };
  const slots = repartir(items.map(it => ({ ...it }))).map(it => it.y);
  return [...items].sort((a, b) => angulo(a) - angulo(b)).map((it, i) => ({ ...it, y: slots[i], lado, x: lado === 'izq' ? COL_IZQ : COL_DER }));
}

function armarVista(vista, piezas) {
  const items = Object.entries(vista.puntos)
    .map(([id, coord]) => ({ pieza: piezas.find(p => p.id === id), coord, punto: aEscena(coord) }))
    .filter(it => it.pieza);
  // Cada pieza va a la columna de su lado; solo si una columna se llena pasan las más centrales a la otra.
  const porX = [...items].sort((a, b) => a.coord[0] - b.coord[0]);
  let corte = porX.filter(it => it.coord[0] < 0.5).length;
  while (corte > CAPACIDAD) corte--;
  while (porX.length - corte > CAPACIDAD) corte++;
  return [...ordenarPorAngulo(porX.slice(0, corte), 'izq'), ...ordenarPorAngulo(porX.slice(corte), 'der')];
}

const pct = (v, total) => `${(v / total) * 100}%`;

const codigosDe = pieza => pieza.codigos?.map(c => c.codigo) ?? [];

function textoWhatsApp(maquina, pieza) {
  const lista = codigosDe(pieza);
  const codigo = lista.length ? ` (código ${lista.join(' / ')})` : '';
  return `${CONTACTO.whatsapp}?text=${encodeURIComponent(
    `Hola, quiero consultar por el repuesto ${pieza.nombre}${codigo} para ${maquina.nombre}.`
  )}`;
}

// Detalle ampliado de la foto, centrado en la pieza (sin salirse de la foto).
// La foto es 2:1 y el recuadro 16:10; con 3x de zoom la foto mide 300% de ancho y 240% de alto del recuadro.
const ZOOM = 3;
function Zoom({ foto, punto: [px, py], nombre }) {
  const alto = ZOOM * 0.5 * 1.6 * 100; // % del alto del recuadro
  const ancho = ZOOM * 100;
  const left = Math.min(0, Math.max(100 - ancho, 50 - px * ancho));
  const top = Math.min(0, Math.max(100 - alto, 50 - py * alto));
  return (
    <div className="d2__zoom-foto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={foto} alt={`Detalle de ${nombre} en la foto`} style={{ width: `${ancho}%`, height: `${alto}%`, left: `${left}%`, top: `${top}%` }} />
      <span className="d2__mira" style={{ left: `${left + px * ancho}%`, top: `${top + py * alto}%` }} aria-hidden="true" />
    </div>
  );
}

// Foto de la pieza del catálogo, sobre un círculo blanco.
function FotoPieza({ pieza, clase = '' }) {
  if (!pieza.foto) return null;
  return (
    <span className={`d2__foto ${clase}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pieza.foto} alt="" loading="lazy" decoding="async" />
    </span>
  );
}

export default function Despiece({ maquina, piezas, sistemas = [], vistas }) {
  const [vistaId, setVistaId] = useState(vistas[0].id);
  const [abierto, setAbierto] = useState(true);
  const [activa, setActiva] = useState(null); // pieza con el panel abierto
  const [resaltada, setResaltada] = useState(null); // hover / foco
  const cerrarRef = useRef(null);
  const origenRef = useRef(null);

  const vista = vistas.find(v => v.id === vistaId);
  const items = useMemo(() => armarVista(vista, piezas), [vista, piezas]);
  const pieza = piezas.find(p => p.id === activa);
  const totalCodigos = piezas.reduce((n, p) => n + codigosDe(p).length, 0);
  const grupos = useMemo(() => {
    const conocidos = sistemas.map(s => ({ ...s, piezas: piezas.filter(p => p.sistema === s.id) }));
    const resto = piezas.filter(p => !sistemas.some(s => s.id === p.sistema));
    return [...conocidos, ...(resto.length ? [{ id: 'otros', nombre: 'Otras piezas', piezas: resto }] : [])].filter(g => g.piezas.length);
  }, [piezas, sistemas]);

  const abrirPieza = useCallback(id => {
    origenRef.current = document.activeElement;
    setActiva(id);
  }, []);

  const cerrarPieza = useCallback(() => {
    setActiva(null);
    origenRef.current?.focus?.();
  }, []);

  useEffect(() => {
    if (!activa) return;
    cerrarRef.current?.focus();
    const alTeclado = e => e.key === 'Escape' && cerrarPieza();
    window.addEventListener('keydown', alTeclado);
    return () => window.removeEventListener('keydown', alTeclado);
  }, [activa, cerrarPieza]);

  const eventosDe = id => ({
    onClick: () => abrirPieza(id),
    onMouseEnter: () => setResaltada(id),
    onMouseLeave: () => setResaltada(null),
    onFocus: () => setResaltada(id),
    onBlur: () => setResaltada(null),
  });

  // Para el panel: la vista actual si la pieza aparece en ella, si no la primera donde aparece.
  const vistaDetalle = pieza && (vista.puntos[pieza.id] ? vista : vistas.find(v => v.puntos[pieza.id]));
  const vistasDePieza = pieza ? vistas.filter(v => v.puntos[pieza.id]) : [];

  return (
    <>
    <div className="d2">
      <div className="d2__cabeza">
        <div>
          <p className="d2__eyebrow">Despiece interactivo</p>
          <h2 className="d2__titulo">{maquina.nombre}</h2>
          <p className="d2__bajada">{maquina.bajada}</p>
        </div>
        <dl className="d2__resumen">
          <div><dt>Piezas</dt><dd>{piezas.length}</dd></div>
          <div><dt>Vistas</dt><dd>{vistas.length}</dd></div>
          <div><dt>Códigos</dt><dd>{totalCodigos}</dd></div>
        </dl>
      </div>

      <div className="d2__barra">
        <div className="d2__tabs" role="tablist" aria-label="Vistas de la máquina">
          {vistas.map(v => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={v.id === vistaId}
              className="d2__tab"
              onClick={() => setVistaId(v.id)}
            >
              {v.nombre}
            </button>
          ))}
        </div>
        <button type="button" className="d2__modo" aria-pressed={!abierto} onClick={() => setAbierto(a => !a)}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            {abierto ? <path d="M3 3l5 5M8 4v4H4M17 17l-5-5M12 16v-4h4" /> : <path d="M8 8L3 3M3 7V3h4M12 12l5 5M17 13v4h-4" />}
          </svg>
          {abierto ? 'Cerrar el despiece' : 'Abrir el despiece'}
        </button>
      </div>

      <div className="d2__escena" data-modo={abierto ? 'abierto' : 'cerrado'} style={{ aspectRatio: `${ANCHO} / ${ALTO}` }}>
        <div
          key={vista.id}
          className="d2__lamina"
          style={{ left: pct(FOTO.x, ANCHO), top: pct(FOTO.y, ALTO), width: pct(FOTO.w, ANCHO), height: pct(FOTO.h, ALTO) }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={vista.foto} alt={`${maquina.nombre}, ${vista.nombre.toLowerCase()}`} width="1920" height="960" />
          {/* Números sobre la foto: se ven con el despiece cerrado y en celular */}
          {items.map((it, i) => (
            <button
              key={it.pieza.id}
              type="button"
              className="d2__marca"
              data-on={resaltada === it.pieza.id || activa === it.pieza.id}
              style={{ left: `${it.coord[0] * 100}%`, top: `${it.coord[1] * 100}%`, '--i': i }}
              aria-label={`${it.pieza.numero}. ${it.pieza.nombre}`}
              {...eventosDe(it.pieza.id)}
            >
              {it.pieza.numero}
            </button>
          ))}
        </div>

        <svg className="d2__lineas" viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" aria-hidden="true">
          {items.map(it => (
            <line
              key={it.pieza.id}
              x1={it.x}
              y1={it.y}
              x2={it.punto.x}
              y2={it.punto.y}
              data-on={resaltada === it.pieza.id || activa === it.pieza.id}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>

        {items.map((it, i) => {
          const on = resaltada === it.pieza.id || activa === it.pieza.id;
          const eventos = eventosDe(it.pieza.id);
          const lista = codigosDe(it.pieza);
          return (
            <div key={`${vista.id}-${it.pieza.id}`}>
              <span
                className="d2__punto"
                data-on={on}
                style={{ left: pct(it.punto.x, ANCHO), top: pct(it.punto.y, ALTO) }}
                aria-hidden="true"
              />
              <button
                type="button"
                className={`d2__etiqueta d2__etiqueta--${it.lado}`}
                data-on={on}
                style={{ [it.lado === 'izq' ? 'right' : 'left']: pct(it.lado === 'izq' ? ANCHO - it.x : it.x, ANCHO), top: pct(it.y, ALTO), '--i': i }}
                {...eventos}
              >
                <FotoPieza pieza={it.pieza} />
                <span className="d2__nombre">
                  <span><b className="d2__n">{it.pieza.numero}</b> {it.pieza.nombre}</span>
                  {lista.length > 0 && <small>{lista[0]}{lista.length > 1 && ` +${lista.length - 1}`}</small>}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      <section className="d2__indice" aria-labelledby="d2-indice">
        <h3 id="d2-indice">Todas las piezas · {piezas.length}</h3>
        <p className="d2__indice-nota">Las piezas en tono apagado no se ven en la vista actual. Las internas no aparecen en las fotos: están acá con su código.</p>
        {grupos.map(g => (
          <div key={g.id} className="d2__grupo">
            <h4>{g.nombre}</h4>
            <ol>
              {g.piezas.map(p => {
                const lista = codigosDe(p);
                const enVista = Boolean(vista.puntos[p.id]);
                const enAlguna = vistas.some(v => v.puntos[p.id]);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="d2__fila"
                      data-tenue={!enVista}
                      onClick={() => abrirPieza(p.id)}
                      onMouseEnter={() => setResaltada(p.id)}
                      onMouseLeave={() => setResaltada(null)}
                    >
                      <span className="d2__num">{p.numero}</span>
                      <FotoPieza pieza={p} clase="d2__foto--fila" />
                      <span className="d2__fila-nombre">
                        {p.nombre}
                        {!enAlguna && <em>Interna</em>}
                      </span>
                      <span className="d2__codigo-chico">
                        {lista.length ? lista.map(c => <span key={c}>{c}</span>) : 'Consultar'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </section>

      <p className="d2__fuente">{maquina.fuente}</p>
    </div>

    {/* El panel va fuera de .d2: el corte en diagonal (clip-path) lo recortaría */}

      {pieza && (
        <>
          <div className="d2__velo" onClick={cerrarPieza} aria-hidden="true" />
          <aside className="d2__panel" role="dialog" aria-modal="true" aria-labelledby="d2-panel-titulo">
            <header className="d2__panel-cabeza">
              <span className="d2__num d2__num--grande">{pieza.numero}</span>
              <div>
                <h3 id="d2-panel-titulo">{pieza.nombre}</h3>
                <p>Compatible con {maquina.nombre}</p>
              </div>
              <button ref={cerrarRef} type="button" className="d2__cerrar" onClick={cerrarPieza} aria-label="Cerrar">
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
              </button>
            </header>

            <div className="d2__panel-cuerpo">
              <FotoPieza pieza={pieza} clase="d2__foto--grande" />

              <h4>{codigosDe(pieza).length > 1 ? 'Códigos' : 'Código'}</h4>
              {codigosDe(pieza).length ? (
                <ul className="d2__codigos">
                  {pieza.codigos.map(c => (
                    <li key={c.codigo}><strong>{c.codigo}</strong>{c.nota && <span>{c.nota}</span>}</li>
                  ))}
                </ul>
              ) : (
                <div className="d2__aviso">
                  <strong>Código a confirmar</strong>
                  <span>Consultá esta pieza con un vendedor.</span>
                </div>
              )}
              {pieza.pagina && <p className="d2__pagina">Página {pieza.pagina} del catálogo LOGBELTS 2026</p>}

              <p className="d2__detalle">{pieza.detalle}</p>

              {vistaDetalle ? (
                <>
                  <h4>Dónde va en la máquina</h4>
                  <figure className="d2__zoom">
                    <Zoom foto={vistaDetalle.foto} punto={vistaDetalle.puntos[pieza.id]} nombre={pieza.nombre} />
                    <figcaption>{vistaDetalle.nombre} · ubicación aproximada</figcaption>
                  </figure>
                  {vistasDePieza.length > 1 && (
                    <div className="d2__donde">
                      {vistasDePieza.map(v => (
                        <button key={v.id} type="button" aria-pressed={v.id === vistaId} onClick={() => setVistaId(v.id)}>
                          {v.nombre}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="d2__interna">Pieza interna: no se ve en las fotos de la máquina.</p>
              )}
            </div>

            <footer className="d2__panel-pie">
              <a className="d2__boton d2__boton--wa" href={textoWhatsApp(maquina, pieza)} target="_blank" rel="noopener noreferrer">
                Consultar por WhatsApp
              </a>
              <a className="d2__boton" href="/f/motosierras">
                Ver repuestos de motosierra
              </a>
            </footer>
          </aside>
        </>
      )}
    </>
  );
}
