# Extensión "Logbelts · Fotos del catálogo"

Sirve para conseguir fotos nuevas para los productos del catálogo que no tienen foto o la tienen en mala calidad.

## Instalar (una sola vez)

1. En Chrome, abrí `chrome://extensions`.
2. Prendé **Modo de desarrollador** (arriba a la derecha).
3. Clic en **Cargar descomprimida** y elegí esta carpeta (`logbelts-catalogo\extension-fotos`).
4. Tocá el ícono de la pieza de rompecabezas en la barra de Chrome y fijá (📌) la extensión.

## Usar

> En la **Mac** se usa **⌘ Command + clic** (también anda Option + clic); en **Windows**, **Alt + clic**.
> La extensión se da cuenta sola y el panel muestra la tecla que corresponde.

1. Clic en el ícono de la extensión: se abre el **panel lateral** con el producto actual.
2. Tocá **Google Imágenes**, **Mercado Libre** o **Amazon**: se busca el producto en la pestaña actual.
   Si el producto tiene **código original** (OEM), aparece un botón para buscar ese número exacto.
3. Mantené **Alt** y pasá el mouse: se marca la foto y arriba muestra su medida real
   (verde = buena, naranja = chica o ya usada para otro producto).
4. **Alt + clic** sobre la foto → se guarda y el panel pasa solo al siguiente producto.
   - Si la foto es chica (menos de 600px), se guarda igual, avanza y queda marcada **Foto chica** para buscar una mejor después.
     Si después guardás otra para ese producto, se llama `<codigo>-2.jpg`.
   - Si esa misma foto ya la guardaste para otro producto (productos iguales), la guarda igual
     con el código del producto actual y avanza al siguiente.
   - Plan B: clic derecho sobre la foto → **Guardar foto para el producto actual**.
5. **Saltar →** si no encontrás nada para ese producto.
6. **↶ Deshacer última foto** si guardaste una equivocada: la borra y vuelve a ese producto.
7. Si el producto se llama igual que otro que ya tiene foto, aparece **Usar la misma foto** (sin buscar).
8. Teclas rápidas: **Alt + Shift + →** siguiente, **Alt + Shift + ←** anterior, **Alt + Shift + Z** deshacer
   (en la Mac, Alt = Option; se cambian en `chrome://extensions/shortcuts`).

Las fotos se guardan ya **cuadradas, centradas y con fondo blanco** (JPG, hasta 2000 px); se puede apagar en el panel.
Si la foto parece **borrosa** o es **chica**, lo avisa y en el panel aparece **Buscar esta foto más grande** (Google Lens).
El panel muestra **De dónde salieron tus fotos** (marca con ★ la búsqueda que más fotos dio), las fotos de **Hoy**
y el botón **Bajar todas las fotos (.zip)**: una carpeta comprimida con cada foto nombrada por su código.

Siempre intenta bajar la foto en tamaño original (Amazon, Mercado Libre, tiendas WordPress y Shopify).
El **Orden** "Más vistos" usa las visitas registradas en la página para empezar por lo que más mira la gente.

## Pasar las fotos a la página

Desde la carpeta `logbelts-catalogo`:

```
node data/scripts/importar-fotos-extension.mjs --supabase
```

- Usa la foto de mayor resolución de cada código, la deja cuadrada (máx. 1000×1000), JPG y con fondo blanco.
- Guarda las fotos viejas en `data/fotos-respaldo/<fecha>/`.
- Mueve las originales a `Descargas/Fotos del catálogo/Página web/importadas/<fecha>/` y las saca de la lista de la extensión
  (recargá la extensión en `chrome://extensions` para ver la lista actualizada).
- Para que se vean en la web falta commit + push (deploy en Vercel). Pedíselo a Claude.

## Pestañas: Página web / Catálogo físico

- **Página web**: productos de logbelts-catalogo.vercel.app sin foto o con foto chica
  (`lista.json`, se regenera con `node data/scripts/generar-lista-extension.mjs`).
