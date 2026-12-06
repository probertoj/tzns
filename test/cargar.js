// Carga la lógica pura del bot para las pruebas.
const path = require('node:path');

function cargar() {
  return require(path.join(__dirname, '..', 'logica.js'));
}

module.exports = { cargar };
