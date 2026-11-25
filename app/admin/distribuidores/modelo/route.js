import * as XLSX from 'xlsx';
import { usuarioPanel } from '../../../../lib/sesionServidor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Planilla vacía para cargar la lista de distribuidores (con una fila de ejemplo).
export async function GET() {
  if (!(await usuarioPanel())) return new Response('Sin permiso', { status: 403 });
  const ws = XLSX.utils.json_to_sheet(
    [{ Nombre: 'Ferretería Ejemplo (borrar esta fila)', Dirección: 'Av. San Martín 1234', Localidad: 'Luján', Provincia: 'Buenos Aires', Teléfono: '02323 12-3456', WhatsApp: '11 5555-5555' }],
    { header: ['Nombre', 'Dirección', 'Localidad', 'Provincia', 'Teléfono', 'WhatsApp'] }
  );
  ws['!cols'] = [{ wch: 34 }, { wch: 30 }, { wch: 20 }, { wch: 18 }, { wch: 16 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Distribuidores');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="distribuidores-modelo.xlsx"',
      'Cache-Control': 'no-store',
    },
  });
}
