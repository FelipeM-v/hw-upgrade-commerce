const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const entorno = require('../config/entorno');
const { configurarJwt, TIPO_TOKEN } = require('../config/jwt');
const { emitirToken } = require('../utils/tokens');
const config = configurarJwt({JWT_SECRET:crypto.randomBytes(32).toString('hex')}, 'test');

const dbPath = require.resolve('../db/connection');
const db = {};
require.cache[dbPath] = { id:dbPath, filename:dbPath, loaded:true, exports:db };
const { app } = require('../server');
const { autorizarRoles } = require('../middlewares/autenticacion.middleware');
const product = { nombre:'Mouse', precio:100, stock:5 };
const cliente = { id:10, nombre:'Cliente', email:'cliente@example.invalid', rol:'cliente', activo:1 };
const admin = { id:20, nombre:'Admin', email:'admin@example.invalid', rol:'admin', activo:1 };
let server, base, users, calls, tokens;
before(async () => {
    server = app.listen(0,'127.0.0.1');
    await once(server,'listening');
    base = 'http://127.0.0.1:'+server.address().port+'/api';
});
after(async () => {
    if (server?.listening) await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
});
beforeEach(t => {
    users = new Map([[10,{...cliente}],[20,{...admin}]]);
    calls = [];
    tokens = { cliente:emitirToken(10,config), admin:emitirToken(20,config) };
    t.mock.method(entorno,'cargarEntorno',()=>({jwt:config}));
    db.execute = async (sql,args) => {
        assert.equal(sql,'SELECT id, nombre, email, rol, activo FROM usuarios WHERE id = ? LIMIT 1');
        calls.push(['identidad',...args]);
        return [users.has(args[0])?[users.get(args[0])]:[]];
    };
    db.query = async () => { throw Error('SQL no esperado'); };
    db.getConnection = async () => { throw Error('transacción no esperada'); };
});
async function request(path, {method='GET', body, token, authorization}={}) {
    const headers={'Content-Type':'application/json'};
    if (token) headers.Authorization='Bearer '+token;
    if (authorization !== undefined) headers.Authorization=authorization;
    const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    return {status:r.status,data:await r.json(),www:r.headers.get('www-authenticate'),cache:r.headers.get('cache-control')};
}
function error(r,status,codigo) {
    assert.equal(r.status,status);
    assert.equal(r.data.error.codigo,codigo);
    assert.deepEqual(Object.keys(r.data),['error']);
    if(status===401) assert.equal(r.www,'Bearer');
}
const protegidas = [
    ['/auth/me','GET'], ['/productos','POST'], ['/productos/1','PUT'], ['/productos/1','DELETE'],
    ['/compras','POST'], ['/ventas','GET'], ['/ventas/1','GET']
];
test('ACL-HTTP-001 catálogo público sin consulta de identidad',async()=>{
    db.query=async(sql,args)=>[[{id:1,...product,precio:'100.00'}]];
    assert.equal((await request('/productos')).status,200);
    assert.equal((await request('/productos/1')).status,200);
    assert.deepEqual(calls,[]);
});
test('ACL-HTTP-002 todas las rutas protegidas sin token rechazan antes de consultar SQL',async()=>{
    for(const [path,method] of protegidas) error(await request(path,{method}),401,'AUTENTICACION_REQUERIDA');
    assert.deepEqual(calls,[]);
});
test('ACL-HTTP-003 rechaza Basic, Bearer incompleto, credenciales en query y body',async()=>{
    for(const authorization of ['Basic abc','Bearer','Bearer abc','Bearer a.b.c, Bearer a.b.c','Bearer '+ 'a'.repeat(4097)]) {
        error(await request('/auth/me',{authorization}),401,'AUTENTICACION_REQUERIDA');
    }
    error(await request('/auth/me?token='+tokens.admin),401,'AUTENTICACION_REQUERIDA');
    error(await request('/productos',{method:'POST',body:{...product,token:tokens.admin,rol:'admin'}}),401,'AUTENTICACION_REQUERIDA');
    assert.deepEqual(calls,[]);
});
test('ACL-HTTP-004 token alterado, clave incorrecta o expirado no consulta SQL',async()=>{
    const [h,p,s]=tokens.cliente.split('.');
    const altered=h+'.'+Buffer.from('{"sub":"20"}').toString('base64url')+'.'+s;
    const otro=emitirToken(10,{...config,clave:crypto.randomBytes(32)});
    const iat=Math.floor(Date.now()/1000)-901;
    const expirado=jwt.sign({sub:'10',iat,exp:iat+900,iss:config.emisor,aud:config.audiencia},config.clave,{algorithm:'HS256',header:{typ:TIPO_TOKEN}});
    for(const token of [altered,otro,expirado]) error(await request('/auth/me',{token}),401,'AUTENTICACION_REQUERIDA');
    assert.deepEqual(calls,[]);
});
test('ACL-HTTP-005 perfil contiene solo campos públicos y no se cachea',async()=>{
    const r=await request('/auth/me',{token:tokens.cliente});
    assert.equal(r.status,200);assert.equal(r.cache,'no-store');
    assert.deepEqual(r.data,{id:10,nombre:'Cliente',email:cliente.email,rol:'cliente'});
    assert.deepEqual(calls,[['identidad',10]]);
});
test('ACL-HTTP-006 inexistente, inactivo y rol inválido no autorizan',async()=>{
    users.delete(10);
    error(await request('/auth/me',{token:tokens.cliente}),401,'AUTENTICACION_REQUERIDA');
    users.set(10,{...cliente,activo:0});
    error(await request('/auth/me',{token:tokens.cliente}),401,'AUTENTICACION_REQUERIDA');
    users.set(10,{...cliente,rol:'otro'});
    error(await request('/auth/me',{token:tokens.cliente}),401,'AUTENTICACION_REQUERIDA');
    assert.equal(calls.length,3);
});
test('ACL-HTTP-007 cliente no crea, actualiza ni elimina productos',async()=>{
    for(const [path,method] of protegidas.slice(1,4)){
        error(await request(path,{method,token:tokens.cliente,body:{...product,rol:'admin'}}),403,'ACCESO_DENEGADO');
    }
    assert.deepEqual(calls,[['identidad',10],['identidad',10],['identidad',10]]);
});
test('ACL-HTTP-008 admin puede crear, actualizar y eliminar productos',async()=>{
    db.query=async(sql,args)=>{calls.push([sql,args]);return [{insertId:5,affectedRows:1}];};
    assert.equal((await request('/productos',{method:'POST',token:tokens.admin,body:product})).status,201);
    assert.equal((await request('/productos/5',{method:'PUT',token:tokens.admin,body:product})).status,200);
    assert.equal((await request('/productos/5',{method:'DELETE',token:tokens.admin})).status,200);
    assert.match(calls[1][0],/INSERT INTO productos/);
    assert.match(calls[3][0],/UPDATE productos/);
    assert.match(calls[5][0],/DELETE FROM productos/);
});
test('ACL-HTTP-009 admin no puede efectuar compras de cliente',async()=>{
    error(await request('/compras',{method:'POST',token:tokens.admin,body:{items:[{id:1,cantidad:1}]}}),403,'ACCESO_DENEGADO');
    assert.deepEqual(calls,[['identidad',20]]);
});
test('ACL-HTTP-010 actualización de rol aplica en la siguiente solicitud con el mismo token',async()=>{
    users.set(20,{...admin,rol:'cliente'});
    error(await request('/productos',{method:'POST',token:tokens.admin,body:product}),403,'ACCESO_DENEGADO');
    const r=await request('/auth/me',{token:tokens.admin});
    assert.equal(r.data.rol,'cliente');
});
test('ACL-HTTP-011 error de base no se confunde con credenciales',async()=>{
    db.execute=async()=>{throw Error('detalle SQL privado');};
    const r=await request('/auth/me',{token:tokens.cliente});
    error(r,500,'ERROR_INTERNO');
    assert.ok(!JSON.stringify(r.data).includes('detalle SQL privado'));
});
test('ACL-HTTP-012 compra usa ID autenticado y no el enviado por cliente',async()=>{
    const eventos=[];
    db.getConnection=async()=>({
        beginTransaction:async()=>eventos.push('begin'),
        commit:async()=>eventos.push('commit'),
        rollback:async()=>eventos.push('rollback'),
        release:()=>eventos.push('release'),
        execute:async(sql,args)=>{
            if(sql.includes('FOR UPDATE')) return [[{id:1,...product,precio:'100.00'}]];
            if(sql.includes('INSERT INTO ventas')) {
                assert.equal(sql,'INSERT INTO ventas (total, usuario_id) VALUES (?, ?)');
                assert.deepEqual(args,[200,10]);eventos.push('venta');return [{insertId:7}];
            }
            if(sql.includes('UPDATE productos')) return [{affectedRows:1}];
            if(sql.includes('INSERT INTO detalle_ventas')) return [{affectedRows:1}];
            throw Error('SQL inesperado');
        }
    });
    const r=await request('/compras',{method:'POST',token:tokens.cliente,body:{usuario_id:20,usuarioId:20,items:[{id:1,cantidad:2}]}});
    assert.equal(r.status,201);assert.equal(r.data.venta.id,7);
    assert.deepEqual(eventos,['begin','venta','commit','release']);
});
test('ACL-HTTP-013 historial consulta solo ventas propias incluso con query manipulada',async()=>{
    db.query=async(sql,args)=>{
        assert.match(sql,/WHERE usuario_id = \?/);
        assert.deepEqual(args,[10]);
        return [[{id:7,usuario_id:10,total:'100.00'}]];
    };
    const r=await request('/ventas?usuario_id=20',{token:tokens.cliente});
    assert.equal(r.status,200);assert.deepEqual(r.data,[{id:7,usuario_id:10,total:100}]);
});
test('ACL-HTTP-014 venta ajena/inexistente 404, sin consultar detalles',async()=>{
    db.query=async(sql,args)=>{
        assert.match(sql,/WHERE id = \? AND usuario_id = \?/);
        assert.deepEqual(args,[7,10]);return [[]];
    };
    error(await request('/ventas/7',{token:tokens.cliente}),404,'VENTA_NO_ENCONTRADA');
});
test('ACL-HTTP-015 venta propia: ambos SQL filtran por propietario',async()=>{
    db.query=async(sql,args)=>{
        assert.deepEqual(args,[7,10]);
        if(sql.includes('detalle_ventas')){
            assert.match(sql,/v\.usuario_id = \?/);
            return [[{producto_id:1,precio_unitario:'100.00',cantidad:1,subtotal:'100.00'}]];
        }
        assert.match(sql,/usuario_id = \?/);
        return [[{id:7,total:'100.00',usuario_id:10}]];
    };
    const r=await request('/ventas/7',{token:tokens.cliente});
    assert.equal(r.status,200);assert.equal(r.data.usuario_id,10);assert.equal(r.data.productos[0].subtotal,100);
});
test('ACL-HTTP-016 admin consulta ventas de todos y anteriores a autenticación',async()=>{
    db.query=async(sql,args)=>{
        assert.doesNotMatch(sql,/WHERE usuario_id/);
        if(sql.includes('detalle_ventas')) return [[]];
        if(args) {assert.deepEqual(args,[7]);return [[{id:7,total:'100.00',usuario_id:null}]];}
        return [[{id:7,total:'100.00',usuario_id:null},{id:8,total:'100.00',usuario_id:10}]];
    };
    const lista=await request('/ventas',{token:tokens.admin});assert.equal(lista.status,200);assert.equal(lista.data.length,2);
    const detalle=await request('/ventas/7',{token:tokens.admin});assert.equal(detalle.status,200);assert.equal(detalle.data.usuario_id,null);
});
test('ACL-HTTP-017 configuración de roles inválida falla cerrada',()=>{
    assert.throws(()=>autorizarRoles());assert.throws(()=>autorizarRoles('superadmin'));
});
