import Despiece2 from '../../components/sitio/Despiece2';
import { MAQUINA, PIEZAS, SISTEMAS, VISTAS } from '../../../lib/despiece2-ms180';
import '../../despiece-2.css';

// Despiece 2.0: despiece interactivo de la STIHL MS 180 con fotos y códigos del catálogo LOGBELTS 2026.
// Convive con /despiece (los despieces existentes); los datos se editan en lib/despiece2-ms180.js.
export const metadata = {
  title: 'Despiece 2.0 · STIHL MS 180',
  description: 'Despiece interactivo de la motosierra STIHL MS 180: tocá una pieza para ver su código del catálogo LOGBELTS y consultarla.',
};

export default function PaginaDespiece2() {
  return (
    <section className="d2-pagina">
      <div className="contenedor">
        <Despiece2 maquina={MAQUINA} piezas={PIEZAS} sistemas={SISTEMAS} vistas={VISTAS} />
      </div>
    </section>
  );
}
