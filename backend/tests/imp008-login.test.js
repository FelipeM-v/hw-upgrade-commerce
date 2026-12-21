const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const entorno = require('../config/entorno');
const { configurarJwt, TIPO_TOKEN } = require('../config/jwt');
const { emitirToken, verificarToken } = require('../utils/tokens');
const { validarLogin } = require('../validators/auth.validator');

const config = configurarJwt({ JWT_SECRET: crypto.randomBytes(32).toString('hex') }, 'test');
const credenciales = Object.freeze({ email: 'cliente@example.invalid', password: '  Contraseña ficticia de login 42!  ' });
const usuario = { id: 42, nombre: 'Cliente', email: credenciales.email, rol: 'cliente', activo: 1 };

test('LOGIN-VAL-001 normaliza email, conserva password y descarta campos ajenos', () => {
    const entrada = { ...credenciales, email: ' CLIENTE@EXAMPLE.INVALID ', rol: 'admin', id: 1 };
    const copia = { ...entrada };
    assert.deepEqual(validarLogin(entrada), { valido: true, datos: credenciales });
    assert.deepEqual(entrada, copia);
});
test('LOGIN-VAL-002 password corto se valida sintácticamente', () => {
    assert.equal(validarLogin({ ...credenciales, password: 'corta' }).valido, true);
});
for (const [nombre, entrada, codigo] of [
    ['cuerpo nulo', null, 'LOGIN_INVALIDO'],
    ['arreglo', [], 'LOGIN_INVALIDO'],
    ['sin email', { password: credenciales.password }, 'EMAIL_INVALIDO'],
    ['email malformado', { ...credenciales, email: 'incorrecto' }, 'EMAIL_INVALIDO'],
    ['password ausente', { email: credenciales.email }, 'PASSWORD_INVALIDA'],
    ['password numérico', { ...credenciales, password: 123 }, 'PASSWORD_INVALIDA'],
    ['password en blanco', { ...credenciales, password: '  ' }, 'PASSWORD_INVALIDA'],
    ['password mayor de 72 bytes', { ...credenciales, password: '😀'.repeat(19) }, 'PASSWORD_INVALIDA'],
    ['password con nulo', { ...credenciales, password: 'hola\0mundo' }, 'PASSWORD_INVALIDA']
]) test('LOGIN-VAL rechaza '+nombre, () => assert.equal(validarLogin(entrada).error.codigo, codigo));

test('JWT-001 firma, contenido mínimo y expiración de 15 minutos', () => {
    const token = emitirToken(42, config);
    const { header, payload } = jwt.decode(token, { complete: true });
    assert.deepEqual(header, { alg: 'HS256', typ: TIPO_TOKEN });
    assert.deepEqual(Object.keys(payload).sort(), ['aud','exp','iat','iss','sub']);
    assert.equal(payload.sub, '42');
    assert.equal(payload.iss, config.emisor);
    assert.equal(payload.aud, config.audiencia);
    assert.equal(payload.exp-payload.iat, 900);
    assert.deepEqual(verificarToken(token, config), { id: 42 });
});
function firmar(cambios = {}, opciones = {}, clave = config.clave) {
    const ahora = Math.floor(Date.now()/1000);
    return jwt.sign({ sub: '42', iss: config.emisor, aud: config.audiencia, iat: ahora, exp: ahora+900, ...cambios },
        clave, { algorithm: 'HS256', header: { typ: TIPO_TOKEN }, ...opciones });
}
for (const [nombre, crear] of [
    ['firma ajena', () => firmar({}, {}, crypto.randomBytes(32))],
    ['token manipulado', () => { const [h,p,s] = emitirToken(42, config).split('.'); return h+'.'+Buffer.from(JSON.stringify({sub:'1'})).toString('base64url')+'.'+s; }],
    ['algoritmo distinto', () => firmar({}, { algorithm: 'HS384' })],
    ['sin firma', () => jwt.sign({ sub: '42' }, null, { algorithm: 'none' })],
    ['emisor distinto', () => firmar({ iss: 'otro' })],
    ['audiencia distinta', () => firmar({ aud: 'otra' })],
    ['tipo incorrecto', () => firmar({}, { header: { typ: 'JWT' } })],
    ['expirado', () => { const iat = Math.floor(Date.now()/1000)-901; return firmar({ iat, exp: iat+900 }); }],
    ['sin exp', () => jwt.sign({ sub:'42', iss:config.emisor, aud:config.audiencia }, config.clave, { algorithm:'HS256', header:{typ:TIPO_TOKEN} })],
    ['sujeto cero', () => firmar({ sub: '0' })],
    ['sujeto no canónico', () => firmar({ sub: '042' })],
    ['sujeto fuera del rango', () => firmar({ sub: '2147483648' })],
    ['iat futuro', () => { const iat = Math.floor(Date.now()/1000)+60; return firmar({ iat, exp: iat+900 }); }],
    ['vigencia excesiva', () => firmar({ exp: Math.floor(Date.now()/1000)+3600 })]
]) test('JWT rechaza '+nombre, () => assert.throws(() => verificarToken(crear(), config), jwt.JsonWebTokenError));

