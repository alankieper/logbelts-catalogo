import { NextResponse } from 'next/server';
import { passwordCorrecta } from '../../../../lib/adminPassword';
import { crearToken } from '../../../../lib/extensionToken';
import { usuarioPanel } from '../../../../lib/sesionServidor';

export const dynamic = 'force-dynamic';

// La extensión de Chrome manda la contraseña del admin una vez y recibe un token para subir fotos.
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  if (!passwordCorrecta(body.password)) {
    await new Promise((r) => setTimeout(r, 800)); // frena intentos repetidos
    return NextResponse.json({ ok: false, error: 'Contraseña incorrecta.' }, { status: 401 });
  }
  return NextResponse.json({ ok: true, token: crearToken() });
}

// Sin contraseña: si el que pregunta ya tiene abierta la sesión del panel como Maestro
// (la extensión lo pide desde una página de este mismo sitio, con su cookie), recibe el token.
export async function GET() {
  const u = await usuarioPanel().catch(() => null);
  if (!u?.maestro) return NextResponse.json({ ok: false, error: 'Entrá al panel de administración con tu usuario.' }, { status: 401 });
  const token = crearToken();
  if (!token) return NextResponse.json({ ok: false, error: 'El sitio no tiene configurado el secreto de la extensión.' }, { status: 500 });
  return NextResponse.json({ ok: true, token });
}
