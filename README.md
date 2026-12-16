# Novarion · Portafolio

Sitio público con los proyectos de la agencia y un panel privado (`/admin`) para cargarlos.

- `index.html` → el portafolio que ve todo el mundo.
- `admin.html` → panel con contraseña para publicar, editar y eliminar proyectos (nombre, cliente, descripción e imagen de portada opcional).
- `api/` → funciones de Vercel que guardan los proyectos en **Vercel Blob**.

## Publicarlo en Vercel (una sola vez)

1. **Subí el código a GitHub.** Creá un repositorio nuevo (puede ser privado) y subí todo el contenido de esta carpeta, menos `node_modules` si existe.
2. **Importalo en Vercel.** En vercel.com → *Add New… → Project* → elegí el repositorio. En *Framework Preset* dejá **Other** y tocá **Deploy**.
3. **Creá el almacenamiento.** En el proyecto → pestaña **Storage** → *Create* → **Blob** → acceso **Public** → *Connect* al proyecto. Esto agrega solo la variable `BLOB_READ_WRITE_TOKEN`.
4. **Configurá las dos claves.** En *Settings → Environment Variables* agregá:
   - `ADMIN_PASSWORD`: la contraseña del panel. Usá una larga (12 caracteres o más).
   - `SESSION_SECRET`: cualquier texto largo y al azar, de 32 caracteres o más. Sirve para firmar la sesión; no hace falta recordarlo.
5. **Volvé a desplegar.** *Deployments* → los tres puntitos del último → **Redeploy** (las variables nuevas solo se toman en un despliegue nuevo).
6. Entrá a `https://TU-SITIO.vercel.app/admin`, poné la contraseña y cargá el primer proyecto.

## Cómo funciona

- Los proyectos se guardan en un solo archivo JSON en Vercel Blob, y las imágenes aparte. El sitio lee ese archivo una vez y lo guarda en caché unos minutos, así gasta muy pocas operaciones del plan gratis.
- Un proyecto nuevo o editado puede tardar **hasta unos 3 minutos** en verse en el sitio público por esa caché. En el panel se ve al instante.
- Las imágenes se achican en el navegador (2000 px de lado, JPG) antes de subir.
- La sesión del panel dura 7 días. Para cambiar la contraseña, cambiá `ADMIN_PASSWORD` y volvé a desplegar; eso también cierra las sesiones si cambiás `SESSION_SECRET`.

## Cambiar textos

- Título, bajada y pie: en `index.html`.
- Colores y estilos: en `assets/style.css` (mismos colores que la app Novarion).
