const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const bcrypt = require('bcrypt');
const { validarRegistro } = require('../validators/auth.validator');

const baseRegistro = Object.freeze({
    nombre: 'Felipe Prueba',
    email: 'felipe@example.invalid',
    password: 'Frase exclusiva de prueba 42!'
});

test('AUTH-VAL-001 normaliza nombre y email, conserva password y descarta campos extra', () => {
    const body = { ...baseRegistro, nombre: '  Felipe Prueba  ', email: ' FELIPE@EXAMPLE.INVALID ',
        password: '  Frase de prueba  ', rol: 'admin', activo: false, id: 500 };
    const copia = { ...body };
    assert.deepEqual(validarRegistro(body), { valido: true, datos: {
        nombre: baseRegistro.nombre, email: baseRegistro.email, password: body.password
    } });
    assert.deepEqual(body, copia);
});

const invalidos = [
    ['cuerpo nulo', null, 'REGISTRO_INVALIDO'],
    ['arreglo', [], 'REGISTRO_INVALIDO'],
    ['nombre ausente', { nombre: undefined }, 'NOMBRE_INVALIDO'],
    ['nombre número', { nombre: 123 }, 'NOMBRE_INVALIDO'],
    ['nombre vacío', { nombre: '  ' }, 'NOMBRE_INVALIDO'],
    ['nombre de 101 caracteres', { nombre: 'a'.repeat(101) }, 'NOMBRE_INVALIDO'],
    ['nombre con control', { nombre: 'a\0b' }, 'NOMBRE_INVALIDO'],
    ['email ausente', { email: undefined }, 'EMAIL_INVALIDO'],
    ['email sin arroba', { email: 'felipe.example.invalid' }, 'EMAIL_INVALIDO'],
    ['email sin dominio completo', { email: 'felipe@local' }, 'EMAIL_INVALIDO'],
    ['email con dos arrobas', { email: 'a@b@example.invalid' }, 'EMAIL_INVALIDO'],
    ['email con espacio', { email: 'a b@example.invalid' }, 'EMAIL_INVALIDO'],
    ['email con salto de línea interno', { email: 'a\n@example.invalid' }, 'EMAIL_INVALIDO'],
    ['email con puntos consecutivos', { email: 'a..b@example.invalid' }, 'EMAIL_INVALIDO'],
    ['email con dominio inválido', { email: 'a@-example.invalid' }, 'EMAIL_INVALIDO'],
    ['email con Unicode no admitido', { email: 'K@example.invalid' }, 'EMAIL_INVALIDO'],
    ['email con local excesivo', { email: 'a'.repeat(65)+'@example.invalid' }, 'EMAIL_INVALIDO'],
    ['email superior a 254', { email: 'a'.repeat(64)+'@'+('b'.repeat(63)+'.').repeat(3)+'invalid' }, 'EMAIL_INVALIDO'],
    ['password ausente', { password: undefined }, 'PASSWORD_INVALIDA'],
    ['password nula', { password: null }, 'PASSWORD_INVALIDA'],
    ['password de 14 caracteres', { password: 'a'.repeat(14) }, 'PASSWORD_INVALIDA'],
    ['password solo espacios', { password: ' '.repeat(15) }, 'PASSWORD_INVALIDA'],
    ['password de 73 bytes ASCII', { password: 'a'.repeat(73) }, 'PASSWORD_INVALIDA'],
    ['password Unicode de 76 bytes', { password: '😀'.repeat(19) }, 'PASSWORD_INVALIDA'],
    ['password con nulo', { password: 'a'.repeat(15)+'\0' }, 'PASSWORD_INVALIDA'],
    ['password Unicode mal formado', { password: 'a'.repeat(15)+'\ud800' }, 'PASSWORD_INVALIDA']
];
for (const [i, [titulo, cambio, codigo]] of invalidos.entries()) {
    test('AUTH-VAL-'+String(i+2).padStart(3, '0')+' '+titulo, () => {
        const datos = cambio === null || Array.isArray(cambio) ? cambio : { ...baseRegistro, ...cambio };
        const r = validarRegistro(datos);
        assert.equal(r.valido, false);
        assert.equal(r.error.codigo, codigo);
    });
}

