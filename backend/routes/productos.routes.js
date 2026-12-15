const { validarId, validarDatosProducto } = require("../middlewares/validacion.middleware");
const express = require("express");

const router = express.Router();

const { obtenerProductos, obtenerProductoPorId, crearProducto, actualizarProducto, eliminarProducto} = require("../controllers/productos.controller");


router.get("/:id", validarId, obtenerProductoPorId);

router.get("/", obtenerProductos);

router.delete("/:id", validarId, eliminarProducto);

router.put("/:id", validarId, validarDatosProducto, actualizarProducto);

router.post("/", validarDatosProducto, crearProducto);

module.exports = router;