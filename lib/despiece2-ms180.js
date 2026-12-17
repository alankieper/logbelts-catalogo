// Despiece interactivo: STIHL MS 180
//
// Fuente de los códigos: Catálogo LOGBELTS 2026 (PDF para imprimir). Nunca inventar un código.
//
// Cómo editar:
// - SISTEMAS: grupos del índice "Todas las piezas", en este orden.
// - PIEZAS: una entrada por pieza. El número sale del orden de la lista (no hace falta cargarlo).
//   `codigos`: [{ codigo, nota }] — si hay más de una versión (ej. carburador Zama / Walbro), van todas.
//   `pagina`: página del catálogo 2026 donde figura. `foto`: recorte del catálogo en public/img/despiece-2/piezas/.
// - VISTAS: una entrada por foto. `puntos` dice dónde está cada pieza en esa foto, en proporción
//   (x: 0 = borde izquierdo, 1 = borde derecho; y: 0 = arriba, 1 = abajo). Usar el código como clave.
//   Una pieza interna se marca en el lugar de la máquina donde va. Las etiquetas y líneas se acomodan solas.
//   Máximo recomendado: 14 puntos por vista.

export const MAQUINA = {
  id: 'ms-180',
  nombre: 'STIHL MS 180',
  bajada: 'Motosierra a combustión. Tocá una pieza para ver el código del catálogo LOGBELTS y consultarla.',
  fuente:
    'Códigos y fotos de piezas: Catálogo LOGBELTS 2026. Las fotos de la máquina son de referencia. Confirmá el repuesto con un vendedor antes de comprar.',
};

export const SISTEMAS = [
  { id: 'carburacion', nombre: 'Carburación y combustible' },
  { id: 'motor', nombre: 'Motor y escape' },
  { id: 'arranque', nombre: 'Arranque' },
  { id: 'embrague', nombre: 'Embrague y freno de cadena' },
  { id: 'lubricacion', nombre: 'Lubricación de cadena' },
  { id: 'corte', nombre: 'Cadena y tensado' },
  { id: 'carcasa', nombre: 'Carcasa y comandos' },
];

const pieza = (sistema, codigo, nombre, detalle, pagina, extra = {}) => ({
  id: codigo,
  sistema,
  nombre,
  detalle,
  pagina,
  codigos: [{ codigo }],
  foto: `/img/despiece-2/piezas/${codigo}.webp`,
  ...extra,
});

