const L = require('../config/limites');

function validarProducto(datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos) || typeof datos.nombre !== 'string') {
        return { valido: false, error: { codigo: 'NOMBRE_INVALIDO', mensaje: 'El nombre es obligatorio y debe ser texto.' } };
    }
    const nombre = datos.nombre.trim();
    const { precio, stock } = datos;
    if (nombre.length < L.NOMBRE_MINIMO || nombre.length > L.NOMBRE_MAXIMO) {
        return { valido: false, error: { codigo: 'NOMBRE_INVALIDO', mensaje: `El nombre debe tener entre ${L.NOMBRE_MINIMO} y ${L.NOMBRE_MAXIMO} caracteres.` } };
    }
    if (!Number.isSafeInteger(precio) || precio < L.PRECIO_MINIMO || precio > L.PRECIO_MAXIMO) {
        return { valido: false, error: { codigo: 'PRECIO_INVALIDO', mensaje: `El precio debe ser un entero entre ${L.PRECIO_MINIMO} y ${L.PRECIO_MAXIMO}.` } };
    }
    if (!Number.isSafeInteger(stock) || stock < L.STOCK_MINIMO || stock > L.STOCK_MAXIMO) {
        return { valido: false, error: { codigo: 'STOCK_INVALIDO', mensaje: `El stock debe ser un entero entre ${L.STOCK_MINIMO} y ${L.STOCK_MAXIMO}.` } };
    }
    return { valido: true, datos: { nombre, precio, stock } };
}
module.exports = { validarProducto };
