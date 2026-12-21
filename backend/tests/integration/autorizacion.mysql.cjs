const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { cargarEntorno, verificarConexionPruebas } = require('../../config/entorno');
const { TIPO_TOKEN } = require('../../config/jwt');
const { emitirToken } = require('../../utils/tokens');
const { restablecerBasePruebas } = require('../helpers/testDatabase');
const { crearActoresPrueba } = require('../helpers/actoresPrueba');

let db, server, base, actores, config;
const producto = {nombre:'Producto ACL',precio:100,stock:5};
before(async()=>{
    assert.equal(process.env.NODE_ENV,'test');
    config=cargarEntorno();
    db=require('../../db/connection');
    await verificarConexionPruebas(db,config);
    const {app}=require('../../server');
    server=app.listen(0,'127.0.0.1');
    await once(server,'listening');
    base='http://127.0.0.1:'+server.address().port+'/api';
});
after(async()=>{
    try{
        if(server?.listening) await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
    }finally{if(db)await db.end();}
});
beforeEach(async()=>{
    await restablecerBasePruebas(db);
    actores=await crearActoresPrueba(db,true);
});
async function request(path,{method='GET',body,actor,token,authorization}={}){
    const headers={'Content-Type':'application/json'};
    if(actor||token)headers.Authorization='Bearer '+(token??actores[actor].token);
    if(authorization!==undefined)headers.Authorization=authorization;
    const r=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    return {status:r.status,data:await r.json(),www:r.headers.get('www-authenticate')};
}
function error(r,status,codigo){
    assert.equal(r.status,status);assert.equal(r.data.error.codigo,codigo);
    if(status===401)assert.equal(r.www,'Bearer');
}
async function estado(){
    const [productos]=await db.query('SELECT id,nombre,precio,stock FROM tienda_test.productos ORDER BY id');
    const [ventas]=await db.query('SELECT id,total,usuario_id FROM tienda_test.ventas ORDER BY id');
    const [detalles]=await db.query('SELECT * FROM tienda_test.detalle_ventas ORDER BY id');
    return {productos,ventas,detalles};
}
async function comprar(actor='cliente',body={items:[{id:1,cantidad:1}]}){
    const r=await request('/compras',{method:'POST',actor,body});
    assert.equal(r.status,201);return r.data.venta;
}
async function antigua(){
    const [r]=await db.execute('INSERT INTO tienda_test.ventas (total, usuario_id) VALUES (?, NULL)',[100]);
    await db.execute('INSERT INTO tienda_test.detalle_ventas (venta_id,producto_id,nombre_producto,precio_unitario,cantidad,subtotal) VALUES (?,?,?,?,?,?)',[r.insertId,6,'Histórico',100,1,100]);
    return r.insertId;
}

