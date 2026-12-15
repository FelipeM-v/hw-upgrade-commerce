const db = require('../db/connection');
const { normalizarImporte } = require('../utils/moneda');
const { responderError } = require('../utils/respuestas');
// El historial conserva sus valores originales; no se aplica el nuevo máximo de catálogo al precio histórico.
const normalizarVenta = v => ({ ...v, total: normalizarImporte(v.total) });
async function obtenerVentas(req, res) {
    const [ventas] = await db.query('SELECT id, fecha, total FROM ventas ORDER BY fecha DESC, id DESC');
    return res.status(200).json(ventas.map(normalizarVenta));
}
async function obtenerVentaPorId(req, res) {
    const id = res.locals.idValidado;
    const [ventas] = await db.query('SELECT id, fecha, total FROM ventas WHERE id = ?', [id]);
    if (!ventas.length) return responderError(res, 404, 'VENTA_NO_ENCONTRADA', 'La venta solicitada no existe.');
    const [productos] = await db.query(`SELECT producto_id, nombre_producto, precio_unitario, cantidad, subtotal
        FROM detalle_ventas WHERE venta_id = ? ORDER BY id ASC`, [id]);
    return res.status(200).json({ ...normalizarVenta(ventas[0]), productos: productos.map(p => ({
        ...p, precio_unitario: normalizarImporte(p.precio_unitario), subtotal: normalizarImporte(p.subtotal)
    })) });
}
module.exports = { obtenerVentas, obtenerVentaPorId };