for (const [titulo, cambio] of [
    ['nombre mínimo', { nombre: 'A' }],
    ['nombre máximo Unicode', { nombre: '😀'.repeat(100) }],
    ['password mínimo', { password: 'a'.repeat(15) }],
    ['password 72 bytes ASCII', { password: 'a'.repeat(72) }],
    ['password 72 bytes Unicode', { password: '😀'.repeat(18) }]
]) {
    test('AUTH-VAL acepta '+titulo, () => assert.equal(validarRegistro({ ...baseRegistro, ...cambio }).valido, true));
}

// Pruebas HTTP con bcrypt real y un pool simulado. Nunca se abre una conexión MySQL.
const dbPath = require.resolve('../db/connection');
const db = {};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
const { app } = require('../server');
let servidor, url, consultas;

before(async () => {
    servidor = app.listen(0, '127.0.0.1');
    await once(servidor, 'listening');
    url = 'http://127.0.0.1:'+servidor.address().port+'/api/auth/registro';
});
after(async () => {
    if (servidor?.listening) await new Promise((resolve, reject) => servidor.close(e => e ? reject(e) : resolve()));
});
beforeEach(() => {
    consultas = [];
    db.execute = async (sql, args) => {
        consultas.push({ sql, args });
        return [{ insertId: 42 }];
    };
});
async function post(body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    return { status: r.status, data: await r.json() };
}

test('AUTH-HTTP-001 registro 201, SQL parametrizado, hash real y rol seguro', async () => {
    const entrada = { ...baseRegistro, nombre: "O'Connor", email: ' FELIPE@EXAMPLE.INVALID ', rol: 'admin', activo: false };
    const r = await post(entrada);
    assert.deepEqual(r, { status: 201, data: { id: 42, nombre: "O'Connor", email: baseRegistro.email, rol: 'cliente' } });
    assert.equal(consultas.length, 1);
    const { sql, args } = consultas[0];
    assert.equal(sql, "INSERT INTO usuarios (nombre, email, password_hash, rol, activo) VALUES (?, ?, ?, 'cliente', TRUE)");
    assert.equal(args.length, 3);
    assert.deepEqual(args.slice(0, 2), ["O'Connor", baseRegistro.email]);
    assert.notEqual(args[2], entrada.password);
    assert.equal(bcrypt.getRounds(args[2]), 12);
    assert.equal(await bcrypt.compare(entrada.password, args[2]), true);
    assert.equal(await bcrypt.compare('otra frase distinta', args[2]), false);
});
test('AUTH-HTTP-002 contraseñas iguales producen hashes diferentes', async () => {
    assert.equal((await post(baseRegistro)).status, 201);
    assert.equal((await post({ ...baseRegistro, email: 'otro@example.invalid' })).status, 201);
    assert.notEqual(consultas[0].args[2], consultas[1].args[2]);
});
test('AUTH-HTTP-003 400 sin acceso a base de datos', async () => {
    const r = await post({ ...baseRegistro, password: 'corta' });
    assert.equal(r.status, 400);
    assert.equal(r.data.error.codigo, 'PASSWORD_INVALIDA');
    assert.equal(consultas.length, 0);
});
test('AUTH-HTTP-004 error UNIQUE se transforma en 409 sin revelar detalles SQL', async () => {
    db.execute = async () => { throw Object.assign(Error('detalle SQL privado'), { code: 'ER_DUP_ENTRY' }); };
    const r = await post(baseRegistro);
    assert.equal(r.status, 409);
    assert.equal(r.data.error.codigo, 'EMAIL_DUPLICADO');
    assert.ok(!JSON.stringify(r.data).includes('detalle SQL privado'));
});
test('AUTH-HTTP-005 fallo inesperado conserva error interno estructurado', async () => {
    db.execute = async () => { throw Error('detalle SQL privado'); };
    const r = await post(baseRegistro);
    assert.equal(r.status, 500);
    assert.equal(r.data.error.codigo, 'ERROR_INTERNO');
    assert.ok(!JSON.stringify(r.data).includes('detalle SQL privado'));
    assert.ok(!JSON.stringify(r.data).includes(baseRegistro.password));
});