- **Catálogo físico**: fotos que le faltan al catálogo impreso (InDesign "Catalogo Logbelts 2026 - FINAL"):
  placeholders de la planilla de Cowork, fotos de otro producto, fotos con marca de agua/logo y "MEJORAR ALAN"
  (`lista-fisico.json`, se regenera con `node data/scripts/generar-lista-fisico.mjs`).
  Estas fotos se guardan en `Descargas/Fotos del catálogo/Catálogo físico/`.
- Cada pestaña tiene su propio progreso. Si ya bajaste una foto de ese código en la otra pestaña, el panel te avisa.

## Revisar la página web de Logbelts

Con la extensión instalada, en logbelts-web.vercel.app cada foto de producto muestra un punto:
rojo = mala, naranja = regular, verde = buena, azul = ya tiene una nueva esperando aprobación
(se apaga en *Opciones de búsqueda → Marcar la calidad de las fotos en la página web*).
**Alt + clic** sobre una foto de la página: ese producto pasa al panel y se abre su búsqueda en una pestaña nueva.
Al guardar la foto buena, se cierra esa pestaña y volvés a la página donde estabas.
En el panel se ven **la foto de hoy y la nueva lado a lado**: **Publicar en la página** la reemplaza en la web al instante
(cuadrada, fondo blanco); **Volver a la foto anterior** la deshace. Hace falta estar conectado (ícono de cuenta, contraseña del admin).

## Catálogos propios (cualquier Excel)

Con **＋ Catálogo** (al lado de las pestañas) cargás un Excel (.xlsx) o .csv de cualquier cliente o proveedor:
el panel adivina qué columna es el código, el nombre, la familia, la marca y la foto actual (se puede corregir).
Queda como una pestaña más, con su propio progreso, y las fotos van a `Descargas/Fotos del catálogo/<nombre del catálogo>/`.
Si cargás otra vez un Excel con el mismo nombre de catálogo, se actualiza la lista y se conserva lo ya hecho.
**Borrar este catálogo** (abajo) lo saca del panel; las fotos ya bajadas quedan.

## Dónde quedan las fotos

Todo va a **Descargas › Fotos del catálogo**, con una carpeta por pestaña:
`Página web`, `Catálogo físico`, `Próxima llegada` y una por cada catálogo propio.
La pestaña Página web descarga a la compu (en el ícono de cuenta se puede cambiar a "Subir a la web para aprobar").


`Descargas/Fotos del catálogo/<pestaña>/<Familia>/<Subcategoría>/<codigo>.jpg` (el mismo nombre que usa la página; por ejemplo `Motosierras\Cilindros completos\2203059.jpg`). En "Próxima llegada" va solo por familia.
Con **Exportar registro (Excel)** se genera `registro-fotos.csv` con cada foto, su medida y de qué página salió.

## Consejos

- Si Chrome pregunta dónde guardar cada archivo: Configuración → Descargas → apagá "Preguntar dónde se guardará cada archivo".
- Si recargás la extensión, recargá también (F5) las páginas que tenías abiertas.
- `lista.json` tiene los productos pendientes. Para regenerarla (por ejemplo, después de subir fotos), pedíselo a Claude.
- Excluidos a pedido: correas de mini tractor, cuchillas de mini tractor y aros de pistón.

## Pestaña "Próxima llegada" (envíos de China)

Muestra los productos de un envío que todavía no están en el catálogo, con la foto chica que viene en la lista de embarque del proveedor (para reconocer el producto). Las fotos que guardes van a `Descargas/fotos-proxima-llegada`.

Para cargar un envío nuevo: dejar en una carpeta el Excel de faltantes y los PDF de las listas de embarque (ULY, EASTAR) y, desde `logbelts-catalogo`:

```
node data/scripts/armar-proxima-llegada.mjs "<carpeta>"
```

(por defecto usa la carpeta `extensión` del Escritorio). Después, en `chrome://extensions`, tocar ↻ en la extensión.
