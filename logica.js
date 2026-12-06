// El CIS de Tezanos: lógica pura (ranking, comparación y formato del mensaje).
'use strict';

// ===================== CONFIGURACIÓN =====================
var CONFIG = {
  // El orden de esta lista es el orden de los bloques en el mensaje.
  // `csv`: nombre de la variable de entorno con la URL del CSV publicado de cada pestaña.
  SECCIONES: [
    { clave: 'est', csv: 'CSV_ESTATALES', titulo: 'Estatales', top: 20, minVotos: 0, color: 0xE5484D },
    { clave: 'int', csv: 'CSV_INTERNACIONALES', titulo: 'Internacionales', top: 50, minVotos: 3, color: 0x4F7CF7 },
  ],
  NOMBRE_BOT: 'El CIS de Tezanos',
  AVATAR_URL: '', // opcional: URL de una imagen. Vacío = el avatar configurado en el webhook.
  ZONA: 'Europe/Madrid',
  ICONOS: { sube: '🔼', baja: '🔻', nuevo: '🆕', sale: '❌' },
};

// ===================== LÓGICA (sin APIs de Google) =====================

function normalizarCabecera_(s) {
  return String(s == null ? '' : s).trim().toLowerCase();
}

function aNumero_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : NaN;
  var s = String(v == null ? '' : v).trim().replace(',', '.');
  if (s === '' || !/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
}

