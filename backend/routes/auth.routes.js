const express = require('express');
const { validarDatosRegistro } = require('../middlewares/validacion.middleware');
const { registro } = require('../controllers/auth.controller');

const router = express.Router();
router.post('/registro', validarDatosRegistro, registro);

module.exports = router;
