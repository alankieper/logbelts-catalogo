'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Registra UNA visita por sesión de navegador (para contar personas, no páginas) y, mientras la
 * pestaña está abierta y a la vista, avisa "sigo acá" cada minuto: eso alimenta el mapa en vivo.
 * En el panel y en la pantalla de entrada no hace nada.
 */
const LATIDO_MS = 60 * 1000;

export default function RegistrarVisita() {
  const path = usePathname() || '';
  const fuera = path.startsWith('/admin') || path.startsWith('/login');

  useEffect(() => {
    if (fuera) return;
    let id = null;
    try {
      id = Number(sessionStorage.getItem('lb_visita_id')) || null;
    } catch {
      return;
    }

    async function registrar() {
      try {
        if (sessionStorage.getItem('lb_visita')) return;
        sessionStorage.setItem('lb_visita', '1');
        const r = await fetch('/api/visita', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: location.pathname, ref: document.referrer || '' }),
          keepalive: true,
        });
        const j = await r.json().catch(() => ({}));
        if (j && j.id) {
          id = j.id;
          sessionStorage.setItem('lb_visita_id', String(j.id));
        }
      } catch {}
    }

    function latido() {
      if (!id || document.visibilityState !== 'visible') return;
      try {
        const body = JSON.stringify({ latido: id });
        if (navigator.sendBeacon) navigator.sendBeacon('/api/visita', new Blob([body], { type: 'application/json' }));
        else fetch('/api/visita', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true });
      } catch {}
    }

    registrar();
    const t = setInterval(latido, LATIDO_MS);
    const alVolver = () => document.visibilityState === 'visible' && latido();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [fuera]);

  return null;
}
