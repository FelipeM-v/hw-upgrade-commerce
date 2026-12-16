const { registrarUsuario } = require('../services/auth.service');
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

module.exports = { registro };
