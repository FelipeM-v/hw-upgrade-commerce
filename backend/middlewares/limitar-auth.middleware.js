const { performance } = require('node:perf_hooks');
const { responderError } = require('../utils/respuestas');

function demasiadas(res, segundos) {
    res.set('Retry-After', String(Math.max(1, Math.ceil(segundos))));
    res.set('Cache-Control', 'no-store');
    return responderError(res, 429, 'DEMASIADAS_SOLICITUDES', 'Demasiadas solicitudes de autenticación. Espera antes de volver a intentar.');
}

// Ventana fija por dirección de socket (no confiar en X-Forwarded-For).
// El mapa está acotado y la ventana se mide con reloj monotónico.
function crearLimitador({ maximo, ventanaMs, capacidad = 128, ahora = () => performance.now() }) {
    if (![maximo, ventanaMs, capacidad].every(n => Number.isSafeInteger(n) && n > 0)) throw Error('Límite inválido');
    const entradas = new Map();
    return function limitar(req, res, next) {
        const clave = req.socket.remoteAddress;
        if (!clave) return demasiadas(res, ventanaMs / 1000);
        const tiempo = ahora();
        let entrada = entradas.get(clave);
        if (!entrada || entrada.fin <= tiempo) {
            if (entradas.size >= capacidad) {
                for (const [k, v] of entradas) if (v.fin <= tiempo) entradas.delete(k);
                if (entradas.size >= capacidad) return demasiadas(res, ventanaMs / 1000);
            }
            entrada = { intentos: 0, fin: tiempo + ventanaMs };
            entradas.set(clave, entrada);
        }
        if (entrada.intentos >= maximo) return demasiadas(res, (entrada.fin - tiempo) / 1000);
        entrada.intentos++;
        return next();
    };
}

// Mantener el cupo durante toda la operación async, incluso si el cliente desconecta.
function crearCupoAuth(maximo = 4) {
    if (!Number.isSafeInteger(maximo) || maximo < 1) throw Error('Cupo inválido');
    let activos = 0;
    return controlador => async function conCupo(req, res, next) {
        if (activos >= maximo) return demasiadas(res, 2);
        activos++;
        try { return await controlador(req, res, next); }
        finally { activos--; }
    };
}

// Localhost comparte IP: límites deliberadamente moderados, no son protección para despliegue público.
const limitarLogin = crearLimitador({ maximo: 30, ventanaMs: 5 * 60 * 1000 });
const limitarRegistro = crearLimitador({ maximo: 40, ventanaMs: 15 * 60 * 1000 });
const conCupoAuth = crearCupoAuth();
module.exports = { crearLimitador, crearCupoAuth, limitarLogin, limitarRegistro, conCupoAuth };
