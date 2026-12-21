const { responderError } = require('../utils/respuestas');

const COOKIE_SESION = 'hwuc_session';
const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

// La interfaz y la API se sirven desde el mismo origen local de Express.
// No aceptar Origin ausente, null, otro puerto, ni hosts de terceros.
function exigirOrigenLocal(req, res, next) {
    const host = req.get('host');
    const origen = req.get('origin');
    if (typeof host === 'string' && /^(localhost|127\.0\.0\.1)(?::[0-9]{1,5})?$/.test(host) &&
        origen === `${req.protocol}://${host}`) return next();
    return responderError(res, 403, 'ORIGEN_NO_PERMITIDO', 'La solicitud debe provenir de la aplicación local.');
}

function leerCookieSesion(req) {
    const cookies = req.get('cookie');
    if (typeof cookies !== 'string') return null;
    const valores = cookies.split(';').map(c => c.trim()).filter(c => c.startsWith(`${COOKIE_SESION}=`));
    // No elegir una credencial arbitraria entre cookies duplicadas.
    return valores.length === 1 ? valores[0].slice(COOKIE_SESION.length + 1) : null;
}

function opcionesCookie(modo) {
    return { httpOnly: true, sameSite: 'strict', secure: modo === 'production', path: '/api' };
}

module.exports = { COOKIE_SESION, METODOS_SEGUROS, exigirOrigenLocal, leerCookieSesion, opcionesCookie };
