'use client';

import { useEffect, useMemo, useState } from 'react';
import { PROVINCIAS_SVG, MAPA_REAL_ANCHO, MAPA_REAL_ALTO, proyectarReal, dentroDeArgentina } from '../../../lib/mapaArgentinaReal';

/**
 * Mapa real de Argentina para Métricas.
 * · Cada provincia se pinta más fuerte cuanta más gente entró desde ahí en el rango elegido.
 * · Un punto por ciudad (más grande = más personas). Pasando el mouse se ve el nombre.
 * · Con la llave "Mapa en vivo": cada 15 segundos pregunta quién está en la web AHORA y lo
 *   marca con un punto verde que late, más la lista de ciudades en vivo.
 *
 * provincias: { 'Buenos Aires': 12, ... }   ciudades: [{ nombre, provincia, coord:[lon,lat], n }]
 */
const CADA_MS = 15000;

const DISPOSITIVO = { celular: 'celular', computadora: 'computadora', tablet: 'tablet' };

function hace(iso) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  return `hace ${Math.floor(min / 60)} h`;
}

export default function MapaVisitas({ provincias = {}, ciudades = [], enVivo = false }) {
  const [vivos, setVivos] = useState(null); // null = todavía no preguntó
  const [foco, setFoco] = useState(null);

  useEffect(() => {
    if (!enVivo) return;
    let vivo = true;
    async function preguntar() {
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/api/panel/en-vivo', { cache: 'no-store' });
        if (!r.ok) return;
        const j = await r.json();
        if (vivo) setVivos(j.personas || []);
      } catch {}
    }
    preguntar();
    const t = setInterval(preguntar, CADA_MS);
    document.addEventListener('visibilitychange', preguntar);
    return () => {
      vivo = false;
      clearInterval(t);
      document.removeEventListener('visibilitychange', preguntar);
    };
  }, [enVivo]);

  const maxProv = Math.max(1, ...Object.values(provincias));
  const puntos = useMemo(() => {
    const max = Math.max(1, ...ciudades.map((c) => c.n));
    return ciudades
      .filter((c) => c.coord && dentroDeArgentina(c.coord))
      .map((c) => {
        const [x, y] = proyectarReal(c.coord);
        return { ...c, x, y, r: 3 + Math.sqrt(c.n / max) * 7 };
      })
      .sort((a, b) => b.n - a.n);
  }, [ciudades]);

  const vivosEnMapa = (vivos || [])
    .filter((p) => p.coord && dentroDeArgentina(p.coord))
    .map((p, i) => {
      const [x, y] = proyectarReal(p.coord);
      return { ...p, x, y, k: i };
    });

  return (
    <div className="mvis">
      <div className="mvis-mapa">
        {enVivo ? (
          <div className="mvis-ahora" aria-live="polite">
            <span className="mvis-latido" aria-hidden="true" />
            {vivos === null
              ? 'Buscando quién está en la web…'
              : vivos.length === 0
                ? 'Nadie en la web en este momento'
                : `${vivos.length} ${vivos.length === 1 ? 'persona' : 'personas'} en la web ahora`}
          </div>
        ) : null}

        <svg viewBox={`0 0 ${MAPA_REAL_ANCHO} ${MAPA_REAL_ALTO}`} className="mvis-svg" role="img" aria-label="Mapa de Argentina con las ciudades desde donde entraron">
          {PROVINCIAS_SVG.map((p) => {
            const n = provincias[p.nombre] || 0;
            const fuerza = n ? 0.22 + 0.78 * Math.sqrt(n / maxProv) : 0;
            return (
              <path
                key={p.nombre}
                d={p.d}
                className="mvis-prov"
                style={n ? { fill: `color-mix(in srgb, var(--brand-ink) ${Math.round(fuerza * 62)}%, var(--surface-2))` } : undefined}
                onMouseEnter={() => setFoco({ t: p.nombre, s: n ? `${n} ${n === 1 ? 'persona' : 'personas'}` : 'Sin visitas' })}
                onMouseLeave={() => setFoco(null)}
              >
                <title>{`${p.nombre}: ${n} ${n === 1 ? 'persona' : 'personas'}`}</title>
              </path>
            );
          })}
          {puntos.map((c) => (
            <circle
              key={c.nombre + c.provincia}
              cx={c.x}
              cy={c.y}
              r={c.r}
              className="mvis-punto"
              onMouseEnter={() => setFoco({ t: c.nombre, s: `${c.n} ${c.n === 1 ? 'persona' : 'personas'}${c.provincia ? ' · ' + c.provincia : ''}` })}
              onMouseLeave={() => setFoco(null)}
            >
              <title>{`${c.nombre}: ${c.n}`}</title>
            </circle>
          ))}
          {vivosEnMapa.map((p) => (
            <g key={p.k} transform={`translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`} className="mvis-vivo">
              <circle r="11" className="mvis-vivo-onda" />
              <circle r="4.5" className="mvis-vivo-punto">
                <title>{`${p.ciudad}: en la web ahora`}</title>
              </circle>
            </g>
          ))}
        </svg>
        <div className="mvis-foco" aria-hidden="true">
          {foco ? (<><b>{foco.t}</b><span>{foco.s}</span></>) : <span>Pasá el mouse por una provincia o un punto</span>}
        </div>
      </div>

      {enVivo && vivos && vivos.length ? (
        <ul className="mvis-lista">
          {vivos.map((p, i) => (
            <li key={i}>
              <span className="mvis-latido mvis-latido--chico" aria-hidden="true" />
              <b>{p.ciudad}</b>
              <span>{[p.provincia, p.dispositivo ? 'desde ' + (DISPOSITIVO[p.dispositivo] || p.dispositivo) : null, 'entró ' + hace(p.desde)].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
