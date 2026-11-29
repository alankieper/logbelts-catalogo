import { NextResponse } from 'next/server';
import { tokenDe, tokenValido } from '../../../../lib/extensionToken';
import { db, usandoDB } from '../../../../lib/db';
import * as store from '../../../../lib/catalogoStore';
import { fotoOriginal } from '../../../../lib/fotos';
import { refrescarCatalogo } from '../../../../lib/revalidar';

/**
 * Publicar una foto directo desde la extensión de Chrome "Logbelts · Fotos del catálogo",
 * sin pasar por la bandeja "Fotos pendientes". El que publica ya vio la foto actual y la nueva
 * lado a lado en el panel de la extensión.
 *
 * GET  ?codigo=2101001            -> foto que se ve hoy en la página
 * POST foto + codigo              -> la sube a Storage (media/foto/<codigo>-<ts>.jpg) y la pone de portada
 * POST accion=volver + codigo + anterior + actual
 *                                 -> vuelve a la foto anterior (sólo si nadie la cambió después)
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX = 4 * 1024 * 1024;
const CODIGO = /^\d{7}$/;
const no = (error, status = 400) => NextResponse.json({ ok: false, error }, { status });

function absoluta(request, foto) {
  const f = fotoOriginal(foto);
  if (!f) return null;
  return /^https?:\/\//.test(f) ? f : new URL(f, request.url).href;
}

export async function GET(request) {
  if (!tokenValido(tokenDe(request))) return no('Sesión vencida.', 401);
  const codigo = new URL(request.url).searchParams.get('codigo') || '';
  if (!CODIGO.test(codigo)) return no('Código inválido.');
  const p = await store.obtener(codigo);
  if (!p) return no('Ese código no está en la página.', 404);
  return NextResponse.json({ ok: true, codigo, nombre: p.nombre || '', foto: absoluta(request, p.foto) });
}

export async function POST(request) {
  if (!tokenValido(tokenDe(request))) return no('Sesión vencida.', 401);
  if (!usandoDB) return no('La base de datos no está configurada en este sitio.', 500);

  const form = await request.formData().catch(() => null);
  const codigo = String(form?.get('codigo') || '').trim();
  if (!CODIGO.test(codigo)) return no('Código inválido.');
  const p = await store.obtener(codigo);
  if (!p) return no('Ese código no está en la página.', 404);

  try {
    // Volver a la foto anterior
    if (form.get('accion') === 'volver') {
      const anterior = String(form.get('anterior') || '');
      const actual = String(form.get('actual') || '');
      if (absoluta(request, p.foto) !== actual) return no('La foto de ese producto cambió después: revisala en el admin.', 409);
      const r = anterior ? await store.setFotoPortada(codigo, anterior) : await store.setFotoPortada(codigo, null);
      if (!r.ok) return no(r.error, 500);
      refrescarCatalogo();
      return NextResponse.json({ ok: true, foto: absoluta(request, anterior) });
    }

    // Publicar la foto nueva
    const foto = form.get('foto');
    if (!foto || typeof foto.arrayBuffer !== 'function') return no('Falta la foto.');
    if (!/^image\//.test(foto.type || '')) return no('El archivo no es una imagen.');
    if (foto.size > MAX) return no('La foto pesa demasiado.', 413);

    const anterior = p.foto || null;
    const destino = `foto/${codigo}-${Date.now()}.jpg`;
    const bucket = db.storage.from('media');
    const { error } = await bucket.upload(destino, Buffer.from(await foto.arrayBuffer()), { contentType: foto.type, upsert: false });
    if (error) return no(error.message, 500);
    const url = bucket.getPublicUrl(destino).data.publicUrl;
    const r = await store.setFotoPortada(codigo, url);
    if (!r.ok) return no(r.error, 500);
    refrescarCatalogo();
    return NextResponse.json({
      ok: true,
      url,
      // tal cual estaba guardada (para poder volver) y como dirección completa (para mostrarla)
      anterior,
      anteriorUrl: absoluta(request, anterior),
    });
  } catch (e) {
    return no(e.message || 'No se pudo publicar la foto.', 500);
  }
}
