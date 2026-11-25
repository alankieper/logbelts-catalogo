import CatalogoHeader from '../components/CatalogoHeader';
import CatalogoPie from '../components/CatalogoPie';
import ListadoProductos from '../components/ListadoProductos';
import '../navegacion-catalogo.css';
import { getFamiliasOrdenadas, getTodosLosProductos } from '../../lib/catalogo';
import { MARCA } from '../../lib/marca';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const title = 'Catálogo completo de repuestos';
  const description = `Todos los repuestos ${MARCA.nombre} juntos, de todas las familias. Filtrá por familia o marca. Venta mayorista.`;
  return { title, description, openGraph: { title: `${title} · ${MARCA.nombre}`, description } };
}

/**
 * Catálogo completo: todos los productos de todas las familias en un solo listado.
 * Reusa el listado de "Ver todo en [familia]": el filtro de subcategoría pasa a ser
 * filtro por familia (a cada producto se le pone la familia como "sub").
 */
export default async function CatalogoCompletoPage({ searchParams }) {
  const [productos, familias] = await Promise.all([getTodosLosProductos(), getFamiliasOrdenadas()]);
  const todos = productos.map((p) => ({ ...p, subSlug: p.familiaSlug, subLabel: p.familia }));
  const grupos = familias.map((f) => ({ slug: f.slug, nombre: f.nombre.charAt(0).toUpperCase() + f.nombre.slice(1) }));

  const categorias = [
    { href: '/catalogo-completo', nombre: 'Catálogo completo', on: true },
    ...grupos.map((f) => ({ href: `/f/${f.slug}`, nombre: f.nombre, on: false })),
  ];

  return (
    <>
      <CatalogoHeader />
      <main className="cat">
        <div className="wrap">
          <div className="pghead">
            <nav className="crumb">
              <a href="/#catalogo">Catálogo</a>
              <span className="sep">/</span>
              <span aria-current="page">Catálogo completo</span>
            </nav>
            <h1 className="page">Catálogo completo</h1>
            <p className="lead">
              {todos.length.toLocaleString('es-AR')} repuestos de las {grupos.length} familias juntos.
              Filtrá por familia o marca, o <a className="lead-todo" href="/#catalogo">elegí una familia</a>.
            </p>
          </div>

          <ListadoProductos
            todos={todos}
            base="/catalogo-completo"
            searchParams={searchParams}
            categorias={categorias}
            subcats={grupos}
            tituloSub="Familia"
          />
        </div>
      </main>
      <CatalogoPie />
    </>
  );
}
