const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { verificarToken } = require('../../utils/tokens');
const { cargarEntorno, verificarConexionPruebas } = require('../../config/entorno');
const { restablecerBasePruebas } = require('../helpers/testDatabase');

let db, server, url, configJwt;
const registro = Object.freeze({
    nombre: 'Cliente de prueba',
    email: 'cliente@example.invalid',
    password: 'Contraseña ficticia de prueba 42!'
});

before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    const config = cargarEntorno();
    configJwt = config.jwt;
    db = require('../../db/connection');
    await verificarConexionPruebas(db, config);
    const { app } = require('../../server');
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = 'http://127.0.0.1:'+server.address().port+'/api/auth/';
});
after(async () => {
    try {
        if (server?.listening) await new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    } finally {
        if (db) await db.end();
    }
});
beforeEach(async () => { await restablecerBasePruebas(db); });

async function post(body, ruta = 'registro') {
    const r = await fetch(url+ruta, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    return { status: r.status, data: await r.json(), cache: r.headers.get('cache-control') };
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

// IMP-008.3: login real contra la misma base aislada, con JWT firmado por la clave test.
const login = (body = { email: registro.email, password: registro.password }) => post(body, 'login');

test('LOGIN-REAL-001 registro y login emiten token con identidad persistida', async () => {
    const creado = await post(registro);
    comprobarRespuesta(creado, 201);
    const r = await login();
    comprobarRespuesta(r, 200);
    assert.deepEqual(r.data.usuario, creado.data);
    assert.deepEqual(Object.keys(r.data).sort(), ['expiraEn','tipoToken','token','usuario']);
    assert.equal(r.cache, 'no-store');
    assert.equal(r.data.tipoToken, 'Bearer');
    assert.equal(r.data.expiraEn, 900);
    assert.deepEqual(verificarToken(r.data.token, configJwt), { id: creado.data.id });
    const claims = jwt.decode(r.data.token);
    assert.deepEqual(Object.keys(claims).sort(), ['aud','exp','iat','iss','sub']);
    assert.equal(claims.exp - claims.iat, 900);
});

test('LOGIN-REAL-002 normalización de email y respuesta sin modificar usuario', async () => {
    comprobarRespuesta(await post(registro), 201);
    const antes = await usuarios();
    const r = await login({ email:' CLIENTE@EXAMPLE.INVALID ', password:registro.password });
    comprobarRespuesta(r, 200);
    assert.equal(r.data.usuario.email, registro.email);
    assert.deepEqual(await usuarios(), antes);
});

test('LOGIN-REAL-003 cuenta inexistente y password incorrecto devuelven 401 idénticos', async () => {
    comprobarRespuesta(await post(registro), 201);
    const a = await login({ email:registro.email, password:'incorrecta' });
    const b = await login({ email:'inexistente@example.invalid', password:registro.password });
    comprobarRespuesta(a, 401, 'CREDENCIALES_INVALIDAS');
    assert.deepEqual(a,b);
});

test('LOGIN-REAL-004 cuenta desactivada no recibe token', async () => {
    const creado = await post(registro);
    comprobarRespuesta(creado,201);
    await db.execute('UPDATE tienda_test.usuarios SET activo=0 WHERE id=?',[creado.data.id]);
    const a = await login();
    const b = await login({ email:'inexistente@example.invalid', password:registro.password });
    comprobarRespuesta(a,401,'CREDENCIALES_INVALIDAS');
    assert.deepEqual(a,b);
});

test('LOGIN-REAL-005 rol se obtiene desde MySQL y no se incluye en JWT', async () => {
    const creado = await post(registro);
    comprobarRespuesta(creado, 201);
    const cliente = await login({ email:registro.email, password:registro.password, rol:'admin' });
    comprobarRespuesta(cliente,200);
    assert.equal(cliente.data.usuario.rol,'cliente');
    await db.execute("UPDATE tienda_test.usuarios SET rol='admin' WHERE id=?",[creado.data.id]);
    const admin = await login({ email:registro.email, password:registro.password, rol:'cliente' });
    comprobarRespuesta(admin,200);
    assert.equal(admin.data.usuario.rol,'admin');
    assert.equal(jwt.decode(admin.data.token).rol,undefined);
});

test('LOGIN-REAL-006 password no se recorta y se rechaza truncamiento bcrypt', async () => {
    const password = ' '+ 'x'.repeat(70) +' ';
    const creado = await post({ ...registro, password });
    comprobarRespuesta(creado,201);
    comprobarRespuesta(await login({ email:registro.email, password }),200);
    comprobarRespuesta(await login({ email:registro.email, password:password.trim() }),401,'CREDENCIALES_INVALIDAS');
    comprobarRespuesta(await login({ email:registro.email, password:password+'x' }),400,'PASSWORD_INVALIDA');
});

test('LOGIN-REAL-007 JWT test no se acepta con otro emisor o clave', async () => {
    comprobarRespuesta(await post(registro),201);
    const r = await login();
    comprobarRespuesta(r,200);
    assert.throws(() => verificarToken(r.data.token,{ ...configJwt, emisor:'hw-upgrade-commerce:development' }));
    assert.throws(() => verificarToken(r.data.token,{ ...configJwt, clave:require('node:crypto').randomBytes(32) }));
});

test('LOGIN-REAL-008 entradas inválidas no crean usuarios ni modifican el inventario', async () => {
    for (const [body, codigo] of [
        [{email:'mal',password:registro.password},'EMAIL_INVALIDO'],
        [{email:registro.email},'PASSWORD_INVALIDA'],
        [{email:registro.email,password:'😀'.repeat(19)},'PASSWORD_INVALIDA']
    ]) comprobarRespuesta(await login(body),400,codigo);
    assert.equal((await usuarios()).length,0);
    const [[{ productos }]] = await db.query('SELECT COUNT(*) AS productos FROM tienda_test.productos');
    assert.equal(Number(productos),6);
});
