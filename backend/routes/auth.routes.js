const express = require('express');
const { validarDatosRegistro, validarDatosLogin } = require('../middlewares/validacion.middleware');
const { autenticar } = require('../middlewares/autenticacion.middleware');
const { exigirOrigenLocal } = require('../middlewares/sesion-web.middleware');
const { registro, login, perfil, abrirSesionWeb, cerrarSesionWeb } = require('../controllers/auth.controller');

const router = express.Router();
router.post('/registro', validarDatosRegistro, registro);
router.post('/login', validarDatosLogin, login);
router.post('/sesion', exigirOrigenLocal, validarDatosLogin, abrirSesionWeb);
router.post('/sesion/cerrar', exigirOrigenLocal, cerrarSesionWeb);
router.get('/me', autenticar, perfil);

module.exports = router;
