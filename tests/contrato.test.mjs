import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as api from '../frontend/js/api.js';
import { L } from '../frontend/js/limites.js';
const require = createRequire(import.meta.url);
const base = '../backend/';
const dbPath = require.resolve(base+'db/connection.js');
const db = {};
require.cache[dbPath] = {id:dbPath, filename:dbPath, loaded:true, exports:db};
const limits = require(base+'config/limites.js');
const m = require(base+'middlewares/validacion.middleware.js');
const p = require(base+'controllers/productos.controller.js');
const v = require(base+'controllers/ventas.controller.js');
const {procesarCompra} = require(base+'controllers/compras.controller.js');
// Transporte simulado de contratos de negocio: inyecta un principal autorizado.
// La autorización de las rutas reales se comprueba en sus suites HTTP dedicadas.
async function transport(url, options={}) {
  const u = new URL(url, 'http://localhost:3000'); const method=options.method ?? 'GET';
  assert.equal(u.origin,'http://localhost:3000');
  const [,prefix,resource,id] = u.pathname.split('/'); assert.equal(prefix,'api');
  const req={params:{id},body:options.body ? JSON.parse(options.body):undefined};
  const usuario={id:42,rol:resource==='compras'?'cliente':'admin'};
  const res={locals:{usuario},statusCode:200,status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};
  const routes={ 'GET productos':[p.obtenerProductos], 'POST productos':[m.validarDatosProducto,p.crearProducto], 'PUT productos':[m.validarId,m.validarDatosProducto,p.actualizarProducto], 'POST compras':[m.validarDatosCompra,procesarCompra], 'GET ventas':[m.validarId,v.obtenerVentaPorId] };
  const chain=routes[`${method} ${resource}`]; assert.ok(chain,'Ruta simulada desconocida');
  async function run(i){if(i===chain.length)return;let pending;await chain[i](req,res,e=>{if(e)throw e;pending=run(i+1);return pending;});await pending;}
  await run(0); assert.notEqual(res.body,undefined); return Response.json(res.body,{status:res.statusCode});
}
function scenario(name,fn){test(name,async()=>{const old=globalThis.fetch;globalThis.fetch=transport;db.query=async()=>{throw Error('SQL inesperado');};db.getConnection=async()=>{throw Error('Conexión inesperada');};try{await fn();}finally{globalThis.fetch=old;}});}
const product={nombre:'Mouse',precio:100,stock:5};
async function error(response,code){assert.equal(response.status,400);const body=await api.leerRespuesta(response);assert.equal(body.error.codigo,code);assert.equal(api.mensajeError(body,'alternativo'),body.error.mensaje);}
scenario('INT-001 constantes idénticas',()=>assert.deepEqual(L,limits));
scenario('INT-002 catálogo normalizado',async()=>{db.query=async sql=>{assert.match(sql,/SELECT .*productos/);return [[{id:1,...product,precio:'100.00'}]];};assert.deepEqual(await api.obtenerProductos(),[{id:1,...product}]);});
scenario('INT-003 nombre normalizado',async()=>{db.query=async(sql,args)=>{assert.match(sql,/INSERT INTO productos/);assert.deepEqual(args,['Mouse',100,5]);return [{insertId:2}];};const r=await api.guardarProducto({...product,nombre:'  Mouse  '});assert.equal(r.status,201);assert.deepEqual(await api.leerRespuesta(r),{id:2,...product});});
scenario('INT-004 precio decimal',async()=>error(await api.guardarProducto({...product,precio:1.5}),'PRECIO_INVALIDO'));
scenario('INT-005 precio excesivo',async()=>error(await api.guardarProducto({...product,precio:L.PRECIO_MAXIMO+1}),'PRECIO_INVALIDO'));
scenario('INT-006 stock excesivo',async()=>error(await api.guardarProducto({...product,stock:L.STOCK_MAXIMO+1}),'STOCK_INVALIDO'));
scenario('INT-007 ID no canónico',async()=>error(await api.guardarProducto(product,'01'),'ID_INVALIDO'));
scenario('INT-008 cantidad 101',async()=>error(await api.enviarCompra([{id:1,cantidad:101}]),'CANTIDAD_INVALIDA'));
scenario('INT-009 compra válida',async()=>{const calls=[];db.getConnection=async()=>({beginTransaction:async()=>calls.push('begin'),commit:async()=>calls.push('commit'),rollback:async()=>calls.push('rollback'),release:()=>calls.push('release'),execute:async(sql,args)=>{if(sql.includes('FOR UPDATE')){assert.deepEqual(args,[1]);calls.push('lock');return [[{id:1,...product,precio:'100.00'}]];}if(sql.includes('INSERT INTO ventas')){assert.deepEqual(args,[200,42]);calls.push('venta');return [{insertId:7}];}if(sql.includes('UPDATE productos')){assert.deepEqual(args,[2,1,2]);calls.push('stock');return [{affectedRows:1}];}if(sql.includes('INSERT INTO detalle_ventas')){assert.deepEqual(args,[7,1,'Mouse',100,2,200]);calls.push('detalle');return [{affectedRows:1}];}throw Error('SQL inesperado');}});const r=await api.enviarCompra([{id:1,cantidad:2}]);assert.equal(r.status,201);assert.deepEqual((await api.leerRespuesta(r)).venta,{id:7,total:200,productos:[{id:1,nombre:'Mouse',precio:100,cantidad:2,subtotal:200}]});assert.deepEqual(calls,['begin','lock','venta','stock','detalle','commit','release']);});
scenario('INT-010 detalle histórico',async()=>{db.query=async(sql,args)=>{assert.deepEqual(args,[7]);return sql.includes('detalle_ventas')?[[{producto_id:null,nombre_producto:'Mouse',precio_unitario:'100.00',cantidad:2,subtotal:'200.00'}]]:[[{id:7,total:'200.00',usuario_id:null}]];};const r=await api.obtenerDetalleVenta(7);assert.equal(r.status,200);assert.deepEqual(await api.leerRespuesta(r),{id:7,total:200,usuario_id:null,productos:[{producto_id:null,nombre_producto:'Mouse',precio_unitario:100,cantidad:2,subtotal:200}]});});
