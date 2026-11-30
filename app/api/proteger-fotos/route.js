import { protegerFotos } from '../../../lib/ajustes';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ¿Están protegidas las fotos contra descarga? Lo lee components/ProtegerFotos.js en cada visita.
export async function GET() {
  const activo = await protegerFotos();
  return Response.json({ activo }, { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } });
}
