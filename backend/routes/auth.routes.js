const express = require('express');
const { validarDatosRegistro, validarDatosLogin } = require('../middlewares/validacion.middleware');
const { autenticar } = require('../middlewares/autenticacion.middleware');
const { registro, login, perfil } = require('../controllers/auth.controller');

const router = express.Router();
router.post('/registro', validarDatosRegistro, registro);
router.post('/login', validarDatosLogin, login);
router.get('/me', autenticar, perfil);

module.exports = router;