const LISTA = [
  // Carburación y combustible
  pieza('carburacion', 'carburador', 'Carburador', 'Carburador de reemplazo. Hay dos versiones en el catálogo: Zama (C1Q-S57) y Walbro.', 58, {
    codigos: [
      { codigo: '2202802', nota: 'Zama C1Q-S57 · Stihl MS170 / MS180' },
      { codigo: '2202822', nota: 'Walbro · Stihl 017 / 018 / MS180' },
    ],
    foto: '/img/despiece-2/piezas/2202802.webp',
  }),
  pieza('carburacion', '2209033', 'Kit juntas y diafragmas', 'Kit de juntas y diafragmas GND-33 para el carburador. Stihl MS 170/180, Husqvarna 40/45/51, Jonsered 2050.', 44),
  pieza('carburacion', '2210050', 'Junta de carburador', 'Junta de carburador de reemplazo. ST MS 170/180.', 55),
  pieza('carburacion', '2220093', 'Brida de admisión', 'Brida de admisión de reemplazo. ST MS 170/180.', 40),
  pieza('carburacion', '2207052', 'Filtro de aire', 'Filtro de aire de reemplazo. ST 170/180.', 34),
  pieza('carburacion', '2220135', 'Manija de cebador', 'Varilla de cebador. ST MS170/180.', 65),
  pieza('carburacion', '2221610', 'Mangueras', 'Mangueras para motosierra Stihl MS 170/180.', 39),
  pieza('carburacion', '2214067', 'Tanque de combustible', 'Conjunto de tanque de combustible. En el catálogo figura como "ST MS170/80".', 109),

  // Motor y escape
  pieza('motor', '2203042', 'Kit cilindro y pistón', 'Kit de cilindro y pistón. Stihl MS-180.', 72),
  pieza('motor', '2204032', 'Kit pistón y aros', 'Kit de pistón y aros de reemplazo. ST MS-180.', 69),
  pieza('motor', '2205023', 'Aros de pistón 38 mm', 'Aros de pistón de 38 mm (2 aros). ST MS180 / 018.', 68),
  pieza('motor', '2222031', 'Cigüeñal', 'Cigüeñal. ST-MS180.', 106),
  pieza('motor', '2227652', 'Retén de aceite', 'Retén de aceite de reemplazo. MS 170-180-210-230-250.', 100),
  pieza('motor', '2210033', 'Junta de motor', 'Junta de motor de reemplazo. ST MS 180/230/250.', 55),
  pieza('motor', '2222045', 'Block de cárter', 'Block de cárter. ST MS170/180.', 121),
  pieza('motor', '2224017', 'Bobina de ignición', 'Bobina de ignición de reemplazo. MS 170/180.', 113),
  pieza('motor', '2203401', 'Escape', 'Escape de reemplazo. ST MS170 / MS180.', 111),
  pieza('motor', '2210015', 'Junta de escape', 'Junta de escape. ST MS170/180/210/230/250.', 55),

  // Arranque
  pieza('arranque', '2215017', 'Sistema de arranque', 'Sistema de arranque completo. Stihl MS-170/180.', 76),
  pieza('arranque', '2215049', 'Kit de arranque', 'Kit de arranque. Stihl MS-170/180, 250/280.', 82),
  pieza('arranque', '2215045', 'Polea de arranque', 'Polea de arranque. Stihl MS-170/180, 250/280.', 81),
  pieza('arranque', '2215040', 'Resorte de arranque', 'Resorte de arranque. Stihl MS-170/180, 250/280.', 81),

  // Embrague y freno de cadena
  pieza('embrague', '2212036', 'Embrague', 'Embrague. ST-180/250/251.', 112),
  pieza('embrague', '2212045', 'Resorte de embrague', 'Resorte de embrague. ST-180/250/251.', 113),
  pieza('embrague', '2212089', 'Campana de embrague con piñón', 'Campana de embrague con piñón. MS170/180/210/230.', 116),
  pieza('embrague', '2215082', 'Cinta de freno', 'Cinta de freno de cadena. ST MS170/180/210/230/250.', 110),
  pieza('embrague', '2215072', 'Tapa de freno', 'Tapa lateral del freno de cadena (cubre piñón y embrague). ST MS170/180/250.', 110),
  pieza('embrague', '2220165', 'Manija de freno', 'Protector de mano que acciona el freno de cadena. ST MS170/180.', 110),

  // Lubricación de cadena
  pieza('lubricacion', '2219049', 'Bomba de aceite', 'Bomba de aceite. ST-MS170/180/210/230/250.', 118),
  pieza('lubricacion', '2219063', 'Sin fin de bomba de aceite', 'Sin fin de la bomba de aceite. ST-MS170/180/210/230/250.', 118),
  pieza('lubricacion', '2220143', 'Tapa de bomba de aceite', 'Tapa de bomba de aceite de reemplazo. ST MS 170/180/230/250.', 41),
  pieza('lubricacion', '2214068', 'Tanque de aceite', 'Conjunto de tanque de aceite. ST MS170/180.', 109),
  pieza('lubricacion', '2921015', 'Manguera de aceite', 'Manguera de aceite. MS170 / MS180.', 40),

  // Cadena y tensado
  pieza('corte', '2291026', 'Cadena 3/8" LP', 'Cadena 3/8" LP, calibre .050" (1,3 mm), 55 eslabones. Reemplazo para MS 180.', 127),
  pieza('corte', '2220061', 'Estira cadena', 'Tensor de cadena. ST MS170/180.', 128),
  pieza('corte', '2220060', 'Hexagonal estira cadena', 'Tensor de cadena hexagonal M8 x 19 mm. ST MS170/180.', 128),

  // Carcasa y comandos
  pieza('carcasa', '2220180', 'Cubierta superior', 'Cubierta / carcasa superior. ST MS170/180.', 105),
  pieza('carcasa', '2220191', 'Traba giratoria', 'Traba giratoria. ST 170/180/260/360.', 120),
  pieza('carcasa', '2220122', 'Comando', 'Comando de acelerador (gatillo y bloqueo). ST MS170/180.', 124),
  pieza('carcasa', '2220080', 'Garra de apoyo dentada', 'Garra de apoyo dentada. ST MS170/180.', 120),
  pieza('carcasa', '2220109', 'Tapón de amortiguador', 'Tapón de amortiguador. ST 170/180/250/290 (original 1123 791 7300).', 123),
  pieza('carcasa', '2220207', 'Kit de tornillería', 'Kit de tornillería estándar. ST MS170/180/250.', 120),
];

