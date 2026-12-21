const { autenticar, autorizarRoles } = require('../middlewares/autenticacion.middleware');
const { validarId, validarDatosProducto } = require("../middlewares/validacion.middleware");
const express = require("express");

const router = express.Router();

const { obtenerProductos, obtenerProductoPorId, crearProducto, actualizarProducto, eliminarProducto} = require("../controllers/productos.controller");


router.get("/:id", validarId, obtenerProductoPorId);

router.get("/", obtenerProductos);

router.delete("/:id", autenticar, autorizarRoles('admin'), validarId, eliminarProducto);

router.put("/:id", autenticar, autorizarRoles('admin'), validarId, validarDatosProducto, actualizarProducto);

router.post("/", autenticar, autorizarRoles('admin'), validarDatosProducto, crearProducto);

module.exports = router;
