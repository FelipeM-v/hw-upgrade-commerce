const jwt = require('jsonwebtoken');
const entorno = require('../config/entorno');
const db = require('../db/connection');
const { verificarToken } = require('../utils/tokens');
const { responderError } = require('../utils/respuestas');

const { METODOS_SEGUROS, exigirOrigenLocal, leerCookieSesion } = require('./sesion-web.middleware');

const ROLES = new Set(['cliente', 'admin']);

function noAutenticado(res) {
    res.set('WWW-Authenticate', 'Bearer');
    return responderError(res, 401, 'AUTENTICACION_REQUERIDA', 'Inicia sesión con una credencial válida.');
}

async function autenticar(req, res, next) {
    res.set('Cache-Control', 'no-store');
    // Bearer explícita o cookie web: nunca aceptar credenciales del body, query string o un rol del cliente.
    const header = req.get('Authorization');
    const originales = req.headersDistinct?.authorization;
    let token;
    if (header !== undefined) {
        if (typeof header !== 'string' || header.length > 4096 || (originales && originales.length !== 1)) return noAutenticado(res);
        const coincidencia = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
        if (!coincidencia || /[\r\n]/.test(header)) return noAutenticado(res);
        token = coincidencia[1];
    } else {
        token = leerCookieSesion(req);
        if (typeof token !== 'string' || token.length > 4096 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return noAutenticado(res);
        if (!METODOS_SEGUROS.has(req.method)) {
            let permitido = false;
            exigirOrigenLocal(req, res, () => { permitido = true; });
            if (!permitido) return;
        }
    }

    // Fallos de configuración o DB no son errores de credenciales: van al middleware 500.
    const config = entorno.cargarEntorno().jwt;
    let identidad;
    try {
        identidad = verificarToken(token, config);
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) return noAutenticado(res);
        throw error;
    }

    // No confiar en un rol antiguo: obtener estado y rol actuales en cada petición.
    const [filas] = await db.execute(
        'SELECT id, nombre, email, rol, activo FROM usuarios WHERE id = ? LIMIT 1',
        [identidad.id]
    );
    const usuario = filas[0];
    if (!usuario || usuario.id !== identidad.id || usuario.activo !== 1 || !ROLES.has(usuario.rol)) {
        return noAutenticado(res);
    }
    res.locals.usuario = { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol };
    return next();
}

function autorizarRoles(...roles) {
    if (!roles.length || roles.some(rol => !ROLES.has(rol))) throw Error('Configuración de autorización inválida');
    return function (req, res, next) {
        const usuario = res.locals.usuario;
        if (!usuario) return noAutenticado(res);
        if (!roles.includes(usuario.rol)) {
            return responderError(res, 403, 'ACCESO_DENEGADO', 'No tienes permiso para realizar esta operación.');
        }
        return next();
    };
}

module.exports = { autenticar, autorizarRoles };
