'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

// Páginas donde las fotos SÍ se pueden descargar: el panel y el material para comercios.
const LIBRES = ['/admin', '/material', '/login', '/acceso'];
const FOTO = 'img, picture, .zoompanel';

/**
 * Hace difícil descargar las fotos de la web: sin "Guardar imagen como…" (clic derecho),
 * sin arrastrarlas al escritorio y sin el menú de "Descargar imagen" al mantenerlas
 * apretadas en el celular. Una captura de pantalla no se puede impedir.
 * Se prende y apaga en /admin/ajustes (ajustes.protegerFotos; prendido por defecto).
 */
export default function ProtegerFotos() {
  const ruta = usePathname() || '/';
  const libre = LIBRES.some((p) => ruta === p || ruta.startsWith(p + '/'));
  const [activo, setActivo] = useState(true);

  useEffect(() => {
    fetch('/api/proteger-fotos')
      .then((r) => r.json())
      .then((d) => setActivo(d.activo !== false))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (!activo || libre) {
      html.removeAttribute('data-fotos-protegidas');
      return undefined;
    }
    html.setAttribute('data-fotos-protegidas', '');
    const frenar = (e) => {
      if (e.target instanceof Element && e.target.closest(FOTO)) e.preventDefault();
    };
    document.addEventListener('contextmenu', frenar);
    document.addEventListener('dragstart', frenar);
    return () => {
      html.removeAttribute('data-fotos-protegidas');
      document.removeEventListener('contextmenu', frenar);
      document.removeEventListener('dragstart', frenar);
    };
  }, [activo, libre]);

  return null;
}
