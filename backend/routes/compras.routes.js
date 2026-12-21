const { autenticar, autorizarRoles } = require('../middlewares/autenticacion.middleware');
const { validarDatosCompra } = require("../middlewares/validacion.middleware");
const express = require("express");

const router = express.Router();

const { procesarCompra } = require("../controllers/compras.controller");

router.post("/", autenticar, autorizarRoles('cliente'), validarDatosCompra, procesarCompra);

module.exports = router;
