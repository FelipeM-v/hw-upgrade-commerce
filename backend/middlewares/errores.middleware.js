const { responderError } = require('../utils/respuestas');

function rutaNoEncontrada(req, res) {
    return responderError(res, 404, 'RUTA_NO_ENCONTRADA', 'La ruta solicitada no existe.');
}

function gestionarErrores(err, req, res, next) {
    if (res.headersSent) return next(err);

    if (err.type === 'entity.parse.failed' && err.status === 400) {
        return responderError(res, 400, 'JSON_INVALIDO', 'El cuerpo de la solicitud contiene JSON inválido.');
    }
    if (err.type === 'entity.too.large' && err.status === 413) {
        return responderError(res, 413, 'CUERPO_DEMASIADO_GRANDE', 'El cuerpo de la solicitud supera el tamaño permitido.');
    }
    if (err instanceof URIError && err.status === 400) {
        return responderError(res, 400, 'ID_INVALIDO', 'El parámetro de la URL no es válido.');
    }
    if (err.status === 415 && ['encoding.unsupported', 'charset.unsupported'].includes(err.type)) {
        return responderError(res, 415, 'FORMATO_NO_COMPATIBLE', 'La codificación de la solicitud no es compatible.');
    }
    // No registrar el cuerpo de la solicitud ni exponer detalles internos.
    console.error('Error inesperado en HwUpgradeCommerce:', err.name);
    return responderError(res, 500, 'ERROR_INTERNO', 'Ocurrió un error interno en el servidor.');
}

module.exports = { rutaNoEncontrada, gestionarErrores };
