const bcrypt = require('bcrypt');
const db = require('../db/connection');

const BCRYPT_COSTO = 12;

async function registrarUsuario({ nombre, email, password }) {
    // bcrypt.hash genera un salt aleatorio automáticamente.
    const passwordHash = await bcrypt.hash(password, BCRYPT_COSTO);
    const [resultado] = await db.execute(
        "INSERT INTO usuarios (nombre, email, password_hash, rol, activo) VALUES (?, ?, ?, 'cliente', TRUE)",
        [nombre, email, passwordHash]
    );
    // Nunca devolver el hash ni la contraseña.
    return { id: resultado.insertId, nombre, email, rol: 'cliente' };
}

module.exports = { registrarUsuario, BCRYPT_COSTO };
