const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const entorno = require('../config/entorno');
const { configurarJwt } = require('../config/jwt');
const { emitirToken } = require('../utils/tokens');
const { sesionesWeb } = require('../utils/sesiones-web');
const { opcionesCookie } = require('../middlewares/sesion-web.middleware');
const config = configurarJwt({ JWT_SECRET: crypto.randomBytes(32).toString('hex') }, 'test');
const dbPath = require.resolve('../db/connection');
const db = {};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
const { app } = require('../server');
const credenciales = { email:'cliente@example.invalid', password:'Contraseña ficticia 008.6!' };
const perfil = { id:5, nombre:'Cliente', email:credenciales.email, rol:'cliente' };
let server, base, hash, consultas;
before(async () => {
    hash = await bcrypt.hash(credenciales.password, 12);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = 'http://127.0.0.1:'+server.address().port;
});
after(async () => { if (server?.listening) await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve())); });
beforeEach(t => {
    consultas = 0;
    t.mock.method(entorno,'cargarEntorno',()=>({modo:'test',jwt:config}));
    db.execute = async (sql, args) => {
        consultas++;
        if (sql.includes('WHERE email')) return [args[0] === perfil.email ? [{...perfil, activo:1, password_hash:hash}] : []];
        if (sql.includes('WHERE id')) return [args[0] === perfil.id ? [{...perfil, activo:1}] : []];
        throw Error('SQL no esperado');
    };
    db.query = async () => { throw Error('SQL no esperado'); };
    db.getConnection = async () => { throw Error('Transacción no esperada'); };
});
function cookie(identidad=perfil.id) { return 'hwuc_session='+sesionesWeb.crear(identidad,config.duracion); }
async function peticion(path,{method='GET',body,origin,credencial,authorization} = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (origin !== undefined) headers.Origin = origin === 'local' ? base : origin;
    if (credencial !== undefined) headers.Cookie = credencial;
    if (authorization !== undefined) headers.Authorization = authorization;
    return fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
}
const login = (origin='local',body=credenciales)=>peticion('/api/auth/sesion',{method:'POST',origin,body});
test('WEB-HTTP-001 login web devuelve perfil sin JWT y cookie HttpOnly Strict con expiración',async()=>{
    const r=await login(); assert.equal(r.status,200);assert.deepEqual(await r.json(),perfil);
    const c=r.headers.get('set-cookie');assert.match(c,/^hwuc_session=[\w.-]+;/);assert.match(c,/; HttpOnly/i);assert.match(c,/; SameSite=Strict/i);assert.match(c,/; Path=\/api/i);assert.match(c,/; Max-Age=900/i);assert.doesNotMatch(c,/; Domain=/i);
    assert.equal(r.headers.get('cache-control'),'no-store');
    const me=await peticion('/api/auth/me',{credencial:c.split(';')[0]});assert.equal(me.status,200);assert.deepEqual(await me.json(),perfil);
});
test('WEB-HTTP-002 credenciales incorrectas no emiten cookie',async()=>{
    const r=await login('local',{...credenciales,password:'incorrecta'});assert.equal(r.status,401);assert.equal(r.headers.get('set-cookie'),null);
});
test('WEB-HTTP-003 login y logout rechazan origen ausente, null, ajeno u otro puerto',async()=>{
    for(const origin of [undefined,'null','https://example.invalid','http://127.0.0.1:1']){
        for(const path of ['/api/auth/sesion','/api/auth/sesion/cerrar']){
            const r=await peticion(path,{method:'POST',origin,body:credenciales});assert.equal(r.status,403);assert.equal(r.headers.get('set-cookie'),null);
        }
    }
    assert.equal(consultas,0);
});
test('WEB-HTTP-004 mutaciones autenticadas por cookie requieren Origin local antes de consultar SQL',async()=>{
    for(const [path,method] of [['/api/compras','POST'],['/api/productos','POST'],['/api/productos/1','PUT'],['/api/productos/1','DELETE']]){
        for(const origin of [undefined,'null','https://example.invalid']){
            const r=await peticion(path,{method,origin,credencial:cookie()});assert.equal(r.status,403);assert.equal((await r.json()).error.codigo,'ORIGEN_NO_PERMITIDO');
        }
    }
    assert.equal(consultas,0);
});
test('WEB-HTTP-005 cookie legítima conserva autorización por rol y validación',async()=>{
    const r=await peticion('/api/productos',{method:'POST',origin:'local',credencial:cookie(),body:{nombre:'Mouse',precio:1,stock:1}});assert.equal(r.status,403);assert.equal((await r.json()).error.codigo,'ACCESO_DENEGADO');
    const compra=await peticion('/api/compras',{method:'POST',origin:'local',credencial:cookie(),body:{items:[]}});assert.equal(compra.status,400);assert.equal(consultas,2);
});
test('WEB-HTTP-006 cookie inválida o duplicada y Authorization explícita inválida no dan acceso',async()=>{
    for(const credencial of ['hwuc_session=abc',cookie()+'; '+cookie(), 'otra=abc']) assert.equal((await peticion('/api/auth/me',{credencial})).status,401);
    assert.equal((await peticion('/api/auth/me',{credencial:cookie(),authorization:'Basic abc'})).status,401);assert.equal(consultas,0);
});
test('WEB-HTTP-007 logout limpia cookie incluso sin sesión y no consulta SQL',async()=>{
    const r=await peticion('/api/auth/sesion/cerrar',{method:'POST',origin:'local'});assert.equal(r.status,204);assert.match(r.headers.get('set-cookie'),/^hwuc_session=;/);assert.match(r.headers.get('set-cookie'),/; Expires=Thu, 01 Jan 1970/i);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(consultas,0);
});
test('WEB-HTTP-008 interfaz y JS se sirven en origen API, sin exponer tests ni .env',async()=>{
    for(const path of ['/','/index.html','/cuenta.html','/admin.html','/css/base.css','/js/api.js']) assert.equal((await peticion(path)).status,200,path);
    for(const path of ['/.env','/backend/.env','/package.json','/tests/imp005.test.mjs','/js/.env']) assert.equal((await peticion(path)).status,404,path);
});
test('WEB-HTTP-009 no habilita CORS para terceros y mantiene cliente Bearer',async()=>{
    const r=await peticion('/api/auth/me',{origin:'https://example.invalid',credencial:cookie()});assert.equal(r.headers.get('access-control-allow-origin'),null);
    const bearer=await peticion('/api/auth/me',{authorization:'Bearer '+emitirToken(perfil.id,config)});assert.equal(bearer.status,200);assert.deepEqual(await bearer.json(),perfil);
});
test('WEB-HTTP-010 opción Secure en producción, HttpOnly y SameSite en desarrollo',()=>{
    assert.deepEqual(opcionesCookie('production'),{httpOnly:true,sameSite:'strict',secure:true,path:'/api'});
    assert.equal(opcionesCookie('development').secure,false);
});
