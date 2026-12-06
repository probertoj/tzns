const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logica');
const { ejecutar } = require('../bot');

const CAB = ['DISCO', 'LINK', 'Tier', 'Isra', 'probertoj', 'Black', 'Votos ', 'MEDIA'];

test('leerVotos: columnas entre Tier y Votos, por disco', () => {
  const v = [CAB, ['A - a', 'l', 'Excel', '', '9', '8,5', '2', '8,75'], ['B - b', 'l', 'Sí', '7', '', '', '1', '7']];
  assert.deepEqual(L.leerVotos(v), {
    'A - a': { Isra: '', probertoj: '9', Black: '8,5' },
    'B - b': { Isra: '7', probertoj: '', Black: '' },
  });
});

test('leerVotos: detecta una columna de votante nueva', () => {
  const v = [['Disco', 'Tier', 'Isra', 'Nuevo', 'Votos recibidos', 'Media'], ['A', 'Sí', '', '8', '1', '8']];
  assert.deepEqual(L.leerVotos(v), { A: { Isra: '', Nuevo: '8' } });
});

test('leerVotos: sin columna Tier devuelve {}', () => {
  assert.deepEqual(L.leerVotos([['Disco', 'Votos', 'Media'], ['A', '1', '8']]), {});
});

test('buscarCulpables: quien cambia, añade o borra una nota; sin repetir y en orden', () => {
  const antes = { int: { A: { Isra: '', Black: '8' }, B: { Isra: '7', Black: '' } }, est: { X: { Chou: '9' } } };
  const ahora = { int: { A: { Isra: '9', Black: '8' }, B: { Isra: '', Black: '' } }, est: { X: { Chou: '9,5', Black: '' } } };
  assert.deepEqual(L.buscarCulpables(antes, ahora), ['Isra', 'Chou']);
});

test('buscarCulpables: misma persona con distinta capitalización cuenta una vez', () => {
  const antes = { int: { A: { probertoj: '' } }, est: { X: { Probertoj: '' } } };
  const ahora = { int: { A: { probertoj: '9' } }, est: { X: { Probertoj: '8' } } };
  assert.deepEqual(L.buscarCulpables(antes, ahora), ['probertoj']);
});

test('buscarCulpables: disco nuevo culpa a quien lo ha votado; sin datos previos, nadie', () => {
  assert.deepEqual(L.buscarCulpables({ int: {} }, { int: { N: { Isra: '', Black: '8' } } }), ['Black']);
  assert.deepEqual(L.buscarCulpables(undefined, { int: { N: { Black: '8' } } }), []);
});

test('lineaCulpa: singular, plural y vacío', () => {
  assert.equal(L.lineaCulpa(['Black']), '🫵 Por culpa del idiota **Black**');
  assert.equal(L.lineaCulpa(['Black', 'Chou']), '🫵 Por culpa de los idiotas **Black** y **Chou**');
  assert.equal(L.lineaCulpa(['A', 'B', 'C']), '🫵 Por culpa de los idiotas **A**, **B** y **C**');
  assert.equal(L.lineaCulpa([]), '');
});

test('construirPayload: la línea de culpa va al final del último bloque', () => {
  const p = L.construirPayload([
    { titulo: 'Estatales', color: 1, cambios: [{ tipo: 'nuevo', nombre: 'X', pos: 1 }] },
    { titulo: 'Internacionales', color: 2, cambios: [{ tipo: 'nuevo', nombre: 'Y', pos: 1 }] },
  ], 'f', ['Black']);
  assert.ok(!p.embeds[0].description.includes('culpa'));
  assert.ok(p.embeds[1].description.endsWith('\n\n🫵 Por culpa del idiota **Black**'));
});

function sim(lectura) {
  const enviados = [];
  return { enviados, leerRankings: async () => lectura, enviar: async (p) => { enviados.push(p); } };
}

test('comprobar: publica culpando a quien cambió votos y guarda las notas nuevas', async () => {
  const estado = { est: [], int: ['A', 'B'], votos: { est: {}, int: { A: { Black: '8' }, B: { Black: '7' } } } };
  const ahora = { est: [], int: ['B', 'A'], votos: { est: {}, int: { A: { Black: '8' }, B: { Black: '9' } } } };
  const s = sim(ahora);
  const nuevo = await ejecutar({ modo: 'comprobar', estado, fecha: 'f', ...s });
  assert.deepEqual(nuevo, ahora);
  assert.match(s.enviados[0].embeds[0].description, /Por culpa del idiota \*\*Black\*\*$/);
});

test('comprobar sin cambios de ranking: no publica pero actualiza las notas', async () => {
  const estado = { est: [], int: ['A'], votos: { est: {}, int: { A: { Black: '8' } } } };
  const ahora = { est: [], int: ['A'], votos: { est: {}, int: { A: { Black: '8,1' } } } };
  const s = sim(ahora);
  const nuevo = await ejecutar({ modo: 'comprobar', estado, fecha: 'f', ...s });
  assert.equal(s.enviados.length, 0);
  assert.deepEqual(nuevo, { est: [], int: ['A'], votos: ahora.votos });
});

test('comprobar con estado antiguo (sin notas): publica sin línea de culpa', async () => {
  const s = sim({ est: [], int: ['B', 'A'], votos: { est: {}, int: { A: { Black: '8' } } } });
  await ejecutar({ modo: 'comprobar', estado: { est: [], int: ['A', 'B'] }, fecha: 'f', ...s });
  assert.ok(!s.enviados[0].embeds[0].description.includes('culpa'));
});

test('columnas de votante con el mismo nombre no se pisan y se culpa con el nombre real', () => {
  const cab = ['DISCO', 'Tier', 'Mohorte y sus preocupaciones', 'Otro', 'Mohorte y sus preocupaciones', 'Votos ', 'MEDIA'];
  const antes = { int: L.leerVotos([cab, ['Mandy', 'Excel', '', '', '', '5', '8,72']]) };
  const ahora = { int: L.leerVotos([cab, ['Mandy', 'Excel', '7,8', '', '', '6', '8,57']]) };
  assert.deepEqual(L.buscarCulpables(antes, ahora), ['Mohorte y sus preocupaciones']);
});
