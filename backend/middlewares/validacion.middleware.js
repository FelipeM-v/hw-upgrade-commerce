const { validarIdParametro } = require('../validators/id.validator');
const { validarProducto } = require('../validators/productos.validator');
const { validarRegistro, validarLogin } = require('../validators/auth.validator');
const { validarCompra } = require('../validators/compras.validator');
const { responderError } = require('../utils/respuestas');

function validarId(req, res, next) {
    const id = validarIdParametro(req.params.id);
    if (id === null) {
        return responderError(res, 400, 'ID_INVALIDO', 'El identificador debe ser un entero positivo en formato canónico y dentro del rango permitido.');
    }
    res.locals.idValidado = id;
    return next();
}

function crearMiddlewareValidacion(validador) {
    return function (req, res, next) {
        const resultado = validador(req.body);
        if (!resultado.valido) {
            const { codigo, mensaje } = resultado.error;
            return responderError(res, 400, codigo, mensaje);
        }
        res.locals.datosValidados = resultado.datos;
        return next();
    };
}

const validarDatosProducto = crearMiddlewareValidacion(validarProducto);
const validarDatosCompra = crearMiddlewareValidacion(validarCompra);

const validarDatosRegistro = crearMiddlewareValidacion(validarRegistro);

const validarDatosLogin = crearMiddlewareValidacion(validarLogin);

module.exports = { validarId, validarDatosProducto, validarDatosCompra, validarDatosRegistro, validarDatosLogin };
