const express = require('express');
const { validarDatosRegistro, validarDatosLogin } = require('../middlewares/validacion.middleware');
const { autenticar } = require('../middlewares/autenticacion.middleware');
const { limitarLogin, limitarRegistro, conCupoAuth } = require('../middlewares/limitar-auth.middleware');
const { exigirOrigenLocal } = require('../middlewares/sesion-web.middleware');
const { registro, login, perfil, abrirSesionWeb, cerrarSesionWeb } = require('../controllers/auth.controller');

const router = express.Router();
router.post('/registro', limitarRegistro, validarDatosRegistro, conCupoAuth(registro));
router.post('/login', limitarLogin, validarDatosLogin, conCupoAuth(login));
router.post('/sesion', exigirOrigenLocal, limitarLogin, validarDatosLogin, conCupoAuth(abrirSesionWeb));
router.post('/sesion/cerrar', exigirOrigenLocal, cerrarSesionWeb);
router.get('/me', autenticar, perfil);

module.exports = router;
