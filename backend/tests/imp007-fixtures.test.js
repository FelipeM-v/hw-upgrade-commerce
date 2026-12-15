const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../config/limites');
const { validarProducto } = require('../validators/productos.validator');
const sql = fs.readFileSync(path.join(__dirname, '../database/seed.test.sql'), 'utf8');
const statement = sql.replace(/^--.*$/gm, '').trim();
const prefix = 'INSERT INTO tienda_test.productos (id, nombre, precio, stock) VALUES';
const expected = [
    [1,'Teclado',25000,10], [2,'Mouse',15000,1], [3,'Monitor',150000,0],
    [4,'Notebook',600000,5], [5,'Producto límite monetario',9999999,100],
    [6,'Producto precio mínimo',1,100000]
];
function rows() {
    assert.ok(statement.startsWith(prefix));
    assert.ok(statement.endsWith(';'));
    return statement.slice(prefix.length,-1).trim().split(/,\s*\n/).map(line => {
        const m = /^\s*\((\d+), '([^']+)', (\d+), (\d+)\)\s*$/.exec(line);
        assert.ok(m, 'Fila SQL inesperada');
        return {id:Number(m[1]),nombre:m[2],precio:Number(m[3]),stock:Number(m[4])};
    });
}
test('FIX-001: único INSERT calificado, sin limpieza ni otras sentencias',()=>assert.equal(rows().length,6));
test('FIX-002: valores deterministas exactos',()=>assert.deepEqual(rows().map(r=>[r.id,r.nombre,r.precio,r.stock]),expected));
test('FIX-003: identificadores únicos y válidos',()=>{const ids=rows().map(r=>r.id);assert.equal(new Set(ids).size,ids.length);assert.ok(ids.every(id=>id>=L.ID_MINIMO&&id<=L.ID_MAXIMO));});
test('FIX-004: todos los productos cumplen el validador real',()=>{for(const r of rows())assert.equal(validarProducto(r).valido,true);});
test('FIX-005: escenarios de inventario normal, último y agotado',()=>assert.deepEqual(rows().slice(0,4).map(r=>r.stock),[10,1,0,5]));
test('FIX-006: límites de precio y stock',()=>{const r=rows();assert.equal(r[4].precio,L.PRECIO_MAXIMO);assert.equal(r[5].precio,L.PRECIO_MINIMO);assert.equal(r[5].stock,L.STOCK_MAXIMO);});
test('FIX-007: compra normal y stock esperado',()=>{const [a,b]=rows();assert.equal(a.precio*2+b.precio,65000);assert.equal(a.stock-2,8);assert.equal(b.stock-1,0);});
test('FIX-008: subtotal y total excesivos con stock suficiente',()=>{const r=rows();const p=r[4];assert.ok(p.stock>=11);assert.ok(p.precio*10<=L.SUBTOTAL_MAXIMO);assert.ok(p.precio*11>L.SUBTOTAL_MAXIMO);assert.ok(p.precio*10+r[0].precio>L.TOTAL_MAXIMO);});
