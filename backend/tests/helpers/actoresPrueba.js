// Solo para suites de integración; jamás se registra un administrador desde una ruta pública.
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const entorno = require('../../config/entorno');
const { emitirToken } = require('../../utils/tokens');

let hash;
async function crearActoresPrueba(pool, incluirOtro = false) {
    if (process.env.NODE_ENV !== 'test') throw Error('Se requiere NODE_ENV=test');
    const config = entorno.cargarEntorno();
    const conexion = await pool.getConnection();
    try {
        await entorno.verificarConexionPruebas(conexion, config);
        hash ??= await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
        const actores = {};
        const datos = [['admin','admin'], ['cliente','cliente']];
        if (incluirOtro) datos.push(['otro','cliente']);
        for (const [nombre, rol] of datos) {
            const email = nombre+'-fixture@example.invalid';
            const [r] = await conexion.execute(
                'INSERT INTO tienda_test.usuarios (nombre, email, password_hash, rol, activo) VALUES (?, ?, ?, ?, TRUE)',
                [nombre, email, hash, rol]
            );
            actores[nombre] = { id: r.insertId, nombre, email, rol, token: emitirToken(r.insertId, config.jwt) };
        }
        return actores;
    } finally {
        conexion.release();
    }
}
module.exports = { crearActoresPrueba };
