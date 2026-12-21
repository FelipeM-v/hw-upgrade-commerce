const jwt = require('jsonwebtoken');
const { ALGORITMO_TOKEN, TIPO_TOKEN } = require('../config/jwt');
const { validarIdParametro } = require('../validators/id.validator');

function emitirToken(id, config) {
    if (typeof id !== 'number' || validarIdParametro(String(id)) !== id) {
        throw Error('Identificador de usuario inválido');
    }
    // No incluir email, contraseña, hash ni rol: el rol se obtendrá de MySQL al autorizar.
    return jwt.sign({}, config.clave, {
        algorithm: ALGORITMO_TOKEN,
        header: { typ: TIPO_TOKEN },
        subject: String(id),
        issuer: config.emisor,
        audience: config.audiencia,
        expiresIn: config.duracion
    });
}

function verificarToken(token, config) {
    // Preparación para IMP-008.4. Nunca usar decode como comprobación de identidad.
    const { header, payload } = jwt.verify(token, config.clave, {
        algorithms: [ALGORITMO_TOKEN],
        issuer: config.emisor,
        audience: config.audiencia,
        maxAge: config.duracion,
        complete: true
    });
    const id = validarIdParametro(payload?.sub);
    const ahora = Math.floor(Date.now() / 1000);
    if (header.typ !== TIPO_TOKEN || id === null ||
        !Number.isSafeInteger(payload.iat) || !Number.isSafeInteger(payload.exp) ||
        payload.iat > ahora || payload.exp <= payload.iat ||
        payload.exp - payload.iat !== config.duracion) {
        throw new jwt.JsonWebTokenError('Claims de token inválidos');
    }
    return { id };
}

module.exports = { emitirToken, verificarToken };
