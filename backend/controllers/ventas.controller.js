const db = require('../db/connection');
const { normalizarImporte } = require('../utils/moneda');
const { responderError } = require('../utils/respuestas');
// El historial conserva sus valores originales; no se aplica el nuevo máximo de catálogo al precio histórico.
const normalizarVenta = v => ({ ...v, total: normalizarImporte(v.total) });
const noEncontrada = res => responderError(res, 404, 'VENTA_NO_ENCONTRADA', 'La venta solicitada no existe.');

async function obtenerVentas(req, res) {
    const usuario = res.locals.usuario;
    // Las ventas antiguas con usuario_id NULL solo aparecen al administrador.
    const [ventas] = usuario.rol === 'admin'
        ? await db.query('SELECT id, fecha, total, usuario_id FROM ventas ORDER BY fecha DESC, id DESC')
        : await db.query('SELECT id, fecha, total, usuario_id FROM ventas WHERE usuario_id = ? ORDER BY fecha DESC, id DESC', [usuario.id]);
    return res.status(200).json(ventas.map(normalizarVenta));
}

async function obtenerVentaPorId(req, res) {
    const id = res.locals.idValidado;
    const usuario = res.locals.usuario;
    // Autorización a nivel de objeto: filtrar la venta por propietario en SQL.
    // Una venta ajena y una inexistente reciben la misma respuesta 404.
    const [ventas] = usuario.rol === 'admin'
        ? await db.query('SELECT id, fecha, total, usuario_id FROM ventas WHERE id = ?', [id])
        : await db.query('SELECT id, fecha, total, usuario_id FROM ventas WHERE id = ? AND usuario_id = ?', [id, usuario.id]);
    if (!ventas.length) return noEncontrada(res);

    const columnas = 'd.producto_id, d.nombre_producto, d.precio_unitario, d.cantidad, d.subtotal';
    const [productos] = usuario.rol === 'admin'
        ? await db.query(`SELECT ${columnas} FROM detalle_ventas d WHERE d.venta_id = ? ORDER BY d.id ASC`, [id])
        : await db.query(`SELECT ${columnas} FROM detalle_ventas d
            INNER JOIN ventas v ON v.id = d.venta_id
            WHERE d.venta_id = ? AND v.usuario_id = ? ORDER BY d.id ASC`, [id, usuario.id]);
    return res.status(200).json({ ...normalizarVenta(ventas[0]), productos: productos.map(p => ({
        ...p, precio_unitario: normalizarImporte(p.precio_unitario), subtotal: normalizarImporte(p.subtotal)
    })) });
}

module.exports = { obtenerVentas, obtenerVentaPorId };
