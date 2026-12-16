const { rutaNoEncontrada, gestionarErrores } = require("./middlewares/errores.middleware");
const express = require("express");
const cors = require("cors");
const productosRoutes = require("./routes/productos.routes");
const comprasRoutes = require("./routes/compras.routes");
const ventasRoutes = require("./routes/ventas.routes");
const authRoutes = require("./routes/auth.routes");

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/productos", productosRoutes);
app.use("/api/compras", comprasRoutes);
app.use("/api/ventas", ventasRoutes);
app.use("/api/auth", authRoutes);



app.use(rutaNoEncontrada);
app.use(gestionarErrores);

async function iniciar() {
    const { cargarEntorno, verificarConexionPruebas } = require('./config/entorno');
    const config = cargarEntorno();
    const db = require('./db/connection');
    if (config.modo === 'test') await verificarConexionPruebas(db, config);
    const servidor = app.listen(config.port, '127.0.0.1', () => {
        console.log('HwUpgradeCommerce iniciado en puerto ' + servidor.address().port);
    });
    return servidor;
}
if (require.main === module) {
    iniciar().catch(async error => {
        console.error('No se pudo iniciar HwUpgradeCommerce:', error.code || error.message);
        try { await require('./db/connection').end(); } catch {}
        process.exitCode = 1;
    });
}
module.exports = { app, iniciar };