test('ACL-REAL-001 catálogo público y perfil solo autenticado',async()=>{
    assert.equal((await request('/productos')).status,200);
    assert.equal((await request('/productos/1')).status,200);
    error(await request('/auth/me'),401,'AUTENTICACION_REQUERIDA');
    const r=await request('/auth/me',{actor:'cliente'});
    assert.equal(r.status,200);
    const u=actores.cliente;
    assert.deepEqual(r.data,{id:u.id,nombre:u.nombre,email:u.email,rol:'cliente'});
});
test('ACL-REAL-002 visitantes no acceden a operaciones protegidas ni cambian la BD',async()=>{
    const antes=await estado();
    for(const [path,method,body] of [
        ['/productos','POST',producto],['/productos/1','PUT',producto],['/productos/1','DELETE'],
        ['/compras','POST',{items:[{id:1,cantidad:1}]}],['/ventas','GET'],['/ventas/1','GET']
    ])error(await request(path,{method,body}),401,'AUTENTICACION_REQUERIDA');
    assert.deepEqual(await estado(),antes);
});
test('ACL-REAL-003 cliente no administra productos, aunque envíe un rol',async()=>{
    const antes=await estado();
    for(const [path,method] of [['/productos','POST'],['/productos/1','PUT'],['/productos/1','DELETE']]){
        error(await request(path,{method,actor:'cliente',body:{...producto,rol:'admin'}}),403,'ACCESO_DENEGADO');
    }
    assert.deepEqual(await estado(),antes);
});
test('ACL-REAL-004 admin realiza CRUD de productos persistido',async()=>{
    const r=await request('/productos',{method:'POST',actor:'admin',body:producto});
    assert.equal(r.status,201);const id=r.data.id;
    assert.equal((await request('/productos/'+id,{method:'PUT',actor:'admin',body:{...producto,stock:9}})).status,200);
    const [[p]]=await db.execute('SELECT stock FROM tienda_test.productos WHERE id=?',[id]);
    assert.equal(p.stock,9);
    assert.equal((await request('/productos/'+id,{method:'DELETE',actor:'admin'})).status,200);
    assert.equal((await request('/productos/'+id)).status,404);
});
test('ACL-REAL-005 admin no compra como cliente',async()=>{
    const antes=await estado();
    error(await request('/compras',{method:'POST',actor:'admin',body:{items:[{id:1,cantidad:1}]}}),403,'ACCESO_DENEGADO');
    assert.deepEqual(await estado(),antes);
});
test('ACL-REAL-006 compra persiste propietario autenticado y descarta ID manipulado',async()=>{
    const v=await comprar('cliente',{usuario_id:actores.otro.id,usuarioId:actores.admin.id,items:[{id:1,cantidad:2}]});
    const [[row]]=await db.execute('SELECT usuario_id,total FROM tienda_test.ventas WHERE id=?',[v.id]);
    assert.equal(row.usuario_id,actores.cliente.id);assert.equal(Number(row.total),50000);
    const [[p]]=await db.execute('SELECT stock FROM tienda_test.productos WHERE id=?',[1]);
    assert.equal(p.stock,8);
});
test('ACL-REAL-007 listado de ventas aislado por propietario, admin ve ambas y antigua',async()=>{
    const a=await comprar('cliente'),b=await comprar('otro'),c=await antigua();
    const cliente=await request('/ventas?usuario_id='+actores.otro.id,{actor:'cliente'});
    assert.equal(cliente.status,200);assert.deepEqual(cliente.data.map(v=>v.id),[a.id]);
    assert.equal(cliente.data[0].usuario_id,actores.cliente.id);
    const otro=await request('/ventas',{actor:'otro'});assert.deepEqual(otro.data.map(v=>v.id),[b.id]);
    const admin=await request('/ventas',{actor:'admin'});
    assert.equal(admin.status,200);
    assert.deepEqual(new Set(admin.data.map(v=>v.id)),new Set([a.id,b.id,c]));
    assert.equal(admin.data.find(v=>v.id===c).usuario_id,null);
});
test('ACL-REAL-008 detalle propio accesible, detalle ajeno/antiguo/inexistente 404 idénticos',async()=>{
    const a=await comprar('cliente'),b=await comprar('otro'),c=await antigua();
    const propio=await request('/ventas/'+a.id,{actor:'cliente'});
    assert.equal(propio.status,200);assert.equal(propio.data.usuario_id,actores.cliente.id);assert.equal(propio.data.productos.length,1);
    const ajeno=await request('/ventas/'+b.id,{actor:'cliente'});
    const historico=await request('/ventas/'+c,{actor:'cliente'});
    const inexistente=await request('/ventas/2147483647',{actor:'cliente'});
    error(ajeno,404,'VENTA_NO_ENCONTRADA');
    assert.deepEqual(ajeno,historico);assert.deepEqual(historico,inexistente);
    for(const id of [a.id,b.id,c])assert.equal((await request('/ventas/'+id,{actor:'admin'})).status,200);
});
test('ACL-REAL-009 desactivar usuario o degradar rol invalida acceso correspondiente',async()=>{
    await db.execute('UPDATE tienda_test.usuarios SET activo=0 WHERE id=?',[actores.cliente.id]);
    error(await request('/auth/me',{actor:'cliente'}),401,'AUTENTICACION_REQUERIDA');
    await db.execute("UPDATE tienda_test.usuarios SET rol='cliente' WHERE id=?",[actores.admin.id]);
    error(await request('/productos',{method:'POST',actor:'admin',body:producto}),403,'ACCESO_DENEGADO');
    const perfil=await request('/auth/me',{actor:'admin'});assert.equal(perfil.data.rol,'cliente');
});
test('ACL-REAL-010 JWT falsificado, expirado, eliminado o trasladado de entorno es rechazado',async()=>{
    const id=actores.cliente.id;
    const otraClave=emitirToken(id,{...config.jwt,clave:crypto.randomBytes(32)});
    const otroEntorno=emitirToken(id,{...config.jwt,emisor:'hw-upgrade-commerce:development'});
    const iat=Math.floor(Date.now()/1000)-901;
    const expirado=jwt.sign({sub:String(id),iat,exp:iat+900,iss:config.jwt.emisor,aud:config.jwt.audiencia},config.jwt.clave,{algorithm:'HS256',header:{typ:TIPO_TOKEN}});
    for(const token of [otraClave,otroEntorno,expirado])error(await request('/auth/me',{token}),401,'AUTENTICACION_REQUERIDA');
    await db.execute('DELETE FROM tienda_test.usuarios WHERE id=?',[id]);
    error(await request('/auth/me',{actor:'cliente'}),401,'AUTENTICACION_REQUERIDA');
});
test('ACL-REAL-011 rechazo por stock conserva inventario y no registra venta',async()=>{
    const antes=await estado();
    error(await request('/compras',{method:'POST',actor:'cliente',body:{items:[{id:3,cantidad:1}]}}),409,'STOCK_INSUFICIENTE');
    assert.deepEqual(await estado(),antes);
});
test('ACL-REAL-012 reset conserva aislamiento y elimina ventas con propietario antes de usuarios',async()=>{
    await comprar('cliente');
    const token=actores.cliente.token;
    await restablecerBasePruebas(db);
    error(await request('/auth/me',{token}),401,'AUTENTICACION_REQUERIDA');
    const [[cuentas]]=await db.query('SELECT (SELECT COUNT(*) FROM tienda_test.usuarios) AS usuarios, (SELECT COUNT(*) FROM tienda_test.ventas) AS ventas, (SELECT COUNT(*) FROM tienda_test.detalle_ventas) AS detalles, (SELECT COUNT(*) FROM tienda_test.productos) AS productos');
    assert.deepEqual(Object.values(cuentas).map(Number),[0,0,0,6]);
});
