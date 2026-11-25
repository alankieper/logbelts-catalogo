import '../catalogo-extra.css';
import './admin-extra.css';
import './barra-admin.css';
import { redirect } from 'next/navigation';
import { MARCA } from '../../lib/marca';
import { contarPendientes } from '../../lib/fotosPendientes';
import { usuarioPanel } from '../../lib/sesionServidor';
import { puede } from '../../lib/usuariosAdmin';
import { GRUPOS } from './menuDatos';
import BarraAdmin from './BarraAdmin';
import AyudaPantalla from './AyudaPantalla';

// Barra lateral del panel. Cada pantalla le dice cuál es la suya con `activo`; los botones están en menuDatos.js.
// Acá también se controla el permiso: si el usuario no tiene la llave de esta pantalla, vuelve al Inicio.
export default async function AdminHeader({ activo }) {
  const usuario = await usuarioPanel();
  if (!usuario) redirect('/login');
  const grupoMaestro = GRUPOS.some((g) => g.soloMaestro && g.items.some((i) => i.clave === activo));
  if ((grupoMaestro && !usuario.maestro) || !puede(usuario, activo)) redirect('/admin');

  // Lo que puede ver: el maestro todo; los demás sólo sus llaves (y nunca el grupo Maestro).
  const permitidas = GRUPOS.flatMap((g) => g.items)
    .filter((i) => {
      const g = GRUPOS.find((x) => x.items.includes(i));
      if (g.soloMaestro) return usuario.maestro;
      return puede(usuario, i.clave);
    })
    .map((i) => i.clave);

  const pendientes = permitidas.includes('fotos') ? await contarPendientes() : 0;
  return (
    <>
      <BarraAdmin
        activo={activo}
        pendientes={pendientes}
        logo={MARCA.logoClaro}
        nombre={MARCA.nombre}
        permitidas={permitidas}
        quien={usuario.nombre}
      />
      <AyudaPantalla activo={activo} />
    </>
  );
}
