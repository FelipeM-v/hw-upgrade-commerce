const bcrypt = require('bcrypt');
const db = require('../db/connection');
const entorno = require('../config/entorno');
const { emitirToken } = require('../utils/tokens');

const BCRYPT_COSTO = 12;
// Hash bcrypt de una cadena aleatoria descartada. No corresponde a ninguna cuenta.
// Ejecutar compare incluso si no existe el usuario reduce diferencias obvias de tiempo.
const HASH_FICTICIO = '$2b$12$qbQgHANajoD55dnhHDHLhuzN4YkFq.7vzLMMSGt97eHLq4HD5NQra';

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

async function iniciarSesion({ email, password }) {
    const [filas] = await db.execute(
        'SELECT id, nombre, email, password_hash, rol, activo FROM usuarios WHERE email = ? LIMIT 1',
        [email]
    );
    const usuario = filas[0];
    const hash = usuario ? usuario.password_hash : HASH_FICTICIO;
    const coincide = await bcrypt.compare(password, hash);
    if (!usuario || !coincide || usuario.activo !== 1 ||
        !['cliente', 'admin'].includes(usuario.rol)) return null;

    const config = entorno.cargarEntorno().jwt;
    const token = emitirToken(usuario.id, config);
    return {
        usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol },
        token,
        tipoToken: 'Bearer',
        expiraEn: config.duracion
    };
}

module.exports = { registrarUsuario, iniciarSesion, BCRYPT_COSTO };
