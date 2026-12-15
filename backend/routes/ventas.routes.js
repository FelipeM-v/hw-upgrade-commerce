const { validarId } = require("../middlewares/validacion.middleware");
const express = require("express");
const router = express.Router();

const {
    obtenerVentas,
    obtenerVentaPorId
} = require("../controllers/ventas.controller");

router.get("/", obtenerVentas);
router.get("/:id", validarId, obtenerVentaPorId);

module.exports = router;