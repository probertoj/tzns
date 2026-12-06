# El CIS de Tezanos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apps Script que vigila la hoja "Los mejores discos de 2026" y publica en Discord (webhook) los cambios del Top 50 Internacionales / Top 20 Estatales.

**Architecture:** Un único `Code.gs`. Funciones puras (ranking, diff, formato) sin APIs de Google, exportadas con `module.exports` condicional para probarlas en Node. Funciones de "pegamento" (SpreadsheetApp, PropertiesService, UrlFetchApp, ScriptApp) que solo existen en Apps Script.

**Tech Stack:** Google Apps Script (V8), Discord webhooks, Node (`node:test`) para pruebas locales.

**Spec:** `cis-tezanos/DISENO.md`

## Global Constraints
- Hoja: `1zviaVfKW7iJRLp1x5KxifLAEi0s7ZWpGlMrzeotlCEw`; pestañas `Internacionales` (top 50, título "Internacionales", color azul `0x4F7CF7`) y `Madrid y afueras` (top 20, título "Estatales", color rojo `0xE5484D`). En el mensaje, Estatales va primero.
- Columnas por cabecera (fila 1, `trim().toLowerCase()`): disco = `disco`; votos = empieza por `votos`; media = `media`.
- Mínimo 3 votos; media debe ser número finito.
- Orden: media desc, votos desc, nombre asc (`localeCompare('es')`).
- Webhook en Script Property `WEBHOOK_URL`. Username `El CIS de Tezanos`.
- Cabecera del mensaje: `🔔 Cambios en el ranking – DD/MM/AAAA` (zona `Europe/Madrid`).
- Iconos: sube `🔼`, baja `🔽`, nuevo `🆕`, sale `❌`.
- Solo lectura sobre la hoja.

## Review Focus
1. Celdas de votos/media con texto (`"#DIV/0!"`, `""`, comentarios) → el disco se ignora, no rompe.
2. Media llega como número desde `getValues()` pero en pruebas puede venir como string con coma ("8,40") → aceptar ambos.
3. Fallo del webhook (HTTP ≠ 2xx) → no se actualiza el estado "publicado", se reintenta en la siguiente ejecución.
4. Columna nueva de votante insertada antes de Votos/Media → índices se recalculan cada vez.
5. Disco renombrado en la hoja → aparece como salida + entrada (aceptado; documentar).

---

### Task 1: Lógica pura + pruebas

**Files:**
- Create: `cis-tezanos/Code.gs`
- Test: `cis-tezanos/test/logica.test.js` (carga Code.gs con `require` tras copiarlo a `.js` temporal, o vía `vm`)

**Interfaces (Produces):**
- `calcularRanking(values: any[][], top: number, minVotos: number) -> string[]` — nombres de disco en orden, longitud ≤ top.
- `compararRankings(antes: string[], ahora: string[]) -> Cambio[]` con `Cambio = {tipo:'sube'|'baja'|'nuevo'|'sale', nombre, pos?:number, antes?:number, delta?:number}`; excluye discos que no cambian de posición; ordenado por `pos`, salidas al final ordenadas por `antes`.
- `formatearNombre(s: string) -> string` — primer ` - ` o ` – ` → ` — `, trim.
- `formatearLinea(c: Cambio) -> string` — `🔼 3. A — B (↑2)`, `🔽 8. A — B (↓1)`, `🆕 20. A — B (nuevo)`, `❌ A — B (sale, era 50.º)`.
- `construirPayload(secciones: {titulo, color, cambios: Cambio[]}[], fecha: string) -> object` — `{username, content, embeds:[{title, color, description:"```\n...\n```"}]}`, omite secciones sin cambios; devuelve `null` si ninguna tiene cambios.

- [ ] Step 1: Tests (fallan): ranking ordena por media/votos/nombre, filtra <3 votos y `#DIV/0!`, acepta "8,40"; columnas localizadas tras insertar una columna extra; diff con sube/baja/nuevo/sale y sin cambios → `[]`; líneas exactas como arriba; payload `null` sin cambios.
- [ ] Step 2: `node --test cis-tezanos/test` → FAIL.
- [ ] Step 3: Implementar en `Code.gs`, con `if (typeof module !== 'undefined') module.exports = {...}` al final.
- [ ] Step 4: `node --test cis-tezanos/test` → PASS.

### Task 2: Pegamento Apps Script

**Files:** Modify `cis-tezanos/Code.gs`

**Interfaces (Consumes Task 1). Produces:**
- `comprobarRanking()` — disparador. Lee ambas pestañas (`getDataRange().getValues()`), calcula rankings `{int, est}`. Estado en ScriptProperties: `PUBLICADO` y `ULTIMA_LECTURA` (JSON). Si no hay `PUBLICADO`: guardarlo y salir. Si lectura ≠ `ULTIMA_LECTURA`: guardar lectura y salir (antirrebote). Si lectura = `ULTIMA_LECTURA` y ≠ `PUBLICADO`: construir payload, POST al webhook; solo si responde 2xx, guardar `PUBLICADO`.
- `instalarDisparador()` — borra disparadores previos de `comprobarRanking` y crea uno cada 5 minutos.
- `probarMensaje()` — compara `PUBLICADO` con la lectura actual y hace `Logger.log` del payload sin enviar.
- `reiniciarReferencia()` — guarda la lectura actual como `PUBLICADO` y `ULTIMA_LECTURA`.
- `enviarPrueba()` — envía un mensaje corto de prueba al webhook.
- Usa `LockService.getScriptLock()` para evitar ejecuciones solapadas.

- [ ] Step 1: Implementar. Verificación: Task 3 (no hay runtime de Apps Script en local).

### Task 3: Prueba con datos reales + instrucciones

**Files:** Create `cis-tezanos/test/datos-reales.test.js`, `cis-tezanos/INSTRUCCIONES.md`

- [ ] Step 1: Fixture con filas reales de la hoja (export) → `calcularRanking` da 50/20 discos, PISS primero en Internacionales; simular un cambio de voto y comprobar el payload resultante.
- [ ] Step 2: `node --test cis-tezanos/test` → PASS.
- [ ] Step 3: `INSTRUCCIONES.md`: crear webhook en el canal (nombre + avatar), crear proyecto en script.google.com, pegar `Code.gs`, añadir `WEBHOOK_URL`, ejecutar `enviarPrueba`, `reiniciarReferencia`, `instalarDisparador`; cómo cambiar iconos/umbral; nota sobre renombrados.
