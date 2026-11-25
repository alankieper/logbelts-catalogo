import AdminHeader from '../AdminHeader';
import { listarUsuarios } from '../../../lib/usuariosAdmin';
import { GRUPOS, EXTRAS } from '../menuDatos';
import GenerarClave from './GenerarClave';
import { guardarLlaves, nuevaClave, miClave, agregarUsuario, quitarUsuario } from './actions';

export const dynamic = 'force-dynamic';

const fecha = (s) => (s ? new Date(s).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }) : 'Nunca entró');

export default async function Usuarios({ searchParams }) {
  const usuarios = await listarUsuarios();
  const yo = usuarios.find((u) => u.maestro);
  const otros = usuarios.filter((u) => !u.maestro);
  const grupos = GRUPOS.filter((g) => !g.soloMaestro);
  const sp = searchParams || {};

  return (
    <>
      <AdminHeader activo="usuarios" />
      <main className="adm">
        <div className="wrap">
          <h1>Usuarios y llaves</h1>
          <p className="sub">
            Esta pantalla la ves sólo vos. Cada persona entra al panel con su usuario y contraseña, y ve únicamente las pantallas
            que le prendas acá. Lo apagado no aparece en su menú ni se nota que existe.
          </p>

          {sp.err ? <p className="err-msg">{sp.err}</p> : null}
          {sp.mia ? <p className="ok-msg">Listo, tu contraseña quedó cambiada.</p> : null}
          {sp.nuevo ? <p className="ok-msg">Usuario agregado. Generale una contraseña para que pueda entrar.</p> : null}
          {sp.borrado ? <p className="ok-msg">Usuario borrado.</p> : null}

          <div className="adm-card usr-maestro">
            <h3>Vos · Maestro</h3>
            <p className="mut">
              Entrás con el usuario <b>maestro</b>.{' '}
              {yo?.tieneClave ? 'Ya tenés contraseña propia.' : 'Todavía usás la contraseña vieja del panel: poné una propia acá.'}
            </p>
            <form action={miClave} className="adm-form">
              <label>Nueva contraseña<input name="clave" type="password" minLength={6} required autoComplete="new-password" /></label>
              <label>Repetila<input name="repetir" type="password" minLength={6} required autoComplete="new-password" /></label>
              <div className="adm-acciones" style={{ alignSelf: 'end' }}><button type="submit">Cambiar mi contraseña</button></div>
            </form>
          </div>

          {otros.map((u) => (
            <div key={u.id} className={'adm-card' + (u.activo ? '' : ' adm-inactivo')}>
              <h3>
                {u.nombre}
                <span className="usr-usuario">usuario: <b>{u.usuario}</b></span>
                <span className="usr-ultimo">{u.tieneClave ? `Último ingreso: ${fecha(u.ultimo_ingreso)}` : 'Sin contraseña todavía'}</span>
              </h3>

              {sp.ok === u.id ? <p className="ok-msg">Guardado.</p> : null}

              <form action={guardarLlaves}>
                <input type="hidden" name="id" value={u.id} />
                <div className="adm-form">
                  <label>Nombre<input name="nombre" defaultValue={u.nombre} required /></label>
                  <label>Usuario (con esto entra)<input name="usuario" defaultValue={u.usuario} required autoCapitalize="none" /></label>
                  <label style={{ alignSelf: 'end', display: 'flex', gap: 8, alignItems: 'center', fontWeight: 400 }}>
                    <input type="checkbox" name="activo" defaultChecked={u.activo} /> Puede entrar
                  </label>
                </div>

                <div className="usr-llaves">
                  {grupos.map((g) => (
                    <fieldset key={g.id}>
                      <legend>{g.titulo || 'Inicio'}</legend>
                      {g.items.map((i) => (
                        <label key={i.clave} title={i.ayuda}>
                          <input type="checkbox" name="llave" value={i.clave} defaultChecked={i.clave === 'home' || u.pantallas.includes(i.clave)} disabled={i.clave === 'home'} />
                          {i.nombre}
                        </label>
                      ))}
                    </fieldset>
                  ))}
                  <fieldset className="usr-extras">
                    <legend>Mejoras dentro de Métricas</legend>
                    {EXTRAS.map((e) => (
                      <label key={e.clave} title={e.ayuda}>
                        <input type="checkbox" name="llave" value={e.clave} defaultChecked={u.pantallas.includes(e.clave)} />
                        <span>{e.nombre}<small>{e.ayuda}</small></span>
                      </label>
                    ))}
                  </fieldset>
                </div>
                <div className="adm-acciones"><button type="submit">Guardar llaves</button></div>
              </form>

              <div className="adm-acciones usr-pie">
                <GenerarClave id={u.id} nombre={u.nombre} usuario={u.usuario} tiene={u.tieneClave} accion={nuevaClave} />
                <form action={quitarUsuario}>
                  <input type="hidden" name="id" value={u.id} />
                  <button type="submit" className="ghost usr-borrar">Borrar usuario</button>
                </form>
              </div>
            </div>
          ))}

          <form action={agregarUsuario} className="admbar" style={{ marginTop: 18 }}>
            <input name="nombre" required placeholder="Nombre (ej. Juan Pérez)" />
            <input name="usuario" placeholder="Usuario (ej. juan)" autoCapitalize="none" />
            <button className="btn" type="submit">Agregar usuario</button>
          </form>
          <p className="mut" style={{ marginTop: 8 }}>Un usuario nuevo arranca con las pantallas básicas. Después le prendés o apagás lo que quieras.</p>
        </div>
      </main>
    </>
  );
}
