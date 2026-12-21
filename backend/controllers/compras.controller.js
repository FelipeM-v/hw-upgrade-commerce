const db = require('../db/connection');
const L = require('../config/limites');
const { normalizarImporte, esImporteValido } = require('../utils/moneda');
const { responderError } = require('../utils/respuestas');
const fallo = (status, codigo, message) => Object.assign(new Error(message), { status, codigo });
const procesarCompra = async (req, res, next) => {
    const { items } = res.locals.datosValidados;
    // La identidad proviene exclusivamente del middleware, nunca del body.
    const usuarioId = res.locals.usuario.id;
    let conexion;
    let transaccionActiva = false;

    try {
        conexion = await db.getConnection();

        // 3. Iniciar una transacción.
        await conexion.beginTransaction();
        transaccionActiva = true;

        const ventaItems = [];
        let total = 0;

        // 4. Consultar y bloquear los productos.
        for (const item of items) {
            const [productos] = await conexion.execute(
                `SELECT id, nombre, precio, stock
                 FROM productos
                 WHERE id = ?
                 FOR UPDATE`,
                [item.id]
            );

            if (productos.length === 0) {
                throw fallo(404, 'PRODUCTO_NO_ENCONTRADO', `No existe el producto con ID ${item.id}.`);
            }

            const producto = productos[0];

            if (producto.stock < item.cantidad) {
                throw fallo(409, 'STOCK_INSUFICIENTE', `Stock insuficiente para ${producto.nombre}. Stock disponible: ${producto.stock}.`);
            }

            const precio = normalizarImporte(producto.precio, L.PRECIO_MAXIMO);
            const subtotal = precio * item.cantidad;
            if (!esImporteValido(subtotal, L.SUBTOTAL_MAXIMO) ||
                !esImporteValido(total + subtotal, L.TOTAL_MAXIMO)) {
                throw fallo(400, 'LIMITE_MONETARIO_EXCEDIDO', 'La compra supera el límite monetario permitido.');
            }

            total += subtotal;

            ventaItems.push({
                ...producto,
                precio,
                cantidad: item.cantidad,
                subtotal
            });
        }

        // 5. Registrar la venta.
        const [resultadoVenta] = await conexion.execute(
            "INSERT INTO ventas (total, usuario_id) VALUES (?, ?)",
            [total, usuarioId]
        );

        const ventaId = resultadoVenta.insertId;

        // 6. Registrar el detalle y descontar el inventario.
        for (const item of ventaItems) {
            const [actualizacion] = await conexion.execute(
                `UPDATE productos
                 SET stock = stock - ?
                 WHERE id = ? AND stock >= ?`,
                [item.cantidad, item.id, item.cantidad]
            );

            if (actualizacion.affectedRows !== 1) {
                throw fallo(409, 'STOCK_INSUFICIENTE', `No fue posible actualizar el stock de ${item.nombre}.`);
            }

            await conexion.execute(
                `INSERT INTO detalle_ventas
                 (venta_id, producto_id, nombre_producto,
                  precio_unitario, cantidad, subtotal)
                 VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    ventaId,
                    item.id,
                    item.nombre,
                    item.precio,
                    item.cantidad,
                    item.subtotal
                ]
            );
        }

        // 7. Confirmar todos los cambios.
        await conexion.commit();
        transaccionActiva = false;

        return res.status(201).json({
            mensaje: "Compra procesada correctamente.",
            venta: {
                id: ventaId,
                total: total,
                productos: ventaItems.map(item => ({
                    id: item.id,
                    nombre: item.nombre,
                    precio: item.precio,
                    cantidad: item.cantidad,
                    subtotal: item.subtotal
                }))
            }
        });

    } catch (error) {
        if (transaccionActiva) {
            try {
                await conexion.rollback();
            } catch (errorRollback) {
                // No devolver al pool una conexión cuyo estado es incierto.
                conexion.destroy();
                conexion = null;
                return next(errorRollback);
            }
        }
        if (['PRODUCTO_NO_ENCONTRADO', 'STOCK_INSUFICIENTE', 'LIMITE_MONETARIO_EXCEDIDO'].includes(error.codigo)) {
            return responderError(res, error.status, error.codigo, error.message);
        }
        return next(error);

    } finally {
        if (conexion) {
            conexion.release();
        }
    }
};

module.exports = {
    procesarCompra
};
