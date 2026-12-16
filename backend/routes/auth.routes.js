const express = require('express');
const { validarDatosRegistro, validarDatosLogin } = require('../middlewares/validacion.middleware');
const { registro, login } = require('../controllers/auth.controller');

const router = express.Router();
router.post('/registro', validarDatosRegistro, registro);
router.post('/login', validarDatosLogin, login);

module.exports = router;
