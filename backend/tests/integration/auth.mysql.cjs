const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const bcrypt = require('bcrypt');
const { cargarEntorno, verificarConexionPruebas } = require('../../config/entorno');
const { restablecerBasePruebas } = require('../helpers/testDatabase');

let db, server, url;
const registro = Object.freeze({
    nombre: 'Cliente de prueba',
    email: 'cliente@example.invalid',
    password: 'Contraseña ficticia de prueba 42!'
});

before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    const config = cargarEntorno();
    db = require('../../db/connection');
    await verificarConexionPruebas(db, config);
    const { app } = require('../../server');
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = 'http://127.0.0.1:'+server.address().port+'/api/auth/registro';
});
after(async () => {
    try {
        if (server?.listening) await new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    } finally {
        if (db) await db.end();
    }
});
beforeEach(async () => { await restablecerBasePruebas(db); });

async function post(body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    return { status: r.status, data: await r.json() };
}
async function usuarios() {
    const [filas] = await db.execute(
        'SELECT id, nombre, email, password_hash, rol, activo FROM tienda_test.usuarios ORDER BY id'
    );
    return filas;
}
function comprobarRespuesta(r, estado, codigo) {
    assert.equal(r.status, estado);
    if (codigo) assert.equal(r.data.error.codigo, codigo);
}

test('AUTH-REAL-001 registro persiste usuario y hash verificable sin exponerlo', async () => {
    const r = await post(registro);
    comprobarRespuesta(r, 201);
    const filas = await usuarios();
    assert.equal(filas.length, 1);
    const u = filas[0];
    assert.ok(u.id > 0);
    assert.deepEqual(r.data, { id: u.id, nombre: registro.nombre, email: registro.email, rol: 'cliente' });
    assert.equal(u.rol, 'cliente');
    assert.equal(u.activo, 1);
    assert.notEqual(u.password_hash, registro.password);
    assert.equal(bcrypt.getRounds(u.password_hash), 12);
    assert.equal(await bcrypt.compare(registro.password, u.password_hash), true);
});

test('AUTH-REAL-002 normalización y nombre con apóstrofo', async () => {
    const r = await post({ ...registro, nombre: "  O'Connor  ", email: ' CLIENTE@EXAMPLE.INVALID ' });
    comprobarRespuesta(r, 201);
    const [u] = await usuarios();
    assert.equal(u.nombre, "O'Connor");
    assert.equal(u.email, registro.email);
    assert.equal(r.data.nombre, u.nombre);
    assert.equal(r.data.email, u.email);
});

test('AUTH-REAL-003 rechaza duplicado normalizado y conserva usuario original', async () => {
    comprobarRespuesta(await post(registro), 201);
    const antes = await usuarios();
    const r = await post({ ...registro, nombre: 'Otro nombre', email: ' CLIENTE@EXAMPLE.INVALID ' });
    comprobarRespuesta(r, 409, 'EMAIL_DUPLICADO');
    assert.deepEqual(await usuarios(), antes);
});

test('AUTH-REAL-004 registro concurrente del mismo correo produce un solo usuario', async () => {
    const respuestas = await Promise.all([post(registro), post(registro)]);
    assert.deepEqual(respuestas.map(r => r.status).sort(), [201, 409]);
    assert.equal(respuestas.find(r => r.status === 409).data.error.codigo, 'EMAIL_DUPLICADO');
    assert.equal((await usuarios()).length, 1);
});

test('AUTH-REAL-005 campos de privilegios inyectados no cambian rol ni activo', async () => {
    const r = await post({ ...registro, rol: 'admin', activo: false, id: 999, password_hash: 'hash falso' });
    comprobarRespuesta(r, 201);
    const [u] = await usuarios();
    assert.equal(r.data.rol, 'cliente');
    assert.equal(u.rol, 'cliente');
    assert.equal(u.activo, 1);
    assert.equal(await bcrypt.compare(registro.password, u.password_hash), true);
    assert.deepEqual(Object.keys(r.data).sort(), ['email','id','nombre','rol']);
});

test('AUTH-REAL-006 entradas inválidas no crean usuarios', async () => {
    for (const [cambio, codigo] of [
        [{ nombre: '' }, 'NOMBRE_INVALIDO'],
        [{ email: 'invalido' }, 'EMAIL_INVALIDO'],
        [{ password: 'corta' }, 'PASSWORD_INVALIDA'],
        [{ password: '😀'.repeat(19) }, 'PASSWORD_INVALIDA']
    ]) {
        comprobarRespuesta(await post({ ...registro, ...cambio }), 400, codigo);
        assert.equal((await usuarios()).length, 0);
    }
});

test('AUTH-REAL-007 mismo password en dos cuentas usa salts distintos', async () => {
    comprobarRespuesta(await post(registro), 201);
    comprobarRespuesta(await post({ ...registro, email: 'segundo@example.invalid' }), 201);
    const [a, b] = await usuarios();
    assert.notEqual(a.password_hash, b.password_hash);
    assert.equal(await bcrypt.compare(registro.password, b.password_hash), true);
});

test('AUTH-REAL-008 reset elimina usuarios con ventas asociadas en orden seguro', async () => {
    const r = await post(registro);
    comprobarRespuesta(r, 201);
    const [venta] = await db.execute('INSERT INTO tienda_test.ventas (total, usuario_id) VALUES (?, ?)', [1, r.data.id]);
    await db.execute('INSERT INTO tienda_test.detalle_ventas (venta_id, producto_id, nombre_producto, precio_unitario, cantidad, subtotal) VALUES (?, ?, ?, ?, ?, ?)',
        [venta.insertId, 6, 'Producto precio mínimo', 1, 1, 1]);
    await restablecerBasePruebas(db);
    const [[cuentas]] = await db.query('SELECT (SELECT COUNT(*) FROM tienda_test.usuarios) AS usuarios, (SELECT COUNT(*) FROM tienda_test.ventas) AS ventas, (SELECT COUNT(*) FROM tienda_test.detalle_ventas) AS detalles, (SELECT COUNT(*) FROM tienda_test.productos) AS productos');
    assert.deepEqual(Object.values(cuentas).map(Number), [0, 0, 0, 6]);
});
