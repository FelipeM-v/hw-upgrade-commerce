const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const bcrypt = require('bcrypt');
const entorno = require('../config/entorno');
const { configurarJwt } = require('../config/jwt');
const { crearAlmacenSesiones } = require('../utils/sesiones-web');
const { crearLimitador, crearCupoAuth } = require('../middlewares/limitar-auth.middleware');
const config = configurarJwt({JWT_SECRET:crypto.randomBytes(32).toString('hex')},'test');
const dbPath = require.resolve('../db/connection');
const db = {};
require.cache[dbPath] = {id:dbPath,filename:dbPath,loaded:true,exports:db};
const {app} = require('../server');
const credenciales = {email:'seguridad@example.invalid',password:'Contraseña ficticia de seguridad 42!'};
const usuario = {id:7,nombre:'Cliente',email:credenciales.email,rol:'cliente',activo:1};
let server, base, llamadas=0, hash;
before(async()=>{
    entorno.cargarEntorno=()=>({modo:'test',jwt:config});
    hash=await bcrypt.hash(credenciales.password,12);
    db.execute=async(sql,args)=>{llamadas++;if(sql.includes('WHERE email'))return [args[0]===usuario.email?[{...usuario,password_hash:hash}]:[]];if(sql.includes('WHERE id'))return [args[0]===usuario.id?[{...usuario}]:[]];throw Error('SQL inesperado');};
    server=app.listen(0,'127.0.0.1');await once(server,'listening');base='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(server?.listening)await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));});
function resFalsa(){return {estado:200,cabeceras:{},set(k,v){this.cabeceras[k]=v;return this;},status(n){this.estado=n;return this;},json(body){this.body=body;return this;}};}
function intento(limitar,ip='127.0.0.1') {const res=resFalsa();let paso=false;limitar({socket:{remoteAddress:ip}},res,()=>{paso=true;});return {res,paso};}
async function peticion(ruta,{method='GET',body,origin,headers={}}={}){
    if(body!==undefined)headers={'Content-Type':'application/json',...headers};
    if(origin)headers.Origin=base;
    return fetch(base+ruta,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
}
async function abrir(cookie){const r=await peticion('/api/auth/sesion',{method:'POST',body:credenciales,origin:true,headers:cookie?{Cookie:cookie}:{}});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];}
function perfil(cookie){return peticion('/api/auth/me',{headers:{Cookie:cookie}});}

test('SEG-001 almacén genera credenciales distintas y oculta estado interno',()=>{const s=crearAlmacenSesiones();const a=s.crear(1,900),b=s.crear(1,900);assert.match(a,/^[0-9a-f]{64}$/);assert.notEqual(a,b);assert.deepEqual(s.consultar(a),{id:1});assert.equal(s.consultar('x'),null);});
test('SEG-002 revocación, expiración y reinicio',()=>{let t=0;const s=crearAlmacenSesiones({ahora:()=>t});const a=s.crear(1,1);const b=s.crear(2,1);assert.equal(s.revocar(a),true);assert.equal(s.consultar(a),null);assert.equal(crearAlmacenSesiones().consultar(b),null);t=1000;assert.equal(s.consultar(b),null);});
test('SEG-003 capacidad acotada no expulsa sesión activa, libera expiradas',()=>{let t=0;const s=crearAlmacenSesiones({maximo:1,ahora:()=>t});const a=s.crear(1,1);assert.equal(s.crear(2,1),null);assert.deepEqual(s.consultar(a),{id:1});t=1000;assert.ok(s.crear(2,1));});
test('SEG-004 ventana fija, Retry-After y recuperación',()=>{let t=0;const l=crearLimitador({maximo:2,ventanaMs:1000,ahora:()=>t});assert.equal(intento(l).paso,true);assert.equal(intento(l).paso,true);const bloqueo=intento(l);assert.equal(bloqueo.res.estado,429);assert.equal(bloqueo.res.cabeceras['Retry-After'],'1');t=1000;assert.equal(intento(l).paso,true);});
test('SEG-005 capacidad del limitador no elimina entrada activa',()=>{let t=0;const l=crearLimitador({maximo:1,ventanaMs:1000,capacidad:1,ahora:()=>t});assert.equal(intento(l,'a').paso,true);assert.equal(intento(l,'b').res.estado,429);assert.equal(intento(l,'a').res.estado,429);t=1000;assert.equal(intento(l,'b').paso,true);});
test('SEG-006 cupo concurrente se libera tras resolución y error',async()=>{let resolver;const cupo=crearCupoAuth(1);const pendiente=cupo(()=>new Promise(r=>{resolver=r;}));const trabajo=pendiente({},resFalsa(),()=>{});const bloqueado=resFalsa();await pendiente({},bloqueado,()=>{});assert.equal(bloqueado.estado,429);resolver();await trabajo;await assert.rejects(cupo(async()=>{throw Error('fallo');})({},resFalsa(),()=>{}),/fallo/);await cupo(async()=>42)({},resFalsa(),()=>{});});
test('SEG-007 cabeceras de documento, API y errores, sin CORS abierto',async()=>{for(const ruta of ['/','/cuenta.html','/api/auth/me','/inexistente','/js/api.js']){const r=await peticion(ruta);assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(r.headers.get('content-security-policy'),/script-src 'self'/);assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('x-frame-options'),'DENY');assert.equal(r.headers.get('referrer-policy'),'no-referrer');assert.equal(r.headers.get('cross-origin-resource-policy'),'same-origin');assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(r.headers.get('x-powered-by'),null);assert.equal(r.headers.get('access-control-allow-origin'),null);}});
test('SEG-008 Host ajeno o puerto incorrecto no llega a rutas',async()=>{for(const host of ['externo.example.invalid','localhost:1']){const status=await new Promise((resolve,reject)=>{const r=http.request(base+'/api/auth/me',{headers:{Host:host}},resp=>{resp.resume();resolve(resp.statusCode);});r.on('error',reject);r.end();});assert.equal(status,403);}});
test('SEG-009 rechaza JSON comprimido y excesivo sin autenticación ni SQL',async()=>{const antes=llamadas;const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','Content-Encoding':'gzip'},body:zlib.gzipSync(JSON.stringify(credenciales))});assert.equal(r.status,415);const enorme=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({relleno:'x'.repeat(110000)})});assert.equal(enorme.status,413);assert.equal(llamadas,antes);});
test('SEG-010 login rota cookie; logout invalida incluso copia manual, y no afecta Bearer',async()=>{const a=await abrir();const b=await abrir(a);assert.notEqual(a,b);assert.equal((await perfil(a)).status,401);assert.equal((await perfil(b)).status,200);const cierre=await peticion('/api/auth/sesion/cerrar',{method:'POST',origin:true,headers:{Cookie:b}});assert.equal(cierre.status,204);assert.equal((await perfil(b)).status,401);const login=await peticion('/api/auth/login',{method:'POST',body:credenciales});assert.equal(login.status,200);const {token}=await login.json();assert.equal((await peticion('/api/auth/me',{headers:{Authorization:'Bearer '+token}})).status,200);assert.equal((await perfil('hwuc_session='+token)).status,401);assert.equal((await peticion('/api/auth/me',{headers:{Authorization:'Bearer '+b.split('=')[1]}})).status,401);});
test('SEG-011 cuenta desactivada revoca su sesión incluso tras reactivación',async()=>{const cookie=await abrir();usuario.activo=0;try{assert.equal((await perfil(cookie)).status,401);}finally{usuario.activo=1;}assert.equal((await perfil(cookie)).status,401);});
test('SEG-012 Bearer y cookie comparten cupo login; X-Forwarded-For no lo evita; registro independiente',async()=>{
    let r; const antes=llamadas;
    // Solicitudes inválidas no ejecutan bcrypt/SQL; consumen presupuesto del endpoint.
    for(let i=0;i<32;i++){r=await peticion(i%2?'/api/auth/sesion':'/api/auth/login',{method:'POST',body:{},origin:true,headers:{'X-Forwarded-For':`192.0.2.${i+1}`}});if(r.status===429)break;}
    assert.equal(r.status,429);assert.ok(Number(r.headers.get('retry-after'))>0);
    for(const ruta of ['/api/auth/login','/api/auth/sesion']){const x=await peticion(ruta,{method:'POST',body:credenciales,origin:true});assert.equal(x.status,429);}
    assert.equal((await peticion('/api/auth/registro',{method:'POST',body:{}})).status,400);assert.equal(llamadas,antes);
});
