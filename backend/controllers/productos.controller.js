const db = require('../db/connection');
const L = require('../config/limites');
const { normalizarImporte } = require('../utils/moneda');
const { responderError } = require('../utils/respuestas');
const normalizar = p => ({ ...p, precio: normalizarImporte(p.precio, L.PRECIO_MAXIMO) });
const noEncontrado = res => responderError(res, 404, 'PRODUCTO_NO_ENCONTRADO', 'Producto no encontrado');
async function obtenerProductos(req, res) {
    const [filas] = await db.query('SELECT * FROM productos');
    return res.json(filas.map(normalizar));
}
async function obtenerProductoPorId(req, res) {
    const [filas] = await db.query('SELECT * FROM productos WHERE id = ?', [res.locals.idValidado]);
    return filas.length ? res.json(normalizar(filas[0])) : noEncontrado(res);
}
async function crearProducto(req, res) {
    const { nombre, precio, stock } = res.locals.datosValidados;
    const [resultado] = await db.query('INSERT INTO productos (nombre, precio, stock) VALUES (?, ?, ?)', [nombre, precio, stock]);
    return res.status(201).json({ id: resultado.insertId, nombre, precio, stock });
}
async function actualizarProducto(req, res) {
    const id = res.locals.idValidado;
    const { nombre, precio, stock } = res.locals.datosValidados;
    const [resultado] = await db.query('UPDATE productos SET nombre = ?, precio = ?, stock = ? WHERE id = ?', [nombre, precio, stock, id]);
    // mysql2 activa FOUND_ROWS por defecto: una actualización sin cambios también cuenta.
    if (!resultado.affectedRows) return noEncontrado(res);
    return res.status(200).json({ id, nombre, precio, stock });
}
async function eliminarProducto(req, res) {
    const [resultado] = await db.query('DELETE FROM productos WHERE id = ?', [res.locals.idValidado]);
    if (!resultado.affectedRows) return noEncontrado(res);
    return res.status(200).json({ message: 'Producto eliminado correctamente' });
}
module.exports = { obtenerProductos, obtenerProductoPorId, crearProducto, actualizarProducto, eliminarProducto };
