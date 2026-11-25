'use client';

import { useRef, useState } from 'react';

/**
 * Resto de las máquinas de una marca en la página Despieces: queda oculto detrás de «Ver N más»
 * y, al abrirlo, el botón «Ver menos» va al final de la lista (no queda colgado en el medio).
 */
export default function VerMasMaquinas({ cantidad, marca, children }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  return (
    <div className="despiece-mas" ref={ref}>
      {abierto ? children : null}
      <button
        type="button"
        className="despiece-mas-btn"
        aria-expanded={abierto}
        onClick={() => {
          setAbierto(!abierto);
          // al cerrar, volver al comienzo de la marca para no quedar perdido más abajo
          if (abierto) ref.current?.closest('section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      >
        {abierto ? `Ver menos de ${marca}` : `Ver ${cantidad} más de ${marca}`}
      </button>
    </div>
  );
}
