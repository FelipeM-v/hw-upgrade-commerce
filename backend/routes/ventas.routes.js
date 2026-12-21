const { autenticar, autorizarRoles } = require('../middlewares/autenticacion.middleware');
const { validarId } = require("../middlewares/validacion.middleware");
const express = require("express");
const router = express.Router();

const {
    obtenerVentas,
    obtenerVentaPorId
} = require("../controllers/ventas.controller");

router.get("/", autenticar, autorizarRoles('admin', 'cliente'), obtenerVentas);
router.get("/:id", autenticar, autorizarRoles('admin', 'cliente'), validarId, obtenerVentaPorId);

module.exports = router;
