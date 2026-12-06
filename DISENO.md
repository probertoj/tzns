# El CIS de Tezanos — diseño

> **Cambio (06/12/2026):** Google bloqueó la autorización de Apps Script en las cuentas del usuario ("Esta aplicación está bloqueada"), incluso con permisos mínimos. Se pasa a **GitHub Actions + pestañas publicadas como CSV + webhook**. La lógica (ranking, diff, formato) no cambia. Diferencias: estado en la caché de Actions; sin antirrebote (las ejecuciones de GitHub ya van espaciadas 5–20 min); la revisión puede retrasarse lo que retrase GitHub. Ver INSTRUCCIONES.md.

## Para qué
Avisar en `#sanedrín-privado-hs` (Discord de Hipersónica) de cómo se mueve el ranking interno de "Los mejores discos de 2026" a medida que la redacción vota en la hoja de cálculo. Sin servidores que mantener.

## Objetivos / no objetivos
- Sí: detectar cambios en el Top 50 Internacionales y el Top 20 Estatales y publicarlos con el formato del "Ranking Bot" de lectores (subidas, bajadas, entradas, salidas).
- Sí: seguir funcionando cuando se añadan columnas de votantes nuevos.
- No: comandos ni interacción en Discord. No toca la hoja (solo lectura).
- Anti-objetivo: spam con cada celda que se edita, o rankings a medio votar.

## Enfoques considerados
1. **Google Apps Script + webhook de Discord (elegido).** Gratis, sin servidor, sin credenciales extra; solo publica.
2. Bot de Discord alojado 24/7 + cuenta de servicio: permite comandos, pero hay que alojarlo y mantenerlo.
3. GitHub Actions con cron + webhook: gratis pero con retrasos y credenciales de Google que gestionar.

## Reglas del ranking (acordadas)
- Pestañas: `Internacionales` (Top 50) y `Madrid y afueras` (Top 20, se publica como "Estatales").
- Columnas localizadas **por nombre de cabecera** (fila 1): disco = columna `Disco`, votos = la que empieza por `Votos`, media = `Media`. Sin distinguir mayúsculas ni espacios. Así las columnas de votantes nuevas no afectan.
- Entran solo discos con **≥ 3 votos** y media numérica (se ignoran `#DIV/0!` y vacíos).
- Orden: media descendente (valor real, no el redondeado); empate → más votos; empate → orden alfabético para que sea estable.

## Funcionamiento
- Disparador temporal cada 5 minutos.
- Antirrebote (mi decisión): solo publica cuando el ranking calculado lleva dos lecturas seguidas igual (≈5–10 min sin cambios) y difiere del último publicado. Evita mensajes con votos a medias.
- Estado (último ranking publicado y última lectura) guardado en Script Properties.
- Primera ejecución: guarda el ranking actual como referencia sin publicar.

## Mensaje
- Nombre "El CIS de Tezanos" (y avatar opcional), vía webhook.
- Contenido: `🔔 Cambios en el ranking – DD/MM/AAAA`.
- Un embed por categoría con cambios (Estatales en rojo, Internacionales en azul), y dentro un bloque de código con una línea por disco que cambia:
  - `🔼 3. Artista — Disco (↑2)` sube
  - `🔻 8. Artista — Disco (↓1)` baja
  - `🆕 20. Artista — Disco (nuevo)` entra en el top
  - `❌ Artista — Disco (sale, era 50.º)` sale del top (sin número de posición nuevo, para no confundir)
- Ordenado por posición nueva; las salidas al final. Los iconos son mi elección, se cambian en una línea.
- El nombre "Artista - Disco" se muestra con raya: "Artista — Disco".

## Configuración
- URL del webhook en Script Properties (no en el código).
- Constantes al principio del script: ID de la hoja, nombres de pestaña, tamaños de top, mínimo de votos, colores, iconos.

## Entregables
- `Code.gs` (Apps Script) con la lógica y funciones de prueba (`probarMensaje` muestra el mensaje en el registro sin publicar).
- `INSTRUCCIONES.md`: crear el webhook en Discord, pegar el script, configurar el disparador.
- Pruebas locales de la lógica de diff con datos reales de la hoja.
