'use strict';
/**
 * El CIS de Tezanos — se ejecuta en GitHub Actions.
 *
 *   node bot.js [comprobar|prueba|referencia|completo]
 *
 *   comprobar  (por defecto) publica los cambios respecto a lo último publicado.
 *   prueba     manda un mensaje corto al canal para comprobar el webhook.
 *   referencia toma el ranking actual como punto de partida, sin publicar.
 *   completo   publica el ranking entero y lo toma como punto de partida.
 *
 * Variables de entorno: WEBHOOK_URL, CSV_INTERNACIONALES, CSV_ESTATALES,
 * ESTADO_PATH (opcional, por defecto estado/estado.json).
 *
 * Los registros de Actions pueden ser públicos: este script no imprime el ranking ni las URLs.
 */
const fs = require('node:fs');
const path = require('node:path');
const L = require('./logica');
const { parsearCsv } = require('./csv');

const C = L.CONFIG;

function fechaHoy() {
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: C.ZONA, day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date());
}

function conAvatar(p) {
  if (C.AVATAR_URL) p.avatar_url = C.AVATAR_URL;
  return p;
}

/** Lógica de cada modo, sin E/S propia: recibe cómo leer y cómo enviar. Devuelve el nuevo estado. */
async function ejecutar({ modo, leerRankings, enviar, estado, fecha, log = () => {} }) {
  if (modo === 'prueba') {
    await enviar(conAvatar({ username: C.NOMBRE_BOT, content: '📊 El CIS de Tezanos está en el aire. Margen de error: el de siempre.' }));
    log('Mensaje de prueba enviado.');
    return estado;
  }

  const ahora = await leerRankings();

  if (modo === 'referencia') {
    log('Referencia guardada.');
    return ahora;
  }

  if (modo === 'completo') {
    const embeds = C.SECCIONES.map((s) => ({
      title: s.titulo,
      color: s.color,
      description: L.descripcion_((ahora[s.clave] || []).map((n, i) => (i + 1) + '. ' + L.formatearNombre(n)), ahora[s.clave], s.top),
    }));
    await enviar(conAvatar({ username: C.NOMBRE_BOT, content: '📊 Ranking a ' + fecha, embeds }));
    log('Ranking completo publicado.');
    return ahora;
  }

  // comprobar
  if (!estado) {
    log('Primera ejecución: ranking actual guardado como referencia, no se publica nada.');
    return ahora;
  }
  const secciones = C.SECCIONES.map((s) => ({
    titulo: s.titulo,
    color: s.color,
    cambios: L.compararRankings(estado[s.clave] || [], ahora[s.clave] || []),
    ranking: ahora[s.clave] || [],
    top: s.top,
  }));
  // Culpables: quien haya cambiado alguna nota desde la revisión anterior.
  const payload = L.construirPayload(secciones, fecha, L.buscarCulpables(estado.votos, ahora.votos));
  if (!payload) {
    log('Sin cambios.');
    // El ranking de referencia sigue siendo el publicado; las notas se actualizan
    // para que la culpa sea solo de quien toque votos justo antes del próximo cambio.
    return ahora.votos ? { ...estado, votos: ahora.votos } : estado;
  }
  try {
    await enviar(payload);
    log('Cambios publicados.');
  } catch (e) {
    // Temporal (red, 429, 5xx): no se avanza el estado y se reintenta en la próxima ejecución.
    // Permanente (otro 4xx): se registra y se avanza, para no reenviar siempre un mensaje inválido.
    if (!(e.codigo >= 400 && e.codigo < 500 && e.codigo !== 429)) throw e;
    log('Discord rechazó el mensaje (' + e.codigo + '); se omite.');
  }
  return ahora;
}

// ===================== E/S reales =====================

async function leerCsv(url, nombreVar) {
  if (!url) throw new Error('Falta la variable ' + nombreVar);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(nombreVar + ': la descarga respondió ' + res.status);
  const texto = await res.text();
  if (/^\s*</.test(texto)) {
    throw new Error(nombreVar + ': no es un CSV. ¿Está la pestaña publicada en la web como CSV?');
  }
  return parsearCsv(texto);
}

async function leerRankingsReales() {
  const out = { votos: {} };
  for (const s of C.SECCIONES) {
    const values = await leerCsv(process.env[s.csv], s.csv);
    out[s.clave] = L.calcularRanking(values, s.top, s.minVotos);
    out.votos[s.clave] = L.leerVotos(values);
  }
  return out;
}

async function enviarDiscord(payload) {
  const url = process.env.WEBHOOK_URL;
  if (!url) throw new Error('Falta la variable WEBHOOK_URL');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = new Error('Discord respondió ' + res.status + ': ' + (await res.text()).slice(0, 300));
    err.codigo = res.status;
    throw err;
  }
}

async function main() {
  const modo = process.argv[2] || 'comprobar';
  if (!['comprobar', 'prueba', 'referencia', 'completo'].includes(modo)) {
    throw new Error('Modo desconocido: ' + modo);
  }
  const ruta = process.env.ESTADO_PATH || path.join('estado', 'estado.json');
  const estado = fs.existsSync(ruta) ? JSON.parse(fs.readFileSync(ruta, 'utf8')) : null;
  const nuevo = await ejecutar({
    modo, estado, fecha: fechaHoy(),
    leerRankings: leerRankingsReales, enviar: enviarDiscord, log: console.log,
  });
  if (nuevo) {
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, JSON.stringify(nuevo));
  }
}

if (require.main === module) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}

module.exports = { ejecutar };