/** Devuelve los nombres de disco del top, en orden. values = hoja completa (fila 1 = cabecera). */
function calcularRanking(values, top, minVotos) {
  var cab = (values[0] || []).map(normalizarCabecera_);
  var iDisco = cab.indexOf('disco');
  var iVotos = -1;
  for (var i = 0; i < cab.length; i++) if (cab[i].indexOf('votos') === 0) { iVotos = i; break; }
  var iMedia = cab.indexOf('media');
  if (iDisco < 0 || iVotos < 0 || iMedia < 0) {
    throw new Error('No encuentro las columnas Disco/Votos/Media en la cabecera: ' + JSON.stringify(values[0]));
  }
  var filas = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var nombre = String(row[iDisco] == null ? '' : row[iDisco]).trim();
    var votos = aNumero_(row[iVotos]);
    var media = aNumero_(row[iMedia]);
    if (!nombre || isNaN(votos) || isNaN(media) || votos < minVotos) continue;
    filas.push({ nombre: nombre, votos: votos, media: media });
  }
  filas.sort(function (a, b) {
    if (b.media !== a.media) return b.media - a.media;
    if (b.votos !== a.votos) return b.votos - a.votos;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
  return filas.slice(0, top).map(function (f) { return f.nombre; });
}

/** Cambios entre dos rankings (listas de nombres). */
function compararRankings(antes, ahora) {
  var posAntes = {};
  antes.forEach(function (n, i) { posAntes[n] = i + 1; });
  var enAhora = {};
  var cambios = [];
  ahora.forEach(function (n, i) {
    var pos = i + 1;
    enAhora[n] = true;
    var a = posAntes[n];
    if (a === undefined) cambios.push({ tipo: 'nuevo', nombre: n, pos: pos });
    else if (pos < a) cambios.push({ tipo: 'sube', nombre: n, pos: pos, antes: a, delta: a - pos });
    else if (pos > a) cambios.push({ tipo: 'baja', nombre: n, pos: pos, antes: a, delta: pos - a });
  });
  antes.forEach(function (n, i) {
    if (!enAhora[n]) cambios.push({ tipo: 'sale', nombre: n, antes: i + 1 });
  });
  return cambios;
}

function formatearNombre(s) {
  return String(s).trim().replace(/\s+[-–—]\s+/, ' — ');
}

function formatearLinea(c) {
  var I = CONFIG.ICONOS;
  var n = formatearNombre(c.nombre);
  switch (c.tipo) {
    case 'sube': return I.sube + ' ' + c.pos + '. ' + n + ' (↑' + c.delta + ')';
    case 'baja': return I.baja + ' ' + c.pos + '. ' + n + ' (↓' + c.delta + ')';
    case 'nuevo': return I.nuevo + ' ' + c.pos + '. ' + n + ' (nuevo)';
    case 'sale': return I.sale + ' ' + n + ' (sale, era ' + c.antes + '.º)';
  }
  return n;
}

// Discord: máx. 4096 caracteres por descripción y 6000 en total por mensaje.
// Cada bloque (más su línea de escaño) tiene un presupuesto que garantiza que dos caben en un mensaje.
var MAX_BLOQUE = 2500;

/** "A punto de perder su escaño": los dos últimos del top, solo si el top está lleno. */
function lineaEscano(ranking, top) {
  if (!ranking || top < 2 || ranking.length < top) return '';
  var ultimos = [top - 1, top].map(function (pos) { return pos + '. ' + formatearNombre(ranking[pos - 1]); });
  return '⚠️ **A punto de perder su escaño:** ' + ultimos.join(' · ');
}

/** Bloque de código y, debajo, la línea de escaño si procede. */
function descripcion_(lineas, ranking, top) {
  var escano = lineaEscano(ranking, top);
  return bloqueCodigo_(lineas) + (escano ? '\n' + escano : '');
}

/** Bloque de código recortado por líneas completas (nunca parte un emoji). */
function bloqueCodigo_(lineas, max) {
  max = max || MAX_BLOQUE;
  var usadas = [];
  var largo = 0;
  for (var i = 0; i < lineas.length; i++) {
    var resto = lineas.length - i;
    var cola = resto > 1 ? ('\n…y ' + (resto - 1) + ' más').length : 0;
    if (largo + lineas[i].length + 1 + cola > max) {
      usadas.push('…y ' + resto + ' más');
      break;
    }
    usadas.push(lineas[i]);
    largo += lineas[i].length + 1;
  }
  return '```\n' + usadas.join('\n') + '\n```';
}

// ===================== CULPABLES =====================

/**
 * Notas de cada votante por disco: {disco: {votante: valor}}.
 * Votantes = columnas entre "Tier" y "Votos…" (así se detectan columnas nuevas).
 */
function leerVotos(values) {
  var cab = (values[0] || []).map(normalizarCabecera_);
  var iDisco = cab.indexOf('disco');
  var iTier = cab.indexOf('tier');
  var iVotos = -1;
  for (var i = 0; i < cab.length; i++) if (cab[i].indexOf('votos') === 0) { iVotos = i; break; }
  if (iDisco < 0 || iTier < 0 || iVotos <= iTier + 1) return {};
  // Si dos columnas se llaman igual, la segunda se guarda como "Nombre#2" para que no se pisen.
  var votantes = [];
  var repes = {};
  for (var c = iTier + 1; c < iVotos; c++) {
    var nombre = String(values[0][c] == null ? '' : values[0][c]).trim();
    if (!nombre) continue;
    repes[nombre] = (repes[nombre] || 0) + 1;
    votantes.push({ col: c, nombre: repes[nombre] > 1 ? nombre + '#' + repes[nombre] : nombre });
  }
  var out = {};
  for (var r = 1; r < values.length; r++) {
    var disco = String(values[r][iDisco] == null ? '' : values[r][iDisco]).trim();
    if (!disco) continue;
    var notas = {};
    votantes.forEach(function (v) {
      var x = values[r][v.col];
      notas[v.nombre] = String(x == null ? '' : x).trim();
    });
    out[disco] = notas;
  }
  return out;
}

/** Votantes con alguna nota distinta entre dos lecturas ({seccion: leerVotos(...)}). Sin datos previos: []. */
function buscarCulpables(antes, ahora) {
  if (!antes || !ahora) return [];
  var vistos = {};
  var culpables = [];
  Object.keys(ahora).forEach(function (sec) {
    var a = antes[sec] || {};
    var b = ahora[sec] || {};
    Object.keys(b).forEach(function (disco) {
      var na = a[disco] || {};
      var nb = b[disco];
      var votantes = Object.keys(nb).concat(Object.keys(na));
      votantes.forEach(function (v) {
        if ((na[v] || '') === (nb[v] || '')) return;
        var real = v.replace(/#\d+$/, ''); // "Nombre#2" -> "Nombre"
        var k = real.toLowerCase();
        if (vistos[k]) return;
        vistos[k] = true;
        culpables.push(real);
      });
    });
  });
  return culpables;
}

function lineaCulpa(nombres) {
  if (!nombres || !nombres.length) return '';
  var n = nombres.map(function (x) { return '**' + x + '**'; });
  if (n.length === 1) return '🫵 Por culpa del idiota ' + n[0];
  return '🫵 Por culpa de los idiotas ' + n.slice(0, -1).join(', ') + ' y ' + n[n.length - 1];
}

/**
 * secciones: [{titulo, color, cambios, ranking?, top?}], culpables?: string[]
 * -> payload de webhook, o null si no hay cambios.
 */
function construirPayload(secciones, fecha, culpables) {
  var embeds = [];
  secciones.forEach(function (s) {
    if (!s.cambios || !s.cambios.length) return;
    embeds.push({ title: s.titulo, color: s.color, description: descripcion_(s.cambios.map(formatearLinea), s.ranking, s.top) });
  });
  if (!embeds.length) return null;
  var culpa = lineaCulpa(culpables);
  if (culpa) embeds[embeds.length - 1].description += '\n\n' + culpa;
  var p = { username: CONFIG.NOMBRE_BOT, content: '🔔 Cambios en el ranking – ' + fecha, embeds: embeds };
  if (CONFIG.AVATAR_URL) p.avatar_url = CONFIG.AVATAR_URL;
  return p;
}

module.exports = {
  CONFIG: CONFIG,
  aNumero_: aNumero_,
  calcularRanking: calcularRanking,
  compararRankings: compararRankings,
  formatearNombre: formatearNombre,
  formatearLinea: formatearLinea,
  bloqueCodigo_: bloqueCodigo_,
  lineaEscano: lineaEscano,
  descripcion_: descripcion_,
  leerVotos: leerVotos,
  buscarCulpables: buscarCulpables,
  lineaCulpa: lineaCulpa,
  construirPayload: construirPayload,
};
