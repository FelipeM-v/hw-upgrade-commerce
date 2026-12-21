const { responderError } = require('../utils/respuestas');

const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "img-src 'self' data:", "font-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'"].join('; ');
function cabecerasSeguridad(req, res, next) {
    res.set({
        'Content-Security-Policy': CSP,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
        'Cross-Origin-Resource-Policy': 'same-origin'
    });
    // Evitar cachear errores, credenciales, documentos HTML y resultados API en la demo local.
    res.set('Cache-Control', 'no-store');
    return next();
}
function exigirHostLocal(req, res, next) {
    const host = req.get('host');
    const puerto = req.socket.localPort;
    const originales = req.headersDistinct?.host;
    if (typeof host === 'string' && (!originales || originales.length === 1)) {
        const m = /^(localhost|127\.0\.0\.1)(?::([0-9]{1,5}))?$/.exec(host);
        if (m && Number(m[2] ?? (req.secure ? '443' : '80')) === puerto) return next();
    }
    return responderError(res, 403, 'HOST_NO_PERMITIDO', 'Usa el host y puerto locales de la aplicación.');
}
module.exports = { cabecerasSeguridad, exigirHostLocal };
