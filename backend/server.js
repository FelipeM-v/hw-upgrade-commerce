const { rutaNoEncontrada, gestionarErrores } = require("./middlewares/errores.middleware");
const express = require("express");
const { once } = require("node:events");
const path = require("node:path");
const { cabecerasSeguridad, exigirHostLocal } = require("./middlewares/seguridad.middleware");
const productosRoutes = require("./routes/productos.routes");
const comprasRoutes = require("./routes/compras.routes");
const ventasRoutes = require("./routes/ventas.routes");
const authRoutes = require("./routes/auth.routes");

const app = express();

// API e interfaz en el mismo origen: no habilitar CORS abierto.
app.disable("x-powered-by");
app.set("trust proxy", false);
app.use(cabecerasSeguridad);
app.use(exigirHostLocal);
app.use(express.json({ limit:"100kb", inflate:false }));

app.use("/api/productos", productosRoutes);
app.use("/api/compras", comprasRoutes);
app.use("/api/ventas", ventasRoutes);
app.use("/api/auth", authRoutes);

// Servir únicamente las páginas y recursos públicos; no exponer tests ni archivos de configuración.
const frontend = path.join(__dirname, '..', 'frontend');
for (const [ruta, archivo] of [['/', 'index.html'], ['/index.html', 'index.html'], ['/admin.html', 'admin.html'], ['/cuenta.html', 'cuenta.html']]) {
    app.get(ruta, (req, res) => res.sendFile(path.join(frontend, archivo)));
}
for (const recurso of ['css', 'js']) {
    app.use('/' + recurso, express.static(path.join(frontend, recurso), { index:false, dotfiles:'deny', cacheControl:false }));
}

app.use(rutaNoEncontrada);
app.use(gestionarErrores);

async function iniciar() {
    const { cargarEntorno, verificarConexionPruebas } = require('./config/entorno');
    const config = cargarEntorno();
    const db = require('./db/connection');
    if (config.modo === 'test') await verificarConexionPruebas(db, config);
    const servidor = app.listen(config.port, '127.0.0.1');
    // Esperar a que el socket esté escuchando; once rechaza si falla el bind.
    // En Express 5 un callback de listen también se ejecuta ante errores.
    await once(servidor, 'listening');
    console.log('HwUpgradeCommerce iniciado en puerto ' + servidor.address().port);
    return servidor;
}
if (require.main === module) {
    iniciar().catch(async error => {
        if (error.code === 'EADDRINUSE') {
            console.error('No se pudo iniciar HwUpgradeCommerce: EADDRINUSE. El puerto configurado está ocupado. Detén el servidor anterior si corresponde y reintenta.');
        } else {
            console.error('No se pudo iniciar HwUpgradeCommerce:', error.code || error.message);
        }
        try { await require('./db/connection').end(); } catch {}
        process.exitCode = 1;
    });
}
module.exports = { app, iniciar };
