// Filas reales de la pestaña "Internacionales" (06/12/2026): disco, votos, media.
// Los nombres vienen recortados por el conector de Drive; la lógica no depende de ellos.
const test = require('node:test');
const assert = require('node:assert/strict');
const { cargar } = require('./cargar');
const L = cargar();

const REAL = `PISS - you mad...|6|9,07
Prism Shores -...|6|8,98
Gloios - Prensado|5|8,96
Westside Cowbo... A|6|8,94
Trá Pháidín - ...|6|8,86
Blue Communica...|6|8,76
Kevin Morby - ...|5|8,74
Mandy, Indiana...|5|8,72
Rafael Anton I...|5|8,66
Antropoceno - ...|6|8,64
Dominique A - ...|6|8,60
Caterina Barbi...|4|8,56
@ - Autosmile|6|8,55
Bill Callahan ...|5|8,52
Panopticon - D...|4|8,47
By Storm - My ...|4|8,45
Charli xcx - M...|5|8,44
Homework - Ban...|5|8,42
Steven Wilson ...|1|8,40
Picture - Eeee...|3|8,37
Gilla Band - P...|5|8,36
Phoebe Bridger...|6|8,32
Carl Craig - M...|3|8,30
mars kumari & ...|4|8,30
Neurosis - An ...|6|8,28
Kaatayra - Cam...|5|8,26
Asia Menor - Vaho|4|8,25
Miserere Lumin...|4|8,21
Blackchai - Ma...|1|8,20
Various Artist...|5|8,17
Greg Mendez – ...|6|8,15
Gladie - No Ne...|5|8,14
Bullseye - Bul...|5|8,14
Ratboys - Sing...|6|8,13
Westside Cowbo... B|5|8,12
The Scythe - S...|4|8,10
Hannah Peel, B...|6|8,10
Gorrch - Still...|3|8,07
Trooper Salute...|4|8,02
The Blackburns...|6|8,02
Courtney Barne...|6|8,01
Black Milk - C...|3|8,00
Guided By Voic...|1|8,00
Powerplant - B...|1|8,00
Rome Streetz -...|1|8,00
The Beach Boys...|1|8,00
The Saddest La...|2|7,96
Saint Abdullah...|2|7,95
KMRU - Kin|5|7,94
Colleen - Libr...|5|7,92
Cancer House -...|5|7,91
Joe Glass - Sn...|6|7,91
Chyna Baejing ...|3|7,90
Kim Gordon - P...|2|7,90
Whitney's Play...||7,90
Nadia Struiwig...|3|7,90`;

const CAB = ['DISCO', 'GÉNERO', 'IDIOTA', 'DIVERSIDAD', 'LINK', 'Tier', 'Isra', 'probertoj',
  'Mohorte', 'Black', 'Ferraia', 'Cronopio', 'Poliptoton', 'Chou', 'Votos ', 'MEDIA'];

function hoja() {
  const filas = REAL.split('\n').map((l) => {
    const [d, v, m] = l.split('|');
    return [d, '', '', '', '', 'Excel', '', '', '', '', '', '', '', '', v, m];
  });
  return [CAB, ...filas];
}

test('ranking real: PISS primero, excluye discos con <3 votos', () => {
  const r = L.calcularRanking(hoja(), 50, 3);
  assert.equal(r[0], 'PISS - you mad...');
  assert.ok(!r.includes('Steven Wilson ...'));
  assert.ok(!r.includes("Whitney's Play..."));
  assert.equal(r.length, 46); // 56 filas - 10 con <3 votos o sin votos
  // empate 8,14: Gladie y Bullseye con 5 votos -> alfabético
  assert.ok(r.indexOf('Bullseye - Bul...') < r.indexOf('Gladie - No Ne...'));
});

test('cambio de voto real produce el mensaje esperado', () => {
  const antes = L.calcularRanking(hoja(), 50, 3);
  const h = hoja();
  const bill = h.findIndex((f) => f[0] === 'Bill Callahan ...');
  h[bill][15] = 9.5; // Bill Callahan sube al 1
  const ahora = L.calcularRanking(h, 50, 3);
  const cambios = L.compararRankings(antes, ahora);
  const p = L.construirPayload([{ titulo: 'Internacionales', color: 1, cambios }], '06/12/2026');
  const lineas = p.embeds[0].description.split('\n');
  assert.equal(lineas[1], '🔼 1. Bill Callahan ... (↑13)');
  assert.equal(lineas[2], '🔻 2. PISS — you mad... (↓1)');
  assert.equal(lineas.length, 2 + 14); // 14 discos se mueven (posiciones 1..14)
});
