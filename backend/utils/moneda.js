const L = require('../config/limites');

function esImporteValido(valor, maximo = L.TOTAL_MAXIMO) {
    return Number.isSafeInteger(valor) && valor >= 1 && valor <= maximo;
}
// Solo para valores recuperados de MySQL, no para entradas HTTP.
function normalizarImporte(valor, maximo = L.TOTAL_MAXIMO) {
    if (typeof valor !== 'number' && (typeof valor !== 'string' || !/^[0-9]+(?:\.0+)?$/.test(valor) || /\s/.test(valor))) {
        throw new RangeError('Importe almacenado incompatible.');
    }
    const numero = Number(valor);
    if (!esImporteValido(numero, maximo)) throw new RangeError('Importe almacenado incompatible.');
    return numero;
}
module.exports = { esImporteValido, normalizarImporte };
