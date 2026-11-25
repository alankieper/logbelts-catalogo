import AdminHeader from '../AdminHeader';
import { gateClientesActivo } from '../../../lib/config';
import { leerVisitantes } from '../../../lib/visitantes';
import { cambiarGateClientes } from '../configActions';

export const dynamic = 'force-dynamic';

// Interruptores de la web pública. Por ahora: pedir datos (empresa + teléfono) antes de ver el catálogo.
export default async function Ajustes({ searchParams }) {
  const [activo, visitantes] = await Promise.all([gateClientesActivo(), leerVisitantes()]);
  return (
    <>
      <AdminHeader activo="ajustes" />
      <main className="adm">
        <div className="wrap">
          <h1>Ajustes de la web</h1>
          <p className="sub">Interruptores que cambian cómo se comporta la web para los clientes. Los cambios se ven enseguida.</p>
          {searchParams?.ok ? <p className="ok-msg">Guardado.</p> : null}
          {searchParams?.errGate ? <p className="err-msg">No se pudo guardar el cambio, probá de nuevo.</p> : null}

          <section className="mcard mgate">
            <div className="mgate-txt">
              <h2>Pedir datos para ver el catálogo {activo ? <span className="aj-estado aj-estado--on">Prendido</span> : <span className="aj-estado">Apagado</span>}</h2>
              <p className="mut">
                {activo
                  ? 'Para ver el catálogo hay que dejar empresa o nombre y teléfono (una sola vez por aparato). Así sabés quién mira y qué busca cada uno.'
                  : 'Cualquiera puede ver el catálogo sin dejar ningún dato. Si lo prendés, vas a saber quién mira y qué busca cada cliente.'}
                {' '}{visitantes.length.toLocaleString('es-AR')} {visitantes.length === 1 ? 'cliente registrado' : 'clientes registrados'} hasta ahora.
              </p>
            </div>
            <form action={cambiarGateClientes}>
              <input type="hidden" name="activo" value={activo ? '0' : '1'} />
              <button type="submit" className={activo ? 'mgate-btn on' : 'mgate-btn'}>{activo ? 'Apagar' : 'Prender'}</button>
            </form>
          </section>
        </div>
      </main>
    </>
  );
}
