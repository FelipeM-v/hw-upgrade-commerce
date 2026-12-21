const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const entorno = require('../config/entorno');
const {leerFixtures, restablecerBasePruebas} = require('./helpers/testDatabase');
const seed = fs.readFileSync(path.join(__dirname,'../database/seed.test.sql'),'utf8');
function escenario(t, {modo='test', base='tienda_test', cuenta='storeapi_test@localhost', falla, rollbackFalla=false, configFalla=false}={}) {
    const anterior = process.env.NODE_ENV;
    process.env.NODE_ENV = modo;
    t.after(()=>{if(anterior===undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV=anterior;});
    t.mock.method(entorno,'cargarEntorno',()=>{if(configFalla) throw Error('config'); return {modo:'test'};});
    const eventos=[]; const filas=[];
    function paso(nombre){eventos.push(nombre); if(falla===nombre || (rollbackFalla && nombre==='rollback')) throw Error(nombre);}
    const conexion={query:async sql=>{if(sql.startsWith('SELECT')){paso('identidad');return [[{base,cuenta}]];} paso(sql);},beginTransaction:async()=>paso('begin'),execute:async(sql,fila)=>{assert.equal(sql,'INSERT INTO tienda_test.productos (id, nombre, precio, stock) VALUES (?, ?, ?, ?)');paso('insert');filas.push(fila);},commit:async()=>paso('commit'),rollback:async()=>paso('rollback'),release:()=>paso('release'),destroy:()=>paso('destroy')};
    return {eventos,filas,pool:{getConnection:async()=>{paso('get');return conexion;}}};
}
const deletes=['detalle_ventas','ventas','usuarios','productos'].map(t=>'DELETE FROM tienda_test.'+t);
test('RESET-001 orden, parámetros y commit',async t=>{const s=escenario(t);assert.deepEqual(await restablecerBasePruebas(s.pool),{productos:6});assert.deepEqual(s.eventos,['get','identidad','begin',...deletes,...Array(6).fill('insert'),'commit','release']);assert.deepEqual(s.filas,leerFixtures(seed));});
for(const [id,opts,esperado] of [['002',{modo:'development'},[]],['003',{configFalla:true},[]],['004',{base:'tienda'},['get','identidad','release']],['005',{cuenta:'root@localhost'},['get','identidad','release']],['006',{falla:'get'},['get']],['007',{falla:'identidad'},['get','identidad','release']],['008',{falla:'begin'},['get','identidad','begin','rollback','release']],['009',{falla:deletes[1]},['get','identidad','begin',...deletes.slice(0,2),'rollback','release']],['010',{falla:'insert'},['get','identidad','begin',...deletes,'insert','rollback','release']],['011',{falla:'commit'},['get','identidad','begin',...deletes,...Array(6).fill('insert'),'commit','rollback','destroy']],['012',{falla:'insert',rollbackFalla:true},['get','identidad','begin',...deletes,'insert','rollback','destroy']]]){
 test('RESET-'+id+' rechaza y protege conexión',async t=>{const s=escenario(t,opts);await assert.rejects(restablecerBasePruebas(s.pool),opts.rollbackFalla?AggregateError:Error);assert.deepEqual(s.eventos,esperado);});
}
test('RESET-013 rechaza SQL adicional',()=>assert.throws(()=>leerFixtures(seed+'\nDELETE FROM tienda.productos;')));
test('RESET-014 rechaza IDs duplicados',()=>assert.throws(()=>leerFixtures(seed.replace("(2, 'Mouse'","(1, 'Mouse'"))));
test('RESET-015 rechaza precio inválido',()=>assert.throws(()=>leerFixtures(seed.replace('25000, 10','0, 10'))));

test('RESET-016 error al eliminar usuarios revierte el reset', async t => {
    const s = escenario(t, { falla: 'DELETE FROM tienda_test.usuarios' });
    await assert.rejects(restablecerBasePruebas(s.pool), /usuarios/);
    assert.deepEqual(s.eventos, ['get', 'identidad', 'begin', ...deletes.slice(0, 3), 'rollback', 'release']);
});
