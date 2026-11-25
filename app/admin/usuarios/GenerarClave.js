'use client';

import { useFormState, useFormStatus } from 'react-dom';

function Boton({ tiene }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="ghost" disabled={pending}>
      {pending ? 'Generando…' : tiene ? 'Generar contraseña nueva' : 'Generar contraseña'}
    </button>
  );
}

// Genera la contraseña y la muestra acá una sola vez, para copiarla y pasársela a esa persona.
export default function GenerarClave({ id, nombre, usuario, tiene, accion }) {
  const [estado, enviar] = useFormState(accion, null);
  return (
    <form action={enviar} className="usr-gen">
      <input type="hidden" name="id" value={id} />
      <Boton tiene={tiene} />
      {estado?.clave ? (
        <div className="usr-clave" role="status">
          Contraseña de {nombre}: <code>{estado.clave}</code>
          <small>Copiala y pasásela ahora: no se vuelve a mostrar. Entra con el usuario <b>{usuario}</b>.</small>
        </div>
      ) : null}
      {estado?.error ? <p className="err-msg">{estado.error}</p> : null}
    </form>
  );
}
