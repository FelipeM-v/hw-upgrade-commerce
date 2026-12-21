const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const entorno = require('../config/entorno');

let puerto = 0;
entorno.cargarEntorno = () => ({ modo: 'development', port: puerto, db: {} });
// El arranque en desarrollo no necesita conectarse a MySQL para abrir el socket.
// No utilizar las credenciales reales ni modificar ninguna base.
const dbPath = require.resolve('../db/connection');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: {} };
const { iniciar } = require('../server');

function cerrar(servidor) {
    return new Promise((resolve, reject) => servidor.close(error => error ? reject(error) : resolve()));
}

test('ARR-001 iniciar espera a que el servidor escuche en un puerto local', async () => {
    puerto = 0;
    const servidor = await iniciar();
    try {
        assert.equal(servidor.listening, true);
        assert.equal(servidor.address().address, '127.0.0.1');
        assert.ok(servidor.address().port > 0);
        const respuesta = await fetch('http://127.0.0.1:' + servidor.address().port + '/', {
            signal: AbortSignal.timeout(5000)
        });
        assert.equal(respuesta.status, 200);
        await respuesta.text();
    } finally {
        await cerrar(servidor);
    }
});

test('ARR-002 iniciar conserva EADDRINUSE cuando otro servidor ocupa el puerto', async () => {
    const ocupado = http.createServer();
    ocupado.listen(0, '127.0.0.1');
    await once(ocupado, 'listening');
    try {
        puerto = ocupado.address().port;
        await assert.rejects(iniciar(), { code: 'EADDRINUSE' });
        assert.equal(ocupado.listening, true);
    } finally {
        await cerrar(ocupado);
    }
});
