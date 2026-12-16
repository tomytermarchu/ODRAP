# Novarion · Portafolio

Sitio público con proyectos, clientes, planes mensuales y contacto por WhatsApp, más un panel privado (`/admin`) para cargar todo.

- `index.html` + `assets/site.js` → el portafolio público.
- `admin.html` + `assets/admin.js` → panel con contraseña: proyectos (con varias fotos y videos), clientes (con Instagram), planes mensuales y número de WhatsApp.
- `api/` → funciones de Vercel. Guardan todo en **Vercel Blob**.
- `assets/vendor/blob-client.js` → la librería oficial de Vercel (`@vercel/blob/client` 2.9.0) empaquetada para el navegador; sirve para que los videos se suban directo al almacenamiento sin pasar por el servidor.

## Actualizar un sitio que ya está publicado

Reemplazá en tu repositorio de GitHub todos los archivos por los de esta carpeta (menos `node_modules`). Vercel vuelve a desplegar solo. No hace falta tocar las variables ni el almacenamiento: los proyectos que ya cargaste se pasan solos al formato nuevo (cada cliente se crea a partir del nombre que tenía el proyecto).

## Publicarlo desde cero

1. Subí esta carpeta a un repositorio de GitHub.
2. En vercel.com → *Add New… → Project* → elegí el repositorio. *Framework Preset*: **Other** → **Deploy**.
3. Pestaña **Storage** → *Create* → **Blob** → acceso **Public** → *Connect* al proyecto.
4. *Settings → Environment Variables*: `ADMIN_PASSWORD` (tu contraseña, 12 caracteres o más) y `SESSION_SECRET` (texto al azar de 32 caracteres o más).
5. *Deployments* → **Redeploy**. Después entrá a `/admin`.

## Qué hay en el panel

- **Proyectos:** al cargar uno elegís el tipo (Reel/TikTok/Short, Post, Historia, Video horizontal o Campaña con varios formatos) y en qué redes se publica. El sitio lo muestra dentro de un teléfono como se ve en Instagram, TikTok o YouTube, con botones para cambiar de red.
- **Clientes:** nombre, Instagram, logo (PNG transparente queda mejor) y el degradé de fondo del logo.
- **Planes** mensuales y **Sitio**: WhatsApp, fondo de proyectos girando (desenfoque, visibilidad y velocidad) y mascotas.
- Para eliminar un proyecto o cliente, arrastralo al basurero que aparece abajo a la derecha, o tocá el tachito. Tenés 5 segundos para deshacer.

## Videos grandes (más de 4 MB): un paso extra

Las fotos, los logos y los videos de hasta 4 MB pasan por el servidor y funcionan sin configurar nada más.
Los videos más pesados se suben directo al almacenamiento, y para eso Vercel necesita la variable `BLOB_READ_WRITE_TOKEN`:

1. En Vercel, entrá a **Storage** y abrí tu almacenamiento Blob.
2. Buscá el valor de `BLOB_READ_WRITE_TOKEN` (aparece en la sección de variables de entorno / `.env.local` del almacenamiento) y copialo.
3. En tu proyecto: *Settings → Environment Variables* → agregá `BLOB_READ_WRITE_TOKEN` con ese valor, para *Production* (y *Preview* si querés).
4. *Deployments* → **Redeploy**.

Si falta, el panel te avisa al intentar subir un video grande.

## Videos: lo importante

- Subí **MP4 en H.264**. Los videos del iPhone suelen estar en HEVC, que Chrome y la mayoría de los navegadores no reproducen: el panel los detecta y te avisa. En CapCut, Premiere o After Effects exportá en H.264.
- Máximo 300 MB por video. Para la web, 1080p a 8–10 Mbps alcanza: un minuto queda en unos 60–75 MB.
- El plan gratis de Vercel Blob trae **1 GB de almacenamiento y 10 GB de transferencia por mes**. Cada vez que alguien mira un video se descarga, así que un video de 50 MB visto 200 veces ya usa los 10 GB. El panel muestra cuánto espacio usás. Si el sitio empieza a tener muchas visitas, conviene el plan Pro o subir los videos largos a YouTube/Vimeo.
- Las fotos se achican solas (2400 px, JPG) antes de subir.

## Cómo funciona por dentro

- Todo el contenido está en un solo archivo JSON en Blob: el sitio lo lee una vez y lo guarda en caché 2 minutos, así gasta muy pocas operaciones del plan gratis. Por eso un cambio tarda hasta unos 3 minutos en verse en el sitio público (en el panel se ve al instante).
- Al eliminar un proyecto, o quitar una foto o video al editarlo, el archivo también se borra del almacenamiento. Si subís archivos y tocás «Descartar», también se borran.
- La sesión del panel dura 7 días.
- Para probar en la compu sin Vercel existe el modo `NV_LOCAL_DIR` (guarda en una carpeta local); en Vercel no se usa.
