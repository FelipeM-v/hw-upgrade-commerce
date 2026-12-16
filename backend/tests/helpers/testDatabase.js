const fs = require('node:fs');
const path = require('node:path');
const entorno = require('../../config/entorno');
const { validarProducto } = require('../../validators/productos.validator');

// Parse only the restricted fixture format; never execute arbitrary SQL from disk.
function leerFixtures(sql) {
    const texto = sql.replace(/^--[^\r\n]*$/gm, '').trim();
    const prefix = 'INSERT INTO tienda_test.productos (id, nombre, precio, stock) VALUES';
    if (!texto.startsWith(prefix) || !texto.endsWith(';')) throw Error('Seed inválido');
    const ids = new Set();
    const filas = texto.slice(prefix.length, -1).trim().split(/,\s*\r?\n/).map(linea => {
        const m = /^\s*\((\d+), '([^'\r\n]+)', (\d+), (\d+)\)\s*$/.exec(linea);
        if (!m) throw Error('Fila seed inválida');
        const [id, nombre, precio, stock] = [Number(m[1]), m[2], Number(m[3]), Number(m[4])];
        if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647 || ids.has(id) || !validarProducto({nombre, precio, stock}).valido) throw Error('Datos seed inválidos');
        ids.add(id);
        return [id, nombre, precio, stock];
    });
    if (filas.length !== 6) throw Error('Se requieren seis fixtures');
    return filas;
}

// The injected pool is useful for isolated tests. Real callers use the default pool.
async function restablecerBasePruebas(pool) {
    if (process.env.NODE_ENV !== 'test') throw Error('Se requiere NODE_ENV=test');
    const config = entorno.cargarEntorno();
    const filas = leerFixtures(fs.readFileSync(path.join(__dirname, '../../database/seed.test.sql'), 'utf8'));
    const db = pool ?? require('../../db/connection');
    const conexion = await db.getConnection();
    let transaccion = false;
    let descartar = false;
    try {
        await entorno.verificarConexionPruebas(conexion, config);
        // If BEGIN or COMMIT fails, the transaction outcome may be uncertain.
        transaccion = true;
        await conexion.beginTransaction();
        for (const tabla of ['detalle_ventas', 'ventas', 'usuarios', 'productos']) {
            await conexion.query(`DELETE FROM tienda_test.${tabla}`);
        }
        for (const fila of filas) {
            await conexion.execute('INSERT INTO tienda_test.productos (id, nombre, precio, stock) VALUES (?, ?, ?, ?)', fila);
        }
        try { await conexion.commit(); } catch (error) { descartar = true; throw error; }
        transaccion = false;
        return { productos: filas.length };
    } catch (error) {
        if (transaccion) {
            try { await conexion.rollback(); }
            catch (rollbackError) {
                descartar = true;
                throw new AggregateError([error, rollbackError], 'Falló el reset y su rollback');
            }
        }
        throw error;
    } finally {
        if (descartar) conexion.destroy();
        else conexion.release();
    }
}
module.exports = { leerFixtures, restablecerBasePruebas };
