const test = require('node:test');
const assert = require('node:assert/strict');
const { parsearCsv } = require('../csv');
const { ejecutar } = require('../bot');
const L = require('../logica');

test('parsearCsv: comillas, comas decimales, saltos de línea y BOM', () => {
  const t = '﻿DISCO,GÉNERO,Votos ,MEDIA\r\n"PISS - you made me","línea 1\nlínea 2",6,"9,07"\r\n"Dice ""hola""",,3,"8,40"\r\n';
  assert.deepEqual(parsearCsv(t), [
    ['DISCO', 'GÉNERO', 'Votos ', 'MEDIA'],
    ['PISS - you made me', 'línea 1\nlínea 2', '6', '9,07'],
    ['Dice "hola"', '', '3', '8,40'],
  ]);
});

test('CSV publicado de la hoja da el ranking esperado', () => {
  const t = 'DISCO,Votos ,MEDIA\n"A - a",6,"8,50"\n"B - b",1,"9,90"\n"C - c",3,"8,90"\n"D - d",0,#DIV/0!\n';
  assert.deepEqual(L.calcularRanking(parsearCsv(t), 50, 3), ['C - c', 'A - a']);
});

function simulador(rankings) {
  const enviados = [];
  return {
    enviados,
    leerRankings: async () => rankings,
    enviar: async (p) => { enviados.push(p); },
  };
}

test('comprobar: primera ejecución guarda referencia sin publicar', async () => {
  const s = simulador({ est: ['X'], int: ['A', 'B'] });
  const nuevo = await ejecutar({ modo: 'comprobar', estado: null, fecha: '06/12/2026', ...s });
  assert.deepEqual(nuevo, { est: ['X'], int: ['A', 'B'] });
  assert.equal(s.enviados.length, 0);
});

test('comprobar: sin cambios no publica', async () => {
  const s = simulador({ est: ['X'], int: ['A', 'B'] });
  const estado = { est: ['X'], int: ['A', 'B'] };
  assert.deepEqual(await ejecutar({ modo: 'comprobar', estado, fecha: 'f', ...s }), estado);
  assert.equal(s.enviados.length, 0);
});

test('comprobar: con cambios publica y avanza el estado', async () => {
  const s = simulador({ est: ['X'], int: ['B', 'A'] });
  const nuevo = await ejecutar({ modo: 'comprobar', estado: { est: ['X'], int: ['A', 'B'] }, fecha: '06/12/2026', ...s });
  assert.deepEqual(nuevo, { est: ['X'], int: ['B', 'A'] });
  assert.equal(s.enviados.length, 1);
  assert.equal(s.enviados[0].content, '🔔 Cambios en el ranking – 06/12/2026');
  assert.equal(s.enviados[0].embeds[0].title, 'Internacionales');
});

test('comprobar: error temporal de Discord no avanza el estado', async () => {
  const estado = { est: [], int: ['A', 'B'] };
  const err = Object.assign(new Error('x'), { codigo: 503 });
  await assert.rejects(ejecutar({
    modo: 'comprobar', estado, fecha: 'f',
    leerRankings: async () => ({ est: [], int: ['B', 'A'] }),
    enviar: async () => { throw err; },
  }));
});

test('comprobar: error 400 de Discord se omite y avanza el estado', async () => {
  const err = Object.assign(new Error('x'), { codigo: 400 });
  const nuevo = await ejecutar({
    modo: 'comprobar', estado: { est: [], int: ['A', 'B'] }, fecha: 'f',
    leerRankings: async () => ({ est: [], int: ['B', 'A'] }),
    enviar: async () => { throw err; },
  });
  assert.deepEqual(nuevo, { est: [], int: ['B', 'A'] });
});

test('prueba: envía mensaje y no toca el estado ni lee la hoja', async () => {
  const s = simulador(null);
  s.leerRankings = async () => { throw new Error('no debería leer'); };
  const estado = { est: ['X'], int: [] };
  assert.equal(await ejecutar({ modo: 'prueba', estado, fecha: 'f', ...s }), estado);
  assert.equal(s.enviados.length, 1);
  assert.equal(s.enviados[0].username, 'El CIS de Tezanos');
});

test('completo: publica la lista numerada y la toma como referencia', async () => {
  const s = simulador({ est: ['X - x'], int: ['A - a', 'B - b'] });
  const nuevo = await ejecutar({ modo: 'completo', estado: null, fecha: '06/12/2026', ...s });
  assert.deepEqual(nuevo, { est: ['X - x'], int: ['A - a', 'B - b'] });
  assert.equal(s.enviados[0].embeds[1].description, '```\n1. A — a\n2. B — b\n```');
});

test('referencia: guarda sin publicar', async () => {
  const s = simulador({ est: ['X'], int: ['A'] });
  assert.deepEqual(await ejecutar({ modo: 'referencia', estado: null, fecha: 'f', ...s }), { est: ['X'], int: ['A'] });
  assert.equal(s.enviados.length, 0);
});

test('comprobar y completo incluyen la línea del escaño con el top lleno', async () => {
  const L2 = require('../logica');
  const int = Array.from({ length: 50 }, (_, i) => 'Disco ' + (i + 1) + ' - d');
  const antes = int.slice(); [antes[0], antes[1]] = [antes[1], antes[0]];
  const s = simulador({ est: ['X'], int });
  await ejecutar({ modo: 'comprobar', estado: { est: ['X'], int: antes }, fecha: 'f', ...s });
  await ejecutar({ modo: 'completo', estado: null, fecha: 'f', ...s });
  for (const p of s.enviados) {
    const e = p.embeds.find((x) => x.title === 'Internacionales');
    assert.ok(e.description.endsWith('\n⚠️ **A punto de perder su escaño:** 49. Disco 49 — d · 50. Disco 50 — d'), e.description);
  }
  assert.equal(L2.CONFIG.SECCIONES.find((x) => x.clave === 'int').top, 50);
});

test('Estatales cuenta los 20 con mejor media sin mínimo de votos; Internacionales exige 3', () => {
  const L3 = require('../logica');
  const est = L3.CONFIG.SECCIONES.find((x) => x.clave === 'est');
  const int = L3.CONFIG.SECCIONES.find((x) => x.clave === 'int');
  assert.equal(int.minVotos, 3);
  const hoja = [['Disco', 'Votos recibidos', 'Media'], ['Uno - u', '1', '9,00'], ['Div - d', '0', '#DIV/0!'], ['Tres - t', '3', '8,00']];
  assert.deepEqual(L3.calcularRanking(hoja, est.top, est.minVotos), ['Uno - u', 'Tres - t']);
});
