import AdminHeader from '../AdminHeader';
import { supabase } from '../../../lib/supabase';
import { PROVINCIAS } from '../../../lib/provincias';
import { agregarVendedor, cambiarActivo, guardarDatosVendedor } from './actions';
import { MARCA } from '../../../lib/marca';

// Dominio de los mails del equipo, tomado del mail de contacto de lib/marca.js.
const DOMINIO = (MARCA.contacto.email || '').split('@')[1] || 'tuempresa.com';

export const dynamic = 'force-dynamic';

export default async function Vendedores({ searchParams }) {
  const result = await supabase.from('vendedores').select('*').order('nombre');
  const vendedores = result.data || [];
  const faltaMigracion = vendedores.length > 0 && !('provincias' in vendedores[0]);

  return (
    <>
      <AdminHeader activo="vendedores" />
      <main className="adm">
        <div className="wrap">
          <h1>Vendedores</h1>
          <p className="sub">
            Cada contacto de la web se asigna al vendedor que cubre su provincia. Si nadie la cubre, va a un vendedor sin
            provincias marcadas (general). Con teléfono cargado, el cliente puede escribirle directo y los pedidos le llegan a él.
          </p>

          {searchParams?.ok ? <p className="ok-msg">Datos guardados.</p> : null}
          {searchParams?.err ? <p className="err-msg">No se pudo guardar. ¿Ya se corrió la migración 0011?</p> : null}
          {faltaMigracion ? (
            <div className="adm-aviso">
              <b>Falta la migración 0011.</b> Corré <code>supabase/migrations/0011_web_contactos.sql</code> en Supabase para cargar teléfono, email y zonas.
            </div>
          ) : null}

          <div className="vend-lista">
            {vendedores.map((v) => {
              const provs = v.provincias || [];
              const resumen = provs.length === 0 ? 'Todo el país (general)' : provs.length <= 3 ? provs.join(', ') : `${provs.slice(0, 2).join(', ')} y ${provs.length - 2} más`;
              return (
                <div key={v.id} className={'vend-fila' + (v.activo ? '' : ' adm-inactivo')}>
                  <form action={guardarDatosVendedor} className="vend-form">
                    <input type="hidden" name="id" value={v.id} />
                    <div className="vend-nombre">
                      <b>{v.nombre}</b>
                      {v.activo ? null : <span className="est estado-descartado">Inactivo</span>}
                    </div>
                    <label className="vend-campo">WhatsApp<input name="telefono" defaultValue={v.telefono || ''} placeholder="11 5555-5555" inputMode="tel" /></label>
                    <label className="vend-campo">Email para avisos<input name="email" type="email" defaultValue={v.email || ''} placeholder={`nombre@${DOMINIO}`} /></label>
                    <details className="vend-prov">
                      <summary><span>Atiende</span><b>{resumen}</b></summary>
                      <div className="adm-provincias">
                        {PROVINCIAS.map((p) => (
                          <label key={p}>
                            <input type="checkbox" name="provincias" value={p} defaultChecked={provs.includes(p)} /> {p}
                          </label>
                        ))}
                      </div>
                      <small>Sin ninguna marcada, atiende todo el país.</small>
                    </details>
                    <label className="vend-recibe">
                      <input type="checkbox" name="recibe_contactos" defaultChecked={v.recibe_contactos !== false} /> Recibe consultas
                    </label>
                    <button type="submit" className="btn">Guardar</button>
                  </form>
                  <form action={cambiarActivo}>
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="activo" value={String(v.activo)} />
                    <button type="submit" className="btn ghost">{v.activo ? 'Desactivar' : 'Activar'}</button>
                  </form>
                </div>
              );
            })}
          </div>

          <form action={agregarVendedor} className="admbar" style={{ marginTop: 18 }}>
            <input name="nombre" required placeholder="Nombre del nuevo vendedor" />
            <button className="btn" type="submit">Agregar vendedor</button>
          </form>
        </div>
      </main>
    </>
  );
}
