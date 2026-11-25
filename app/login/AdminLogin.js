'use client';

import { useState } from 'react';
import { COLOR_PRIMARY, COLOR_TEXTO, COLOR_ERROR, FONT_TEXTO } from '../theme';

const form = { display: 'flex', flexDirection: 'column', gap: '12px' };
const etiqueta = { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', fontWeight: 600, color: 'var(--lb-etiqueta, #4a5568)', fontFamily: FONT_TEXTO };
const input = { width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: '14px', border: '1px solid var(--lb-borde, #e1e6f0)', fontSize: '16px', outline: 'none', fontFamily: FONT_TEXTO, backgroundColor: 'var(--lb-campo, #fafbfe)', color: COLOR_TEXTO };
const entrarBtn = { backgroundColor: COLOR_PRIMARY, color: 'white', border: 'none', borderRadius: '14px', padding: '14px', fontSize: '15px', fontWeight: '700', cursor: 'pointer', fontFamily: FONT_TEXTO, marginTop: '4px' };
const errorText = { color: COLOR_ERROR, fontSize: '13px', margin: 0, fontFamily: FONT_TEXTO };

export default function AdminLogin() {
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const res = await fetch('/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario, password }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || 'No se pudo entrar.');
        setEnviando(false);
        return;
      }
      window.location.href = '/admin';
    } catch {
      setError('No se pudo entrar. Revisá tu conexión.');
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={entrar} style={form}>
      <label style={etiqueta}>
        Usuario
        <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus required style={input} />
      </label>
      <label style={etiqueta}>
        Contraseña
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required style={input} />
      </label>
      {error && <p style={errorText} role="alert">{error}</p>}
      <button type="submit" style={{ ...entrarBtn, opacity: enviando ? 0.6 : 1 }} disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}