test('JWT-002 no acepta ID distinto de un entero positivo válido', () => {
    for (const id of [0, -1, '42', 1.5, 2147483648]) assert.throws(() => emitirToken(id, config));
});

test('JWT-003 token test no es válido en desarrollo aun con misma clave', () => {
    const otro = { ...config, emisor: 'hw-upgrade-commerce:development' };
    assert.throws(() => verificarToken(emitirToken(42, config), otro), jwt.JsonWebTokenError);
});

// HTTP real, bcrypt real, JWT real y pool simulado.
const dbPath = require.resolve('../db/connection');
const db = {};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
const { app } = require('../server');
let server, url, hash, filas, consultas;
before(async () => {
    hash = await bcrypt.hash(credenciales.password, 12);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    url = 'http://127.0.0.1:'+server.address().port+'/api/auth/login';
});
after(async () => {
    if (server?.listening) await new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
});
beforeEach(t => {
    filas = [{ ...usuario, password_hash: hash }];
    consultas = [];
    db.execute = async (sql, args) => { consultas.push({ sql, args }); return [filas]; };
    t.mock.method(entorno, 'cargarEntorno', () => ({ jwt: config }));
});
async function post(body) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    return { status: res.status, data: await res.json(), cache: res.headers.get('cache-control') };
}
test('LOGIN-HTTP-001 200 devuelve perfil y token verificado sin exponer secretos', async () => {
    const r = await post({ ...credenciales, email: ' CLIENTE@EXAMPLE.INVALID ', rol: 'admin' });
    assert.equal(r.status, 200);
    assert.equal(r.cache, 'no-store');
    assert.deepEqual(Object.keys(r.data).sort(), ['expiraEn','tipoToken','token','usuario']);
    assert.deepEqual(r.data.usuario, { id:42, nombre:'Cliente', email:credenciales.email, rol:'cliente' });
    assert.equal(r.data.tipoToken, 'Bearer');
    assert.equal(r.data.expiraEn, 900);
    assert.deepEqual(verificarToken(r.data.token, config), { id: 42 });
    assert.deepEqual(consultas, [{ sql:'SELECT id, nombre, email, password_hash, rol, activo FROM usuarios WHERE email = ? LIMIT 1', args:[credenciales.email] }]);
});
test('LOGIN-HTTP-002 credenciales incorrectas, usuario ausente e inactivo responden igual', async t => {
    const comparar = t.mock.method(bcrypt, 'compare');
    const incorrecta = await post({ ...credenciales, password: 'incorrecta' });
    filas = [];
    const ausente = await post(credenciales);
    filas = [{ ...usuario, activo:0, password_hash:hash }];
    const inactivo = await post(credenciales);
    assert.deepEqual(incorrecta, ausente);
    assert.deepEqual(ausente, inactivo);
    assert.equal(ausente.status, 401);
    assert.equal(ausente.data.error.codigo, 'CREDENCIALES_INVALIDAS');
    assert.equal(comparar.mock.callCount(), 3); // incluso para la cuenta inexistente
    assert.equal(bcrypt.getRounds(comparar.mock.calls[1].arguments[1]), 12);
});
test('LOGIN-HTTP-003 rol admin proviene de base, no del cliente', async () => {
    filas[0].rol = 'admin';
    const r = await post({ ...credenciales, rol:'cliente' });
    assert.equal(r.status, 200);
    assert.equal(r.data.usuario.rol, 'admin');
    assert.deepEqual(verificarToken(r.data.token, config), { id:42 });
    assert.equal(jwt.decode(r.data.token).rol, undefined);
});
test('LOGIN-HTTP-004 entradas inválidas no consultan la base ni invocan bcrypt', async t => {
    const comparar = t.mock.method(bcrypt, 'compare');
    const r = await post({ ...credenciales, password: 'a'.repeat(73) });
    assert.equal(r.status, 400);
    assert.equal(r.data.error.codigo, 'PASSWORD_INVALIDA');
    assert.equal(comparar.mock.callCount(), 0);
    assert.deepEqual(consultas, []);
});
test('LOGIN-HTTP-005 fallo SQL devuelve 500 sin detalles internos', async () => {
    db.execute = async () => { throw Error('detalle SQL privado'); };
    const r = await post(credenciales);
    assert.equal(r.status, 500);
    assert.equal(r.data.error.codigo, 'ERROR_INTERNO');
    assert.ok(!JSON.stringify(r.data).includes('detalle SQL privado'));
});
