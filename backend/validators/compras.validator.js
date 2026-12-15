const L = require('../config/limites');
const { esIdValido } = require('./id.validator');

function fallo(codigo, mensaje) {
    return { valido: false, error: { codigo, mensaje } };
}
function validarCompra(datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos) || !Array.isArray(datos.items) || datos.items.length === 0) {
        return fallo('COMPRA_INVALIDA', 'La compra debe contener al menos un producto.');
    }
    const ids = new Set();
    const items = [];
    for (const item of datos.items) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return fallo('COMPRA_INVALIDA', 'Cada elemento debe ser un objeto.');
        const { id, cantidad } = item;
        if (!esIdValido(id)) return fallo('ID_INVALIDO', 'El ID del producto no es válido.');
        if (!Number.isSafeInteger(cantidad) || cantidad < L.CANTIDAD_MINIMA || cantidad > L.CANTIDAD_MAXIMA) {
            return fallo('CANTIDAD_INVALIDA', `La cantidad debe ser un entero entre ${L.CANTIDAD_MINIMA} y ${L.CANTIDAD_MAXIMA}.`);
        }
        if (ids.has(id)) return fallo('PRODUCTO_DUPLICADO', 'No se permiten productos duplicados en la compra.');
        ids.add(id);
        items.push({ id, cantidad });
    }
    return { valido: true, datos: { items } };
}
module.exports = { validarCompra };
