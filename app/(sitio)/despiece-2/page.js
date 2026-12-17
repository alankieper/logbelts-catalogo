import { notFound } from 'next/navigation';
import { modulo } from '../../../lib/marca';
import { MAQUINA, PIEZAS, SISTEMAS, VISTAS } from '../../../lib/despiece-ms180';
import Despiece2 from '../../components/sitio/Despiece2';
import './despiece-2.css';

export const metadata = {
  title: 'Despiece STIHL MS 180',
  description: 'Despiece interactivo de la motosierra STIHL MS 180: tocá cada pieza para ver su código, su foto y dónde va en la máquina.',
};

// Despiece interactivo con fotos (en el menú: "Despiece 2.0"). Los despieces dibujados siguen en /despiece.
export default function PaginaDespiece2() {
  if (!modulo('despiece')) notFound();

  return (
    <section className="dsp2-pagina">
      <div className="contenedor">
        <Despiece2 maquina={MAQUINA} piezas={PIEZAS} sistemas={SISTEMAS} vistas={VISTAS} />
      </div>
    </section>
  );
}
