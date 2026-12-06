const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');
const L = cargar();

const CAB = ['DISCO', 'GÉNERO', 'IDIOTA', 'Isra', 'Black', 'Votos ', 'MEDIA'];
const fila = (disco, votos, media) => [disco, 'g', 'x', '', '', votos, media];

test('calcularRanking ordena por media, votos y nombre', () => {
  const v = [CAB,
    fila('B - b', 3, 8.5),
    fila('A - a', 3, 8.5),
    fila('C - c', 5, 8.5),
    fila('D - d', 4, 9),
  ];
  assert.deepEqual(L.calcularRanking(v, 10, 3), ['D - d', 'C - c', 'A - a', 'B - b']);
});

test('calcularRanking filtra <3 votos, #DIV/0!, vacíos y texto', () => {
  const v = [CAB,
    fila('Uno', 1, 9.9),
    fila('Div', 0, '#DIV/0!'),
    fila('Vacio', '', ''),
    fila('Texto', 'muchos', 9),
    fila('Ok', 3, 7),
  ];
  assert.deepEqual(L.calcularRanking(v, 10, 3), ['Ok']);
});

test('calcularRanking acepta media como "8,40" y respeta top', () => {
  const v = [CAB, fila('X', 3, '8,40'), fila('Y', '4', '8,5'), fila('Z', 3, 1)];
  assert.deepEqual(L.calcularRanking(v, 2, 3), ['Y', 'X']);
});

test('calcularRanking localiza columnas por cabecera (columna nueva insertada, otros nombres)', () => {
  const v = [
    [' Disco', 'Género', 'Isra', 'Nuevo', 'Votos recibidos', 'Media'],
    ['P', 'g', '', 9, 3, 8],
    ['Q', 'g', '', 9, 3, 9],
  ];
  assert.deepEqual(L.calcularRanking(v, 20, 3), ['Q', 'P']);
});

test('calcularRanking lanza error si falta una columna', () => {
  assert.throws(() => L.calcularRanking([['Disco', 'Votos']], 5, 3), /Media/);
});

test('compararRankings detecta sube/baja/nuevo/sale', () => {
  const antes = ['A', 'B', 'C', 'D'];
  const ahora = ['B', 'A', 'C', 'E'];
  assert.deepEqual(L.compararRankings(antes, ahora), [
    { tipo: 'sube', nombre: 'B', pos: 1, antes: 2, delta: 1 },
    { tipo: 'baja', nombre: 'A', pos: 2, antes: 1, delta: 1 },
    { tipo: 'nuevo', nombre: 'E', pos: 4 },
    { tipo: 'sale', nombre: 'D', antes: 4 },
  ]);
});

test('compararRankings sin cambios devuelve []', () => {
  assert.deepEqual(L.compararRankings(['A', 'B'], ['A', 'B']), []);
});

test('formatearNombre usa raya', () => {
  assert.equal(L.formatearNombre('PISS - you made me - skin'), 'PISS — you made me - skin');
  assert.equal(L.formatearNombre('Greg Mendez – Beauty Land '), 'Greg Mendez — Beauty Land');
  assert.equal(L.formatearNombre('KMRU'), 'KMRU');
});

test('formatearLinea', () => {
  assert.equal(L.formatearLinea({ tipo: 'sube', nombre: 'A - B', pos: 3, antes: 5, delta: 2 }), '🔼 3. A — B (↑2)');
  assert.equal(L.formatearLinea({ tipo: 'baja', nombre: 'A - B', pos: 8, antes: 7, delta: 1 }), '🔻 8. A — B (↓1)');
  assert.equal(L.formatearLinea({ tipo: 'nuevo', nombre: 'A - B', pos: 20 }), '🆕 20. A — B (nuevo)');
  assert.equal(L.formatearLinea({ tipo: 'sale', nombre: 'A - B', antes: 50 }), '❌ A — B (sale, era 50.º)');
});

test('construirPayload omite secciones vacías y devuelve null sin cambios', () => {
  assert.equal(L.construirPayload([{ titulo: 'Estatales', color: 1, cambios: [] }], '06/12/2026'), null);
  const p = L.construirPayload([
    { titulo: 'Estatales', color: 1, cambios: [] },
    { titulo: 'Internacionales', color: 2, cambios: [{ tipo: 'nuevo', nombre: 'X - Y', pos: 1 }] },
  ], '06/12/2026');
  assert.equal(p.username, 'El CIS de Tezanos');
  assert.equal(p.content, '🔔 Cambios en el ranking – 06/12/2026');
  assert.equal(p.embeds.length, 1);
  assert.equal(p.embeds[0].title, 'Internacionales');
  assert.equal(p.embeds[0].color, 2);
  assert.equal(p.embeds[0].description, '```\n🆕 1. X — Y (nuevo)\n```');
});

test('construirPayload respeta los límites de Discord con muchos cambios', () => {
  const muchos = (n) => Array.from({ length: n }, (_, i) => ({
    tipo: 'baja', nombre: 'Artista con un nombre bastante largo ' + i + ' - Disco con título también largo', pos: i + 2, antes: i + 1, delta: 1,
  }));
  const largo = (n) => Array.from({ length: n }, (_, i) => 'Un artista con nombre larguísimo ' + i + ' - Un disco con un título larguísimo también');
  const p = L.construirPayload([
    { titulo: 'Estatales', color: 1, cambios: muchos(100), ranking: largo(20), top: 20 },
    { titulo: 'Internacionales', color: 2, cambios: muchos(100), ranking: largo(50), top: 50 },
  ], '06/12/2026');
  const total = p.content.length + p.embeds.reduce((s, e) => s + e.title.length + e.description.length, 0);
  assert.ok(total <= 6000, 'total ' + total);
  for (const e of p.embeds) {
    assert.ok(e.description.length <= 4096);
    assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(e.description), 'emoji partido');
    assert.match(e.description, /…y \d+ más\n```\n⚠️/);
  }
});

test('lineaEscano: los dos últimos cuando el top está lleno', () => {
  assert.equal(L.lineaEscano(['A - a', 'B - b', 'C - c'], 3),
    '⚠️ **A punto de perder su escaño:** 2. B — b · 3. C — c');
});

test('lineaEscano: vacía si el top no está lleno o es muy corto', () => {
  assert.equal(L.lineaEscano(['A - a', 'B - b'], 20), '');
  assert.equal(L.lineaEscano(['A - a'], 1), '');
});

test('construirPayload añade la línea del escaño bajo el bloque de cambios', () => {
  const p = L.construirPayload([
    { titulo: 'Internacionales', color: 2, cambios: [{ tipo: 'nuevo', nombre: 'X - Y', pos: 1 }], ranking: ['X - Y', 'A - a', 'B - b'], top: 3 },
  ], '06/12/2026');
  assert.equal(p.embeds[0].description,
    '```\n🆕 1. X — Y (nuevo)\n```\n⚠️ **A punto de perder su escaño:** 2. A — a · 3. B — b');
});
