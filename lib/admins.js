// Este archivo lo importan tanto componentes de cliente (Nav) como el
// middleware, así que no puede tener nada sensible.
//
// Una sesión es del PANEL si guarda 'adm:<usuario>' (usuarios de la tabla admin_usuarios)
// o el valor viejo 'Admin' (sesiones abiertas antes de que existieran los usuarios).
// Qué pantallas ve cada uno lo decide el servidor (lib/usuariosAdmin.js), no esto.
export function esAdmin(valorSesion) {
  return valorSesion === 'Admin' || String(valorSesion || '').startsWith('adm:');
}

// Cookie visible por el navegador SOLO para mostrar el botón "Admin" en la barra; no autoriza nada.
export const COOKIE_PANEL = 'lb_panel';
