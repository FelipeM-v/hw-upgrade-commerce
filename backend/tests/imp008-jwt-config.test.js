const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const dotenv = require('dotenv');
const { validarEntorno, cargarEntorno } = require('../config/entorno');
const { secretoValido } = require('../config/jwt');
const { planificar, configurarArchivos } = require('../scripts/configurar-jwt.cjs');

const dev = 'NODE_ENV=development\r\nDB_HOST=localhost\r\nDB_NAME=tienda\r\nDB_USER=dev\r\nDB_PASSWORD=dummy\r\n';
const testEnv = 'NODE_ENV=test\nDB_HOST=localhost\nDB_NAME=tienda_test\nDB_USER=storeapi_test\nDB_PASSWORD=dummy\n';
const clave = () => crypto.randomBytes(32).toString('hex');
function temp(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hwuc-env-'));
    t.after(() => fs.rmSync(dir, { recursive:true, force:true }));
    return dir;
}
for (const [nombre, valor] of [
    ['ausente', undefined], ['vacía', ''], ['corta', 'password'], ['no hex', 'z'.repeat(64)],
    ['trivial', '0'.repeat(64)], ['con salto final', 'a1'.repeat(32)+'\n']
]) test('JWT-CONFIG rechaza clave '+nombre, () => {
    assert.throws(() => validarEntorno({ ...dotenv.parse(testEnv), JWT_SECRET:valor }), /JWT_SECRET/);
});
test('JWT-CONFIG-001 carga clave de 32 bytes y separa emisor por modo', () => {
    const c = validarEntorno({ ...dotenv.parse(testEnv), JWT_SECRET:clave() });
    assert.equal(c.jwt.clave.length, 32);
    assert.equal(c.jwt.emisor, 'hw-upgrade-commerce:test');
    assert.equal(c.jwt.duracion, 900);
});
test('JWT-CONFIG-002 modo test no hereda secreto de desarrollo o proceso', t => {
    const dir = temp(t), secretoDev = clave(), secretoTest = clave();
    fs.writeFileSync(path.join(dir,'.env'), dev+'JWT_SECRET='+secretoDev+'\n');
    fs.writeFileSync(path.join(dir,'.env.test'), testEnv+'JWT_SECRET='+secretoTest+'\n');
    const config = cargarEntorno({ NODE_ENV:'test', JWT_SECRET:secretoDev }, dir);
    assert.equal(config.jwt.clave.toString('hex'), secretoTest);
    fs.writeFileSync(path.join(dir,'.env.test'), testEnv);
    assert.throws(() => cargarEntorno({ NODE_ENV:'test', JWT_SECRET:secretoDev }, dir), /JWT_SECRET/);
});
test('JWT-CONFIG-003 generador preserva credenciales y finales de línea', () => {
    const generado = planificar(dev, 'development');
    assert.ok(generado.texto.startsWith(dev));
    assert.equal(dotenv.parse(generado.texto).DB_PASSWORD, 'dummy');
    assert.equal(secretoValido(generado.clave), true);
    assert.ok(generado.texto.endsWith('\r\n'));
    const repetido = planificar(generado.texto, 'development');
    assert.equal(repetido.cambio, false);
    assert.equal(repetido.texto, generado.texto);
});
test('JWT-CONFIG-004 reemplaza placeholder vacío sin tocar otras líneas', () => {
    const original = dev+'JWT_SECRET=\r\n# comentario\r\n';
    const nuevo = planificar(original, 'development');
    assert.equal(nuevo.texto, dev+'JWT_SECRET='+nuevo.clave+'\r\n# comentario\r\n');
});
test('JWT-CONFIG-005 rechaza duplicados y claves inválidas existentes', () => {
    assert.throws(() => planificar(dev+'JWT_SECRET=\r\nJWT_SECRET=\r\n', 'development'), /repetida/);
    assert.throws(() => planificar(dev+'JWT_SECRET=incorrecta\n', 'development'), /inválida/);
});
test('JWT-CONFIG-006 genera claves independientes y es idempotente', t => {
    const dir = temp(t);
    const a = path.join(dir,'.env'), b = path.join(dir,'.env.test');
    fs.writeFileSync(a, dev);
    fs.writeFileSync(b, testEnv);
    const log = t.mock.method(console, 'log', () => {});
    configurarArchivos(dir);
    const [textoA, textoB] = [a,b].map(f => fs.readFileSync(f,'utf8'));
    assert.notEqual(dotenv.parse(textoA).JWT_SECRET, dotenv.parse(textoB).JWT_SECRET);
    configurarArchivos(dir);
    assert.equal(fs.readFileSync(a,'utf8'), textoA);
    assert.equal(fs.readFileSync(b,'utf8'), textoB);
    assert.ok(log.mock.calls.every(c => !/[0-9a-f]{64}/i.test(c.arguments.join(' '))));
});
test('JWT-CONFIG-007 si falta test no altera desarrollo', t => {
    const dir = temp(t), a = path.join(dir,'.env');
    fs.writeFileSync(a, dev);
    assert.throws(() => configurarArchivos(dir), /Falta .env.test/);
    assert.equal(fs.readFileSync(a,'utf8'), dev);
});
test('JWT-CONFIG-008 rechaza compartir una misma clave entre entornos', t => {
    const dir = temp(t), k = clave(), a=path.join(dir,'.env'), b=path.join(dir,'.env.test');
    fs.writeFileSync(a, dev+'JWT_SECRET='+k+'\n');
    fs.writeFileSync(b, testEnv+'JWT_SECRET='+k+'\n');
    assert.throws(() => configurarArchivos(dir), /distintas/);
});
