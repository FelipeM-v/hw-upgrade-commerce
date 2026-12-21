const { registrarUsuario, iniciarSesion } = require('../services/auth.service');
const { responderError } = require('../utils/respuestas');

async function registro(req, res) {
    try {
        const usuario = await registrarUsuario(res.locals.datosValidados);
        return res.status(201).json(usuario);
    } catch (error) {
        // La restricción UNIQUE de MySQL es la autoridad, incluso con solicitudes concurrentes.
        if (error.code === 'ER_DUP_ENTRY') {
            return responderError(res, 409, 'EMAIL_DUPLICADO', 'No se pudo registrar el correo electrónico.');
        }
        throw error; // Express 5 delega rechazos async al middleware central.
    }
}

async function login(req, res) {
    res.set('Cache-Control', 'no-store');
    res.set('Pragma', 'no-cache');
    const resultado = await iniciarSesion(res.locals.datosValidados);
    if (!resultado) {
        return responderError(res, 401, 'CREDENCIALES_INVALIDAS', 'Correo electrónico o contraseña incorrectos.');
    }
    return res.status(200).json(resultado);
}

function perfil(req, res) {
    return res.status(200).json(res.locals.usuario);
}

module.exports = { registro, login, perfil };