export const PIEZAS = LISTA.map((p, i) => ({ ...p, numero: i + 1 }));

const foto = nombre => `/img/despiece-2/ms180-${nombre}.webp`;

export const VISTAS = [
  {
    id: 'izquierdo',
    nombre: 'Lado izquierdo',
    foto: foto('izquierdo'),
    puntos: {
      '2291026': [0.896, 0.576],
      '2220165': [0.521, 0.240],
      '2220191': [0.285, 0.350],
      '2220180': [0.250, 0.470],
      '2220122': [0.161, 0.669],
      '2214067': [0.100, 0.760],
      '2215072': [0.420, 0.640],
      '2220061': [0.465, 0.700],
      '2220060': [0.490, 0.700],
      '2220080': [0.530, 0.790],
      '2222045': [0.330, 0.830],
      '2203401': [0.520, 0.470],
      '2212089': [0.515, 0.600],
    },
  },
  {
    id: 'derecho',
    nombre: 'Lado derecho',
    foto: foto('derecho'),
    puntos: {
      '2291026': [0.036, 0.576],
      '2220165': [0.460, 0.160],
      '2215017': [0.620, 0.560],
      '2215040': [0.650, 0.720],
      '2224017': [0.710, 0.560],
      '2220135': [0.660, 0.440],
      '2220180': [0.750, 0.320],
      carburador: [0.800, 0.410],
      '2214067': [0.950, 0.630],
    },
  },
  {
    id: 'arriba',
    nombre: 'Desde arriba',
    foto: foto('arriba'),
    puntos: {
      '2291026': [0.930, 0.440],
      '2220165': [0.495, 0.290],
      '2220135': [0.300, 0.270],
      '2220191': [0.290, 0.440],
      '2220180': [0.220, 0.380],
      '2207052': [0.360, 0.480],
      '2220093': [0.300, 0.560],
      '2203042': [0.420, 0.420],
      '2214067': [0.100, 0.500],
      '2215072': [0.450, 0.660],
    },
  },
  {
    id: 'abajo',
    nombre: 'Desde abajo',
    foto: foto('abajo'),
    puntos: {
      '2215072': [0.420, 0.440],
      '2220061': [0.450, 0.480],
      '2220060': [0.480, 0.530],
      '2220080': [0.520, 0.560],
      '2212089': [0.500, 0.400],
      '2212036': [0.470, 0.370],
      '2215082': [0.390, 0.380],
      '2219049': [0.530, 0.630],
      '2219063': [0.500, 0.660],
      '2220143': [0.460, 0.700],
      '2921015': [0.560, 0.700],
      '2214068': [0.400, 0.720],
      '2222045': [0.300, 0.660],
      '2220122': [0.170, 0.530],
    },
  },
];
