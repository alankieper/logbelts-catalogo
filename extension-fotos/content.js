// Alt + clic (Command + clic en la Mac) sobre cualquier foto de la página -> se guarda para el producto actual.
// Si la foto ya se usó para otro producto, se guarda igual con el código del producto actual.
(() => {
  // Una sola copia viva por página. Si la extensión se recargó, la copia vieja queda "huérfana":
  // se apaga sola y la nueva (que la extensión inyecta al actualizarse) toma su lugar.
  const viva = () => !!chrome.runtime?.id;
  if (window.__lbFotos?.viva?.()) return;
  window.__lbFotos = { viva };

  // "Google Modo IA con la foto actual": el panel abre Lens con la foto (Google la muestra como búsqueda udm=26)
  // y acá se pasa esa misma búsqueda al Modo IA (udm=50). Sólo si el pedido vino del panel en el último minuto.
  if (/(^|\.)google\.[a-z.]+$/.test(location.hostname) && location.pathname === '/search') {
    chrome.storage.local.get({ iaConFoto: 0 }).then(({ iaConFoto }) => {
      const url = new URL(location.href);
      if (!iaConFoto || Date.now() - iaConFoto > 60000 || url.searchParams.get('udm') !== '26') return;
      chrome.storage.local.set({ iaConFoto: 0 });
      const pestanaIA = document.querySelector('a[href*="udm=50"]');
      if (pestanaIA) {
        location.href = pestanaIA.href;
        return;
      }
      url.searchParams.set('udm', '50');
      location.replace(url.toString());
    });

    // "Próxima llegada": el panel deja preparada la foto del proveedor + los datos del producto.
    // Acá se pegan en el cuadro del Modo IA (como si los pegaras a mano) y se envía la consulta.
    chrome.storage.local.get({ iaPegar: null }).then(async ({ iaPegar }) => {
      if (!iaPegar || Date.now() - iaPegar.ts > 60000 || new URL(location.href).searchParams.get('udm') !== '50') return;
      await chrome.storage.local.set({ iaPegar: null });
      const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
      const esperar = async (buscar, ms) => {
        for (let t = 0; t < ms; t += 250) {
          const x = buscar();
          if (x) return x;
          await pausa(250);
        }
        return null;
      };
      const caja = await esperar(() => [...document.querySelectorAll('textarea')].find((t) => t.offsetWidth > 0), 10000);
      if (!caja) return;
      caja.focus();
      if (iaPegar.foto) {
        const blob = await (await fetch(iaPegar.foto)).blob();
        const dt = new DataTransfer();
        dt.items.add(new File([blob], iaPegar.nombre || 'foto.jpg', { type: blob.type || 'image/jpeg' }));
        caja.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
        // que Google termine de subir la foto: esperar a que aparezca la miniatura (hasta 8 s) y un margen más
        await esperar(() => [...document.images].find((i) => /^(blob|data):/.test(i.src) && i.offsetWidth > 0), 8000);
        await pausa(1500);
      }
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(caja, iaPegar.texto);
      caja.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: iaPegar.texto }));
      const enviar = await esperar(() => {
        const b = [...document.querySelectorAll('button,[role="button"]')].find(
          (x) => x.offsetWidth > 0 && /^(enviar|send)$/i.test(x.getAttribute('aria-label') || ''),
        );
        return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null;
      }, 15000);
      await pausa(400);
      enviar?.click();
    });
  }

  // En la Mac se usa Command (también anda Option); en Windows, Alt.
  const MAC = /mac/i.test(navigator.userAgentData?.platform || navigator.platform || '');
  const TECLA = MAC ? '⌘ Command' : 'Alt';
  const conTecla = (e) => (MAC ? e.metaKey || e.altKey : e.altKey);

  const MARCA = '#2f52a8';

  // ---------- página web de Logbelts: puntos de calidad y "buscar una mejor" ----------
  const ES_LOGBELTS = /logbelts/i.test(location.hostname);
  const INFO = new Map(); // código -> { estado, px, nombre } | null
  const PUNTOS = new WeakMap(); // img -> punto
  const COLOR_ESTADO = { mala: '#d92d20', regular: '#f79009', buena: '#12b76a', nueva: '#2f52a8' };
  const TEXTO_ESTADO = { mala: 'Foto mala', regular: 'Foto regular', buena: 'Foto buena', nueva: 'Ya tiene una foto nueva esperando' };
  const detalleEstado = (i) => (i.estado === 'nueva' ? '' : `${i.px ? ` (${i.px}px${i.borrosa ? ', borrosa' : ''})` : i.borrosa ? ' (borrosa)' : ''}`);

  function codigoDeFoto(el) {
    if (!ES_LOGBELTS || el?.tagName !== 'IMG') return null;
    const link = el.closest('a[href*="/p/"]');
    const deLink = link?.getAttribute('href')?.match(/\/p\/([^/?#]+)/);
    if (deLink) return decodeURIComponent(deLink[1]);
    const dePagina = location.pathname.match(/^\/p\/([^/?#]+)/);
    if (dePagina && el.getBoundingClientRect().width >= 200) return decodeURIComponent(dePagina[1]);
    const src = el.currentSrc || el.src || '';
    const deArchivo = src.match(/\/fotos?\/(?:m\/)?([^/?#]+?)\.(?:jpe?g|png|webp|avif)(?:[?#]|$)/i);
    if (!deArchivo) return null;
    const nombre = decodeURIComponent(deArchivo[1]);
    // "2102899-catalogo-2026-04-32" o "3201396-1795903575850": el código es lo de adelante
    return nombre.match(/^(\d{5,})(?:-|$)/)?.[1] || nombre;
  }

  // Foto en tamaño completo (las miniaturas de los listados no sirven para buscar).
  const fotoCompleta = (el) => {
    const src = el.currentSrc || el.src || '';
    return /\/fotos\/m\//.test(src) || src.startsWith('data:') ? null : src;
  };

  const MEDIDAS = new Map(); // src -> { ancho, alto, borrosa } medido de verdad
  const esMiniatura = (el) => /\/fotos\/m\//.test(el.currentSrc || el.src || '');

  async function medirFoto(el) {
    const src = el.currentSrc || el.src;
    if (!src || esMiniatura(el) || src.startsWith('data:')) return null;
    if (!MEDIDAS.has(src)) {
      MEDIDAS.set(src, null);
      try {
        const r = await chrome.runtime.sendMessage({ tipo: 'medir', candidatos: [src] });
        MEDIDAS.set(src, r ? { ancho: r.ancho, alto: r.alto, borrosa: r.borrosa } : null);
      } catch {}
    }
    return MEDIDAS.get(src);
  }

  // Ya guardada -> azul. Foto grande en pantalla -> se mide de verdad (tamaño y nitidez). Miniatura -> datos de la lista.
  function estadoDe(el, codigo) {
    const i = INFO.get(codigo);
    if (i?.estado === 'nueva') return i;
    const m = MEDIDAS.get(el.currentSrc || el.src);
    if (m?.ancho) {
      const lado = Math.max(m.ancho, m.alto);
      const estado = lado < 400 || m.borrosa ? 'mala' : lado < 600 ? 'regular' : 'buena';
      return { estado, px: lado, borrosa: m.borrosa, nombre: i?.nombre || '' };
    }
    return i || null;
  }

  async function pedirInfo(codigos) {
    const faltan = [...new Set(codigos)].filter((c) => !INFO.has(c));
    if (!faltan.length) return;
    try {
      const r = await chrome.runtime.sendMessage({ tipo: 'infoWeb', codigos: faltan });
      for (const c of faltan) INFO.set(c, r?.[c] || null);
    } catch {}
  }

  let revisarWeb = true;
  function sacarPuntos() {
    document.querySelectorAll('.lb-punto').forEach((p) => p.remove());
  }

  async function marcarPagina() {
    if (!ES_LOGBELTS || !revisarWeb) return sacarPuntos();
    const fotos = [...document.images].filter((img) => img.getBoundingClientRect().width >= 60 && !img.closest('#lb-fotos-marco'));
    const conCodigo = fotos.map((img) => [img, codigoDeFoto(img)]).filter(([, c]) => c);
    await pedirInfo(conCodigo.map(([, c]) => c));
    await Promise.all(conCodigo.map(([img]) => medirFoto(img)));
    for (const [img, c] of conCodigo) {
      const i = estadoDe(img, c);
      let punto = PUNTOS.get(img);
      if (!i) {
        punto?.remove();
        continue;
      }
      const padre = img.parentElement;
      if (!padre) continue;
      if (!punto || !punto.isConnected) {
        punto = document.createElement('span');
        punto.className = 'lb-punto';
        punto.setAttribute('role', 'img');
        Object.assign(punto.style, {
          position: 'absolute', top: '6px', right: '6px', width: '14px', height: '14px', borderRadius: '50%',
          border: '2px solid #fff', boxShadow: '0 1px 3px rgba(16,24,40,.35)', zIndex: '5', pointerEvents: 'auto',
        });
        if (getComputedStyle(padre).position === 'static') padre.style.position = 'relative';
        padre.appendChild(punto);
        PUNTOS.set(img, punto);
      }
      const texto = `${c} · ${TEXTO_ESTADO[i.estado]}${detalleEstado(i)}${i.estado === 'buena' ? '' : ` · ${TECLA} + clic en la foto para buscar una mejor`}`;
      punto.style.background = COLOR_ESTADO[i.estado];
      punto.title = texto;
      punto.setAttribute('aria-label', texto);
    }
  }

  // Conexión automática: si la extensión no está conectada y en este navegador está abierta la sesión
  // del panel (Maestro), se pide la llave a la página misma (con su cookie) y se guarda. Sin contraseña.
  async function conectarConSesion(avisarSiFalla = false) {
    try {
      const res = await fetch('/api/extension/login', { credentials: 'same-origin', cache: 'no-store' });
      const j = await res.json().catch(() => ({}));
      if (j.ok && j.token) {
        await chrome.storage.local.set({ nubeToken: j.token });
        avisar('✓ Extensión conectada a la página', 'Ya podés publicar fotos desde el panel.', 'ok');
        return true;
      }
      if (avisarSiFalla) avisar('No pude conectar la extensión', j.error || 'Entrá al panel de administración con tu usuario y probá de nuevo.', 'alerta');
    } catch {}
    return false;
  }

  if (ES_LOGBELTS) {
    chrome.storage.local.get({ nubeToken: null }).then(({ nubeToken }) => !nubeToken && conectarConSesion());
    chrome.runtime.onMessage.addListener((msg, _s, responder) => {
      if (msg?.tipo === 'conectarConSesion') {
        conectarConSesion(true).then(responder);
        return true;
      }
    });
    chrome.storage.local.get({ revisarWeb: true }).then((r) => {
      revisarWeb = r.revisarWeb;
      marcarPagina();
    });
    let tMarcar = null;
    const programar = () => {
      clearTimeout(tMarcar);
      tMarcar = setTimeout(marcarPagina, 400);
    };
    new MutationObserver((cambios) => {
      if (cambios.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && !n.classList?.contains('lb-punto')))) programar();
    }).observe(document.documentElement, { childList: true, subtree: true });
    addEventListener('load', programar);
    chrome.storage.onChanged.addListener((cambios, area) => {
      if (area !== 'local') return;
      if ('revisarWeb' in cambios) revisarWeb = cambios.revisarWeb.newValue !== false;
      if ('hechos' in cambios) INFO.clear(); // la pestaña "Página web" guarda sin prefijo
      if ('revisarWeb' in cambios || 'hechos' in cambios) marcarPagina();
    });
  }
  const COLORES = { ok: '#067647', alerta: '#b54708', error: '#b42318', info: MARCA };
  const Z = '2147483647';

  // ---------- encontrar la foto bajo el mouse ----------
  const fondo = (el) => {
    const bg = getComputedStyle(el).backgroundImage;
    const m = bg && bg !== 'none' && bg.match(/url\(["']?(.+?)["']?\)/);
    return m ? m[1] : null;
  };

  function fotoEn(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el.id === 'lb-fotos-marco' || el.id === 'lb-fotos-aviso' || el.closest('#lb-fotos-marco')) continue;
      if (el.tagName === 'IMG') return el;
      if (el.tagName === 'PICTURE' && el.querySelector('img')) return el.querySelector('img');
      if (el.tagName === 'VIDEO' && el.poster) return el;
      if (fondo(el)) return el;
    }
    return null;
  }

  const abs = (u) => {
    try {
      return new URL(u, location.href).href;
    } catch {
      return null;
    }
  };

  async function aDataUrl(blobUrl) {
    try {
      const blob = await (await fetch(blobUrl)).blob();
      return await new Promise((ok) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.onerror = () => ok(null);
        r.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  async function candidatos(el) {
    const c = [];
    if (el.tagName === 'IMG') {
      const link = el.closest('a[href]');
      if (link && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(link.href)) c.push(link.href);
      c.push(el.getAttribute('data-old-hires')); // Amazon
      const dinamica = el.getAttribute('data-a-dynamic-image'); // Amazon
      if (dinamica) {
        try {
          Object.entries(JSON.parse(dinamica))
            .sort((a, b) => b[1][0] * b[1][1] - a[1][0] * a[1][1])
            .forEach(([u]) => c.push(u));
        } catch {}
      }
      for (const a of ['data-zoom', 'data-zoom-image', 'data-large', 'data-full', 'data-original', 'data-src', 'data-lazy-src']) {
        c.push(el.getAttribute(a));
      }
      const pic = el.closest('picture');
      const sets = [el.getAttribute('srcset'), el.getAttribute('data-srcset'), ...(pic ? [...pic.querySelectorAll('source')].map((s) => s.srcset) : [])];
      for (const s of sets.filter(Boolean)) {
        s.split(',')
          .map((x) => x.trim().split(/\s+/))
          .map(([u, d]) => [u, parseFloat(d) || 0])
          .sort((a, b) => b[1] - a[1])
          .forEach(([u]) => c.push(u));
      }
      c.push(el.currentSrc || el.src);
    } else if (el.tagName === 'VIDEO') {
      c.push(el.poster);
    } else {
      c.push(fondo(el));
    }

    const salida = [];
    for (const u of c.filter(Boolean)) {
      if (u.startsWith('blob:')) {
        const d = await aDataUrl(u);
        if (d) salida.push(d);
      } else {
        const a = abs(u);
        if (a) salida.push(a);
      }
    }
    return [...new Set(salida)];
  }

  // ---------- marco + medida sobre la foto mientras mantenés Alt ----------
  let marco = null;
  let etiqueta = null;
  let medido = null;
  let tMedir = null;

  function crearMarco() {
    marco = document.createElement('div');
    marco.id = 'lb-fotos-marco';
    Object.assign(marco.style, {
      position: 'fixed', pointerEvents: 'none', zIndex: Z, border: `3px solid ${MARCA}`,
      borderRadius: '4px', boxShadow: '0 0 0 9999px rgba(15,23,42,.18)', transition: 'left 80ms ease-out, top 80ms ease-out, width 80ms ease-out, height 80ms ease-out',
    });
    etiqueta = document.createElement('div');
    Object.assign(etiqueta.style, {
      position: 'absolute', left: '-3px', padding: '3px 8px', borderRadius: '4px', whiteSpace: 'nowrap',
      color: '#fff', font: '600 12px/1.3 system-ui, -apple-system, Segoe UI, sans-serif',
    });
    marco.appendChild(etiqueta);
    document.documentElement.appendChild(marco);
  }

  function ponerEtiqueta(texto, tipo) {
    etiqueta.textContent = texto;
    etiqueta.style.background = COLORES[tipo];
    marco.style.borderColor = COLORES[tipo];
  }

  function describir(r) {
    if (r === undefined) return ['Recargá la página (F5)', 'error'];
    if (!r) return ['No se puede bajar esta imagen', 'error'];
    const medida = r.ancho ? `${r.ancho}×${r.alto}px` : 'Medida desconocida';
    if (r.mismo) return [`${medida} · ya guardada para este producto`, 'info'];
    if (r.duplicado) return [`${medida} · también usada para ${r.duplicado}`, r.chica ? 'alerta' : 'ok'];
    if (r.chica && r.borrosa) return [`${medida} · chica y puede estar borrosa`, 'alerta'];
    if (r.chica) return [`${medida} · chica`, 'alerta'];
    if (r.borrosa) return [`${medida} · puede estar borrosa`, 'alerta'];
    return [r.ancho ? `${medida} · buena` : medida, r.ancho ? 'ok' : 'info'];
  }

  function mostrarMarco(el) {
    if (!el) return ocultarMarco();
    if (!marco) crearMarco();
    const r = el.getBoundingClientRect();
    Object.assign(marco.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    if (r.top < 30) {
      etiqueta.style.top = '4px';
      etiqueta.style.left = '4px';
    } else {
      etiqueta.style.top = '-27px';
      etiqueta.style.left = '-3px';
    }
    if (medido === el) return;
    medido = el;
    const cod = codigoDeFoto(el);
    if (cod) {
      const i = estadoDe(el, cod);
      const estado = i ? `${TEXTO_ESTADO[i.estado].replace('Ya tiene una foto nueva esperando', 'ya tiene una nueva esperando').replace(/^Foto /, '')}${detalleEstado(i)}` : '';
      ponerEtiqueta(`${cod}${estado ? ' · ' + estado : ''} — ${TECLA} + clic: buscar una mejor`, i?.estado === 'buena' ? 'ok' : i?.estado === 'nueva' ? 'info' : 'alerta');
      return;
    }
    ponerEtiqueta('Midiendo…', 'info');
    clearTimeout(tMedir);
    tMedir = setTimeout(async () => {
      const cand = await candidatos(el);
      let r;
      try {
        r = await chrome.runtime.sendMessage({ tipo: 'medir', candidatos: cand });
      } catch {
        r = undefined;
      }
      if (medido === el) ponerEtiqueta(...describir(r));
    }, 180);
  }

  function ocultarMarco() {
    if (marco) marco.style.display = 'none';
    medido = null;
    clearTimeout(tMedir);
  }

  let pendiente = false;
  addEventListener('mousemove', (e) => {
    if (!viva()) return;
    if (!conTecla(e)) return marco?.style.display === 'block' && ocultarMarco();
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      mostrarMarco(fotoEn(e.clientX, e.clientY));
    });
  }, { passive: true });
  addEventListener('keyup', (e) => (e.key === 'Alt' || e.key === 'Meta') && ocultarMarco());
  addEventListener('blur', ocultarMarco);
  addEventListener('scroll', ocultarMarco, { passive: true });

  // ---------- aviso en pantalla ----------
  let aviso = null;
  let timer = null;
  function avisar(titulo, detalle, tipo) {
    if (!aviso) {
      aviso = document.createElement('div');
      aviso.id = 'lb-fotos-aviso';
      aviso.setAttribute('role', 'status');
      Object.assign(aviso.style, {
        position: 'fixed', top: '16px', right: '16px', zIndex: Z, maxWidth: '340px', padding: '12px 14px',
        background: '#fff', color: '#101828', borderRadius: '10px', borderLeft: '5px solid',
        boxShadow: '0 10px 30px rgba(16,24,40,.22)', font: '14px/1.4 system-ui, -apple-system, Segoe UI, sans-serif',
      });
      document.documentElement.appendChild(aviso);
    }
    aviso.style.borderLeftColor = COLORES[tipo] || MARCA;
    aviso.replaceChildren();
    const t = document.createElement('div');
    t.textContent = titulo;
    t.style.fontWeight = '600';
    aviso.appendChild(t);
    if (detalle) {
      const d = document.createElement('div');
      d.textContent = detalle;
      d.style.cssText = 'margin-top:2px;color:#475467;font-size:13px';
      aviso.appendChild(d);
    }
    aviso.style.display = 'block';
    clearTimeout(timer);
    timer = setTimeout(() => (aviso.style.display = 'none'), tipo === 'info' ? 15000 : 5000);
  }

  function mostrarResultado(r) {
    if (!r) return avisar('No se pudo guardar', 'Recargá la página y probá de nuevo.', 'error');
    if (!r.ok) return avisar(r.duplicado ? 'Foto repetida' : 'No se pudo guardar', r.error, r.duplicado ? 'alerta' : 'error');
    const medida = r.ancho ? `${r.ancho}×${r.alto}px` : 'medida desconocida';
    const detalle = [
      r.avisoNube,
      r.repetidaDe ? `Misma foto que ${r.repetidaDe}` : '',
      r.chica ? 'Quedó marcada como chica para buscar una mejor después' : '',
      r.borrosa ? 'Puede estar borrosa: revisala' : '',
      r.volviendo ? 'Volviendo a la página web…' : r.siguiente ? `Siguiente: ${r.siguiente}${r.auto ? ' · abriendo la búsqueda…' : ''}` : 'No quedan productos pendientes con este filtro.',
    ]
      .filter(Boolean)
      .join(' · ');
    const titulo = (r.nube ? `✓ Subida a la web para aprobar · ${medida}` : `✓ Guardada ${r.archivo} · ${medida}`) + (r.chica ? ' · chica' : '');
    avisar(titulo, detalle, r.avisoNube || r.chica || r.borrosa ? 'alerta' : 'ok');
  }

  // ---------- Alt + clic ----------
  const conAlt = (e) => conTecla(e) && e.button === 0 && !e.ctrlKey && (MAC || !e.metaKey);

  addEventListener('mousedown', (e) => {
    if (!viva()) return;
    if (conAlt(e) && fotoEn(e.clientX, e.clientY)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  addEventListener('click', async (e) => {
    if (!viva()) return;
    if (!conAlt(e)) return;
    const el = fotoEn(e.clientX, e.clientY);
    if (!el) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    ocultarMarco();
    const cod = codigoDeFoto(el);
    if (cod) {
      avisar(`Buscando una foto mejor para ${cod}…`, 'Se abre la búsqueda en una pestaña nueva. Al guardar, volvés acá solo.', 'info');
      try {
        const enFicha = location.pathname.startsWith('/p/');
        const nombre = (enFicha && document.querySelector('h1')?.textContent.trim()) || el.alt || '';
        const r = await chrome.runtime.sendMessage({ tipo: 'mejorar', codigo: cod, foto: fotoCompleta(el), nombre });
        if (!r?.ok) avisar('No se pudo abrir la búsqueda', r?.error || 'Recargá la página y probá de nuevo.', 'error');
      } catch (err) {
        if (!chrome.runtime?.id) avisar('La extensión se actualizó', 'Recargá esta página y probá de nuevo.', 'error');
        else avisar('No se pudo abrir la búsqueda', String(err?.message || err), 'error');
      }
      return;
    }
    avisar('Guardando foto…', null, 'info');
    try {
      const r = await chrome.runtime.sendMessage({
        tipo: 'guardar',
        candidatos: await candidatos(el),
        pagina: location.href,
        forzar: e.shiftKey,
      });
      mostrarResultado(r);
    } catch {
      avisar('La extensión se actualizó', 'Recargá esta página (F5) y probá de nuevo.', 'error');
    }
  }, true);

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.tipo === 'resultado') mostrarResultado(msg.r);
    if (msg?.tipo === 'aviso') avisar(msg.titulo, msg.detalle, msg.clase || 'info');
  });
})();
