import { pageStyle, containerStyle, heroTitleStyle, heroSubtitleStyle, cardStyle } from '../theme';
import AdminLogin from './AdminLogin';
import { MARCA } from '../../lib/marca';

export const dynamic = 'force-dynamic';
export const metadata = { title: { absolute: `Entrar al panel · ${MARCA.nombre}` }, robots: { index: false, follow: false } };

const page = { ...pageStyle, display: 'flex', alignItems: 'center', justifyContent: 'center' };
const container = { ...containerStyle('400px'), padding: '20px' };
const logoImg = { height: '38px', width: 'auto', display: 'block', margin: '0 auto 22px' };

// Entrada al panel: cada persona con su usuario y contraseña. No se muestra ninguna lista de nombres.
export default function Login() {
  return (
    <main style={page}>
      <div style={container}>
        <img src={MARCA.logoClaro} alt={MARCA.nombre} style={logoImg} />
        <h1 style={heroTitleStyle}>Panel</h1>
        <p style={heroSubtitleStyle}>Entrá con tu usuario y contraseña</p>
        <div style={cardStyle}>
          <AdminLogin />
        </div>
      </div>
    </main>
  );
}
