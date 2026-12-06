# Cómo poner en marcha El CIS de Tezanos

Tiempo: unos 15 minutos. Necesitas:
- Permiso de **Gestionar webhooks** en el servidor de Discord.
- Permiso de **edición** en la hoja "Los mejores discos de 2026" (para publicarla).
- Una cuenta de **GitHub** (gratis).

El bot vive en GitHub Actions: cada ~5 minutos descarga las dos pestañas publicadas como CSV, calcula el ranking y, si ha cambiado, publica en Discord. No necesita ningún permiso de tu cuenta de Google.

## 1. Publicar las dos pestañas como CSV
1. Abre la hoja → **Archivo → Compartir → Publicar en la web**.
2. En "Vínculo", elige la pestaña **Internacionales** y el formato **Valores separados por comas (.csv)** → **Publicar** → acepta. Copia la URL y guárdala (será `CSV_INTERNACIONALES`).
3. Cambia la pestaña a **Madrid y afueras** (mismo formato .csv) y copia esa URL (será `CSV_ESTATALES`).
4. Despliega **Contenido publicado y configuración** y comprueba que está marcado **Volver a publicar automáticamente cuando se hagan cambios**.

> Cualquiera que tenga una de esas URLs puede ver la pestaña (no editarla). Son largas e imposibles de adivinar; no las pegues en ningún sitio público. Para revocarlas: mismo menú → **Dejar de publicar**.
> Google tarda hasta ~5 minutos en reflejar los cambios en la versión publicada.

## 2. Crear el webhook en Discord
1. En `#sanedrín-privado-hs`, ⚙️ **Editar canal → Integraciones → Webhooks → Nuevo webhook**.
2. Nombre: `El CIS de Tezanos`; sube la foto que queráis.
3. **Copiar URL del webhook**. Trátala como una contraseña: quien la tenga puede escribir en el canal.

## 3. Crear el repositorio en GitHub
1. En GitHub, **New repository** → nombre `cis-tezanos` → **Public** → **Create repository**.
   - Público porque así GitHub Actions es gratis sin límite. En el repositorio solo hay código: las URLs van como secretos, el ranking se guarda en la caché privada de Actions y el bot no lo escribe en los registros.
   - Si lo prefieres **privado**, el plan gratis da 2.000 minutos al mes: cambia en `.github/workflows/cis.yml` el `*/5` por `*/30` (revisión cada media hora).
2. En la página del repositorio vacío, pulsa **uploading an existing file**, arrastra **todo el contenido** de esta carpeta (incluida la carpeta `.github`) y pulsa **Commit changes**.
   - Comprueba que aparece el archivo `.github/workflows/cis.yml`. Si no, créalo a mano con **Add file → Create new file**, escribe esa ruta como nombre y pega su contenido.
3. **Settings → Secrets and variables → Actions → New repository secret**, tres veces:
   - `WEBHOOK_URL` → la URL del webhook.
   - `CSV_INTERNACIONALES` → la URL del CSV de Internacionales.
   - `CSV_ESTATALES` → la URL del CSV de Madrid y afueras.

## 4. Probar y activar
En la pestaña **Actions** del repositorio → **El CIS de Tezanos** → **Run workflow**, elige el modo y pulsa el botón verde:

1. `prueba`: debe aparecer un mensaje de prueba en el canal.
2. `completo` (o `referencia` si no queréis publicar nada todavía): publica el ranking entero y lo toma como punto de partida.

A partir de ahí se ejecuta solo cada ~5 minutos (modo `comprobar`). Si GitHub ha desactivado las ejecuciones programadas, en la pestaña Actions aparecerá un botón para activarlas.

## Cómo funciona
- Ranking: columna **Media** de mayor a menor; empate → más votos; si persiste, orden alfabético. **Internacionales** solo cuenta discos con **3 votos o más**; **Estatales** cuenta los 20 con mejor media tengan los votos que tengan (se ignoran los que no tienen media).
- Debajo de cada bloque sale **⚠️ A punto de perder su escaño** con los dos últimos del top (solo cuando el top está lleno).
- Al final del mensaje sale **🫵 Por culpa del idiota XXX**: quien haya cambiado alguna nota desde la revisión anterior. Votantes = todas las columnas entre **Tier** y **Votos** (el nombre es el de la cabecera); si no se puede saber, no sale la línea.
 Las columnas **Disco**, **Votos…** y **Media** se buscan por su nombre en la fila 1: podéis añadir columnas de votantes sin tocar nada (aseguraos de que las fórmulas de Votos y Media las incluyan).
- Solo publica cuando el ranking difiere de lo último publicado. La primera vez, si no hay referencia, la guarda sin publicar.
- Si Discord falla de forma temporal, lo reintenta en la siguiente ejecución. Si rechaza el mensaje (error 4xx), lo deja anotado en el registro de Actions y sigue adelante.
- Si hay muchísimos cambios de golpe, cada bloque se corta con "…y N más".

## Ajustes
Todo está en `CONFIG`, al principio de `logica.js` (editable desde la web de GitHub con el lápiz ✏️):
- `top` y `minVotos` de cada sección, colores, `ICONOS`, `AVATAR_URL`.
- La frecuencia está en `.github/workflows/cis.yml` (`cron`).

## A tener en cuenta
- GitHub retrasa a veces las ejecuciones programadas: los avisos pueden llegar con 5–20 minutos de retraso.
- GitHub desactiva los workflows programados de repos públicos tras 60 días sin actividad en el repositorio; se reactivan con un clic en Actions.
- Si se corrige el nombre de un disco en la hoja, el bot lo verá como que sale uno y entra otro.
- Si se renombra la columna Disco/Votos/Media o se deja de publicar una pestaña, la ejecución fallará (cruz roja en Actions) hasta que se arregle.
- Para pararlo: Actions → El CIS de Tezanos → **⋯ → Disable workflow**.

## Pruebas (para quien toque el código)
`node --test test/*.test.js` desde esta carpeta.
