const L = require('../config/limites');

function esIdValido(id) {
    return Number.isSafeInteger(id) && id >= L.ID_MINIMO && id <= L.ID_MAXIMO;
}

function validarIdParametro(valor) {
    if (typeof valor !== 'string' || !/^[1-9][0-9]*$/.test(valor) || /\s/.test(valor)) return null;
    const id = Number(valor);
    return esIdValido(id) ? id : null;
}

module.exports = { esIdValido, validarIdParametro };
