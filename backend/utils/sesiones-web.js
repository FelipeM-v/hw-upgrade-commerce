const { randomBytes, createHash } = require('node:crypto');
const { performance } = require('node:perf_hooks');

// Almacén deliberadamente local: un proceso, memoria acotada, sin guardar tokens en texto claro.
function crearAlmacenSesiones({ maximo = 1024, ahora = () => performance.now(), generar = () => randomBytes(32).toString('hex') } = {}) {
    if (!Number.isSafeInteger(maximo) || maximo < 1) throw Error('Capacidad de sesiones inválida');
    const sesiones = new Map();
    const valido = token => typeof token === 'string' && /^[0-9a-f]{64}$/.test(token);
    const huella = token => createHash('sha256').update(token).digest('hex');
    function crear(id, segundos) {
        if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(segundos) || segundos < 1) throw Error('Sesión inválida');
        const tiempo = ahora();
        for (const [clave, sesion] of sesiones) if (sesion.expira <= tiempo) sesiones.delete(clave);
        if (sesiones.size >= maximo) return null; // no expulsar sesiones activas arbitrariamente
        const token = generar();
        if (!valido(token)) throw Error('Identificador de sesión inválido');
        const clave = huella(token);
        if (sesiones.has(clave)) throw Error('Colisión de identificador de sesión');
        sesiones.set(clave, { id, expira: tiempo + segundos * 1000 });
        return token;
    }
    function consultar(token) {
        if (!valido(token)) return null;
        const clave = huella(token);
        const sesion = sesiones.get(clave);
        if (!sesion) return null;
        if (sesion.expira <= ahora()) { sesiones.delete(clave); return null; }
        return { id: sesion.id };
    }
    function revocar(token) { return valido(token) && sesiones.delete(huella(token)); }
    return { crear, consultar, revocar };
}

const sesionesWeb = crearAlmacenSesiones();
module.exports = { crearAlmacenSesiones, sesionesWeb };
