const mysql = require('mysql2/promise');
const { cargarEntorno } = require('../config/entorno');
module.exports = mysql.createPool(cargarEntorno().db);
