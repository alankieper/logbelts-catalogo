import Link from 'next/link';
import Dibujo from '../../components/sitio/Dibujo';
import { Flecha } from '../../components/sitio/Iconos';
import { Binoculares, Cabezal, Correa, Diana, Escudo } from '../../components/sitio/LineasRepuestos';
import { MARCA } from '../../../lib/marca';

export const metadata = { title: 'Nosotros' };

const NOMBRE = MARCA.nombre.toUpperCase();

const BLOQUES = [
  {
    Dibujo: Diana,
    titulo: 'Misión',
    texto:
      `En ${NOMBRE} trabajamos con pasión y profesionalismo para acompañar a cada cliente en su camino de crecimiento. Creemos en la fuerza de un equipo comprometido, en la excelencia de nuestros productos y servicio, porque nuestra verdadera misión es estar siempre cerca, escuchando y ofreciendo soluciones que transformen su trabajo en resultados.`,
  },
  {
    Dibujo: Binoculares,
    titulo: 'Visión',
    texto:
      `Soñamos con un futuro donde ${NOMBRE} sea sinónimo de confianza y evolución, consolidarnos como lideres en el mercado nacional e Internacional, aspiramos a ser la primera elección de quienes buscan calidad, servicio humano y soluciones innovadoras, creciendo junto a nuestros clientes con la mirada puesta en el crecimiento sostenido y la mejora continua.`,
  },
  {
    Dibujo: Escudo,
    titulo: 'Valores',
    texto:
      `En ${NOMBRE} creemos en hacer las cosas con compromiso y pasión, trabajando con responsabilidad en cada detalle. Nuestra base es la honestidad, la lealtad hacia nuestros clientes y equipo, sosteniendo siempre la disciplina y cumpliendo con nuestra palabra, porque es la garantía de confianza que nos distingue.`,
  },
];

// Salen del texto de "Valores"
const VALORES = ['Compromiso', 'Pasión', 'Responsabilidad', 'Honestidad', 'Lealtad', 'Disciplina', 'Palabra cumplida'];

export default function Nosotros() {
  return (
    <>
      <section className="cabecera oscuro con-decor nosotros-cabecera">
        <Dibujo className="decor decor--der-arriba decor--grande" aria-hidden="true"><Correa /></Dibujo>
        <Dibujo className="decor decor--izq-abajo" aria-hidden="true"><Cabezal /></Dibujo>
        <div className="contenedor">
          <p className="antetitulo aparecer">Nosotros</p>
          <h1 className="titulo-seccion aparecer" style={{ '--retraso': '.1s' }}>Pasión, profesionalismo y solución</h1>
          <p className="aparecer" style={{ '--retraso': '.22s' }}>
            Importamos y distribuimos repuestos para bosque y jardín, y acompañamos a comercios y talleres de todo el país.
          </p>
        </div>
      </section>

      <section className="seccion seccion--suelo">
        <div className="contenedor">
          <Dibujo className="nosotros-bloques revelar">
            {BLOQUES.map(({ Dibujo: Icono, titulo, texto }, i) => (
              <article key={titulo} className="nosotros-bloque">
                <div className="nosotros-bloque__cabeza">
                  <Icono className="nosotros-bloque__dibujo" />
                  <span className="nosotros-bloque__n">0{i + 1}</span>
                </div>
                <h2 className="display">{titulo}</h2>
                <p>{texto}</p>
              </article>
            ))}
          </Dibujo>
        </div>
      </section>

      <section className="seccion seccion--oscura oscuro">
        <div className="contenedor nosotros-valores">
          <div>
            <p className="antetitulo">Lo que nos mueve</p>
            <h2 className="titulo-seccion">Nuestros valores</h2>
          </div>
          <Dibujo as="ul" className="nosotros-chips revelar">
            {VALORES.map(v => <li key={v}>{v}</li>)}
          </Dibujo>
          <div className="pasos__cta">
            <Link href="/contacto" className="boton boton--claro">Quiero ser distribuidor <Flecha /></Link>
            <Link href="/#catalogo" className="boton boton--borde">Ver catálogo</Link>
          </div>
        </div>
      </section>
    </>
  );
}
