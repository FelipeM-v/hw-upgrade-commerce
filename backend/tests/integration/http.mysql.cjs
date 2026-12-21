const {test, before, after, beforeEach} = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {cargarEntorno, verificarConexionPruebas} = require('../../config/entorno');
const {restablecerBasePruebas} = require('../helpers/testDatabase');
const {crearActoresPrueba} = require('../helpers/actoresPrueba');
let db, server, base, actores;
before(async () => {
    assert.equal(process.env.NODE_ENV, 'test');
    const config = cargarEntorno();
    db = require('../../db/connection');
    await verificarConexionPruebas(db, config);
    const {app} = require('../../server');
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
    try { if (server?.listening) await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve())); }
    finally { if(db) await db.end(); }
});
beforeEach(async()=>{
    await restablecerBasePruebas(db);
    actores = await crearActoresPrueba(db);
});
async function request(path, method='GET', body) {
    // Las pruebas funcionales mantienen el actor autorizado apropiado para la operación.
    const headers = {'Content-Type':'application/json'};
    if (path.startsWith('/productos') && method !== 'GET') headers.Authorization = 'Bearer '+actores.admin.token;
    if (path.startsWith('/compras') || path.startsWith('/ventas')) headers.Authorization = 'Bearer '+actores.cliente.token;
    const response = await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
    return {status:response.status, data:await response.json()};
}
async function expect(path, method, body, status, code) {
    const r=await request(path,method,body); assert.equal(r.status,status,JSON.stringify(r.data));
    if(code) assert.equal(r.data.error?.codigo,code); return r.data;
}
const product={nombre:'Producto prueba',precio:1234,stock:3};
const buy=(...items)=>({items:items.map(([id,cantidad])=>({id,cantidad}))});
async function stock(id){const [r]=await db.execute('SELECT stock FROM tienda_test.productos WHERE id=?',[id]);return r[0].stock;}
async function counts(){const [r]=await db.query('SELECT (SELECT COUNT(*) FROM tienda_test.ventas) AS ventas, (SELECT COUNT(*) FROM tienda_test.detalle_ventas) AS detalles');return [Number(r[0].ventas),Number(r[0].detalles)];}
test('REAL-001 catálogo y normalización',async()=>{const r=await expect('/productos','GET',undefined,200);assert.equal(r.length,6);assert.equal(r.find(p=>p.id===1).precio,25000);});
test('REAL-002 producto por ID',async()=>{const r=await expect('/productos/1','GET',undefined,200);assert.equal(r.nombre,'Teclado');});
test('REAL-003 producto inexistente',()=>expect('/productos/2147483647','GET',undefined,404,'PRODUCTO_NO_ENCONTRADO'));
test('REAL-004 DEF-005 ID excesivo',()=>expect('/productos/2147483648','GET',undefined,400,'ID_INVALIDO'));
test('REAL-005 DEF-003 precio excesivo',()=>expect('/productos','POST',{...product,precio:100000000},400,'PRECIO_INVALIDO'));
test('REAL-006 DEF-004 stock excesivo',()=>expect('/productos','POST',{...product,stock:2147483648},400,'STOCK_INVALIDO'));
test('REAL-007 precio decimal',()=>expect('/productos','POST',{...product,precio:1.5},400,'PRECIO_INVALIDO'));
test('REAL-008 CRUD persistido',async()=>{const p=await expect('/productos','POST',product,201);assert.ok(p.id>0);const updated={...product,stock:8};await expect('/productos/'+p.id,'PUT',updated,200);assert.equal(await stock(p.id),8);await expect('/productos/'+p.id,'DELETE',undefined,200);await expect('/productos/'+p.id,'GET',undefined,404);});
test('REAL-009 ROB-006 PUT sin cambios',()=>expect('/productos/1','PUT',{nombre:'Teclado',precio:25000,stock:10},200));
test('REAL-010 ID no canónico',()=>expect('/productos/01','PUT',product,400,'ID_INVALIDO'));
test('REAL-011 cantidad 101',()=>expect('/compras','POST',buy([6,101]),400,'CANTIDAD_INVALIDA'));
test('REAL-012 compra exitosa persistida',async()=>{const r=await expect('/compras','POST',buy([1,2],[2,1]),201);assert.equal(r.venta.total,65000);assert.equal(await stock(1),8);assert.equal(await stock(2),0);assert.deepEqual(await counts(),[1,2]);const v=await expect('/ventas/'+r.venta.id,'GET',undefined,200);assert.equal(v.total,65000);assert.equal(v.usuario_id,actores.cliente.id);assert.equal(v.productos.length,2);});
test('REAL-013 agotado sin cambios',async()=>{await expect('/compras','POST',buy([3,1]),409,'STOCK_INSUFICIENTE');assert.deepEqual(await counts(),[0,0]);});
test('REAL-014 compra mixta rechazada sin cambios',async()=>{await expect('/compras','POST',buy([1,2],[3,1]),409,'STOCK_INSUFICIENTE');assert.equal(await stock(1),10);assert.deepEqual(await counts(),[0,0]);});
test('REAL-015 subtotal excesivo',async()=>{await expect('/compras','POST',buy([5,11]),400,'LIMITE_MONETARIO_EXCEDIDO');assert.equal(await stock(5),100);assert.deepEqual(await counts(),[0,0]);});
test('REAL-016 total excesivo',async()=>{await expect('/compras','POST',buy([5,10],[1,1]),400,'LIMITE_MONETARIO_EXCEDIDO');assert.deepEqual(await counts(),[0,0]);});
test('REAL-017 concurrencia último mouse',async()=>{const r=await Promise.all([request('/compras','POST',buy([2,1])),request('/compras','POST',buy([2,1]))]);assert.deepEqual(r.map(x=>x.status).sort(),[201,409]);assert.equal(await stock(2),0);assert.deepEqual(await counts(),[1,1]);});
test('REAL-018 historial tras eliminar producto',async()=>{const r=await expect('/compras','POST',buy([1,1]),201);await expect('/productos/1','DELETE',undefined,200);const v=await expect('/ventas/'+r.venta.id,'GET',undefined,200);assert.equal(v.productos[0].producto_id,null);assert.equal(v.productos[0].nombre_producto,'Teclado');assert.equal(v.productos[0].precio_unitario,25000);});
test('REAL-019 ventas vacías tras reset',async()=>{assert.deepEqual(await expect('/ventas','GET',undefined,200),[]);assert.deepEqual(await counts(),[0,0]);});
test('REAL-020 ruta inexistente',()=>expect('/inexistente','GET',undefined,404,'RUTA_NO_ENCONTRADA'));

// ============================================
// REG-001: Validación de nombres
// IMP-007.9.1
// ============================================

async function obtenerProductosBD() {
    const [filas] = await db.query(
        `SELECT id, nombre, precio, stock
         FROM tienda_test.productos
         ORDER BY id`
    );

    return filas;
}

const casosReg001 = [
    {
        id: 'REG-001-01',
        descripcion: 'nombre normal',
        entradas: ['Teclado gamer'],
        esperado: 'Teclado gamer',
        valido: true
    },
    {
        id: 'REG-001-02',
        descripcion: 'longitud mínima de 1',
        entradas: ['A'],
        esperado: 'A',
        valido: true
    },
    {
        id: 'REG-001-03',
        descripcion: 'longitud máxima de 100',
        entradas: ['A'.repeat(100)],
        esperado: 'A'.repeat(100),
        valido: true
    },
    {
        id: 'REG-001-04',
        descripcion: 'longitud excesiva de 101',
        entradas: ['A'.repeat(101)],
        valido: false
    },
    {
        id: 'REG-001-05',
        descripcion: 'nombre vacío',
        entradas: [''],
        valido: false
    },
    {
        id: 'REG-001-06',
        descripcion: 'nombre compuesto por espacios',
        entradas: ['   '],
        valido: false
    },
    {
        id: 'REG-001-07',
        descripcion: 'nombre nulo o numérico',
        entradas: [null, 123],
        valido: false
    },
    {
        id: 'REG-001-08',
        descripcion: 'normalización de espacios',
        entradas: ['  Mouse gamer  '],
        esperado: 'Mouse gamer',
        valido: true
    }
];


for (const caso of casosReg001) {

    test(`${caso.id} ${caso.descripcion}`, async () => {

        for (const nombre of caso.entradas) {

            const producto = {
                nombre,
                precio: 15000,
                stock: 10
            };

            if (caso.valido) {

                const esperado = {
                    ...producto,
                    nombre: caso.esperado
                };

                await comprobarProductoValido(
                    producto,
                    esperado
                );

            } else {

                await comprobarProductoInvalido(
                    producto,
                    'NOMBRE_INVALIDO'
                );

            }

        }

    });

}

// ============================================
// REG-002: Validación de precios
// IMP-007.9.2
// ============================================

const casosReg002 = [
    {
        id: 'REG-002-01',
        descripcion: 'precio normal',
        entradas: [25000],
        valido: true
    },
    {
        id: 'REG-002-02',
        descripcion: 'precio mínimo',
        entradas: [1],
        valido: true
    },
    {
        id: 'REG-002-03',
        descripcion: 'precio máximo',
        entradas: [9999999],
        valido: true
    },
    {
        id: 'REG-002-04',
        descripcion: 'precio superior al máximo',
        entradas: [10000000],
        valido: false
    },
    {
        id: 'REG-002-05',
        descripcion: 'precio cero',
        entradas: [0],
        valido: false
    },
    {
        id: 'REG-002-06',
        descripcion: 'precio negativo',
        entradas: [-1],
        valido: false
    },
    {
        id: 'REG-002-07',
        descripcion: 'precio decimal',
        entradas: [1.5],
        valido: false
    },
    {
        id: 'REG-002-08',
        descripcion: 'precio como texto',
        entradas: ['25000'],
        valido: false
    },
    {
        id: 'REG-002-09',
        descripcion: 'precio nulo',
        entradas: [null],
        valido: false
    },
    {
        id: 'REG-002-10',
        descripcion: 'precio ausente',
        entradas: [undefined],
        valido: false
    },
    {
        id: 'REG-002-11',
        descripcion: 'precio booleano',
        entradas: [true, false],
        valido: false
    },
    {
        id: 'REG-002-12',
        descripcion: 'precio como objeto o arreglo',
        entradas: [{}, []],
        valido: false
    }
];


for (const caso of casosReg002) {

    test(`${caso.id} ${caso.descripcion}`, async () => {

        for (const precio of caso.entradas) {

            const producto = {
                nombre: 'Producto prueba precio',
                precio,
                stock: 10
            };

            if (caso.valido) {

                await comprobarProductoValido(producto);

            } else {

                await comprobarProductoInvalido(
                    producto,
                    'PRECIO_INVALIDO'
                );

            }

        }

    });

}

// ============================================
// IMP-007.9.3
// Funciones genéricas de validación de productos
// ============================================

async function comprobarProductoValido(
    producto,
    esperado = producto
) {

    const productosAntes = await obtenerProductosBD();

    const respuesta = await expect(
        '/productos',
        'POST',
        producto,
        201
    );

    assert.ok(Number.isInteger(respuesta.id));
    assert.ok(respuesta.id > 0);

    assert.equal(respuesta.nombre, esperado.nombre);
    assert.equal(respuesta.precio, esperado.precio);
    assert.equal(respuesta.stock, esperado.stock);

    const productosDespues = await obtenerProductosBD();

    assert.equal(
        productosDespues.length,
        productosAntes.length + 1
    );

    const almacenado = productosDespues.find(
        p => p.id === respuesta.id
    );

    assert.ok(almacenado);

    assert.equal(almacenado.nombre, esperado.nombre);
    assert.equal(Number(almacenado.precio), esperado.precio);
    assert.equal(almacenado.stock, esperado.stock);

    assert.deepEqual(
        productosDespues.filter(p => p.id !== respuesta.id),
        productosAntes
    );
}

async function comprobarProductoInvalido(
    producto,
    codigoError
) {

    const productosAntes = await obtenerProductosBD();

    await expect(
        '/productos',
        'POST',
        producto,
        400,
        codigoError
    );

    const productosDespues = await obtenerProductosBD();

    assert.deepEqual(
        productosDespues,
        productosAntes
    );
}

// ============================================
// REG-003: Validación de stock
// IMP-007.9.3
// ============================================

const casosReg003 = [
    {
        id: 'REG-003-01',
        descripcion: 'stock normal',
        entradas: [25],
        valido: true
    },
    {
        id: 'REG-003-02',
        descripcion: 'stock mínimo',
        entradas: [0],
        valido: true
    },
    {
        id: 'REG-003-03',
        descripcion: 'stock máximo',
        entradas: [100000],
        valido: true
    },
    {
        id: 'REG-003-04',
        descripcion: 'stock superior al máximo',
        entradas: [100001],
        valido: false
    },
    {
        id: 'REG-003-05',
        descripcion: 'stock negativo',
        entradas: [-1],
        valido: false
    },
    {
        id: 'REG-003-06',
        descripcion: 'stock decimal',
        entradas: [1.5],
        valido: false
    },
    {
        id: 'REG-003-07',
        descripcion: 'stock como texto',
        entradas: ['25'],
        valido: false
    },
    {
        id: 'REG-003-08',
        descripcion: 'stock nulo o ausente',
        entradas: [null, undefined],
        valido: false
    },
    {
        id: 'REG-003-09',
        descripcion: 'stock booleano',
        entradas: [true, false],
        valido: false
    },
    {
        id: 'REG-003-10',
        descripcion: 'stock como objeto o arreglo',
        entradas: [{}, []],
        valido: false
    }
];

for (const caso of casosReg003) {

    test(`${caso.id} ${caso.descripcion}`, async () => {

        for (const stock of caso.entradas) {

            const producto = {
                nombre: 'Producto prueba stock',
                precio: 15000,
                stock
            };

            if (caso.valido) {

                await comprobarProductoValido(producto);

            } else {

                await comprobarProductoInvalido(
                    producto,
                    'STOCK_INVALIDO'
                );

            }

        }

    });

}

// ============================================
// REG-004: Validación de identificadores
// IMP-007.9.4
// ============================================

async function obtenerEstadoBD() {

    const productos = await obtenerProductosBD();

    const [ventas] = await db.query(
        `SELECT *
         FROM tienda_test.ventas
         ORDER BY id`
    );

    const [detalles] = await db.query(
        `SELECT *
         FROM tienda_test.detalle_ventas
         ORDER BY id`
    );

    return {
        productos,
        ventas,
        detalles
    };
}

async function comprobarRechazoSinCambios(
    ruta,
    metodo,
    cuerpo,
    estado,
    codigoError
) {

    const estadoAntes = await obtenerEstadoBD();

    await expect(
        ruta,
        metodo,
        cuerpo,
        estado,
        codigoError
    );

    const estadoDespues = await obtenerEstadoBD();

    assert.deepEqual(
        estadoDespues,
        estadoAntes
    );
}

test('REG-004-01 identificadores existentes', async () => {

    const producto = await expect(
        '/productos/1',
        'GET',
        undefined,
        200
    );

    assert.equal(producto.id, 1);
    assert.equal(producto.nombre, 'Teclado');
    assert.equal(producto.precio, 25000);
    assert.equal(producto.stock, 10);

    const compra = await expect(
        '/compras',
        'POST',
        buy([1, 1]),
        201
    );

    const ventaId = compra.venta.id;

    assert.ok(Number.isInteger(ventaId));
    assert.ok(ventaId > 0);

    const venta = await expect(
        `/ventas/${ventaId}`,
        'GET',
        undefined,
        200
    );

    assert.equal(venta.id, ventaId);
    assert.equal(venta.total, 25000);

});

const casosReg004Url = [
    {
        id: 'REG-004-02',
        descripcion: 'ID válido inexistente',
        entradas: ['999999'],
        estado: 404
    },
    {
        id: 'REG-004-03',
        descripcion: 'ID máximo inexistente',
        entradas: ['2147483647'],
        estado: 404
    },
    {
        id: 'REG-004-04',
        descripcion: 'ID superior al máximo',
        entradas: ['2147483648'],
        estado: 400
    },
    {
        id: 'REG-004-05',
        descripcion: 'ID cero',
        entradas: ['0'],
        estado: 400
    },
    {
        id: 'REG-004-06',
        descripcion: 'ID negativo',
        entradas: ['-1'],
        estado: 400
    },
    {
        id: 'REG-004-07',
        descripcion: 'ID decimal',
        entradas: ['1.5', '1.0'],
        estado: 400
    },
    {
        id: 'REG-004-08',
        descripcion: 'ID con ceros iniciales',
        entradas: ['01', '001'],
        estado: 400
    },
    {
        id: 'REG-004-09',
        descripcion: 'ID con formato no canónico',
        entradas: ['+1', '1e0', '0x1'],
        estado: 400
    },
    {
        id: 'REG-004-10',
        descripcion: 'ID con texto o espacios',
        entradas: ['abc', ' 1', '1 '],
        estado: 400
    }
];

const operacionesReg004 = [
    {
        ruta: '/productos',
        metodo: 'GET',
        cuerpo: undefined,
        codigo404: 'PRODUCTO_NO_ENCONTRADO'
    },
    {
        ruta: '/productos',
        metodo: 'PUT',
        cuerpo: {
            nombre: 'Producto actualizado',
            precio: 15000,
            stock: 10
        },
        codigo404: 'PRODUCTO_NO_ENCONTRADO'
    },
    {
        ruta: '/productos',
        metodo: 'DELETE',
        cuerpo: undefined,
        codigo404: 'PRODUCTO_NO_ENCONTRADO'
    },
    {
        ruta: '/ventas',
        metodo: 'GET',
        cuerpo: undefined,
        codigo404: 'VENTA_NO_ENCONTRADA'
    }
];

for (const caso of casosReg004Url) {

    test(`${caso.id} ${caso.descripcion}`, async () => {

        for (const entrada of caso.entradas) {

            for (const operacion of operacionesReg004) {

                const idCodificado =
                    encodeURIComponent(entrada);

                const ruta =
                    `${operacion.ruta}/${idCodificado}`;

                const codigoError = caso.estado === 400
                    ? 'ID_INVALIDO'
                    : operacion.codigo404;

                await comprobarRechazoSinCambios(
                    ruta,
                    operacion.metodo,
                    operacion.cuerpo,
                    caso.estado,
                    codigoError
                );

            }

        }

    });

}

test('REG-004-11 ID numérico válido en compra', async () => {

    const estadoAntes = await obtenerEstadoBD();

    const respuesta = await expect(
        '/compras',
        'POST',
        buy([1, 1]),
        201
    );

    assert.ok(Number.isInteger(respuesta.venta.id));
    assert.ok(respuesta.venta.id > 0);

    assert.equal(respuesta.venta.total, 25000);
    assert.equal(respuesta.venta.productos.length, 1);
    assert.equal(respuesta.venta.productos[0].id, 1);
    assert.equal(respuesta.venta.productos[0].cantidad, 1);

    const estadoDespues = await obtenerEstadoBD();

    assert.equal(
        estadoDespues.ventas.length,
        estadoAntes.ventas.length + 1
    );

    assert.equal(
        estadoDespues.detalles.length,
        estadoAntes.detalles.length + 1
    );

    const ventaAlmacenada = estadoDespues.ventas.find(
        v => v.id === respuesta.venta.id
    );

    assert.ok(ventaAlmacenada);
    assert.equal(Number(ventaAlmacenada.total), 25000);

    const detalle = estadoDespues.detalles.find(
        d => d.venta_id === respuesta.venta.id
    );

    assert.ok(detalle);
    assert.equal(detalle.producto_id, 1);
    assert.equal(detalle.cantidad, 1);

    assert.equal(await stock(1), 9);

});

const casosReg004Json = [
    {
        id: 'REG-004-12',
        descripcion: 'ID fuera del rango en compra',
        entradas: [0, -1, 2147483648],
        estado: 400,
        codigo: 'ID_INVALIDO'
    },
    {
        id: 'REG-004-13',
        descripcion: 'tipo o formato de ID inválido',
        entradas: [
            '1',
            null,
            undefined,
            true,
            false,
            1.5,
            {},
            []
        ],
        estado: 400,
        codigo: 'ID_INVALIDO'
    },
    {
        id: 'REG-004-14',
        descripcion: 'ID inexistente en compra',
        entradas: [2147483647],
        estado: 404,
        codigo: 'PRODUCTO_NO_ENCONTRADO'
    }
];

for (const caso of casosReg004Json) {

    test(`${caso.id} ${caso.descripcion}`, async () => {

        for (const id of caso.entradas) {

            await comprobarRechazoSinCambios(
                '/compras',
                'POST',
                buy([id, 1]),
                caso.estado,
                caso.codigo
            );

        }

    });

}

// ============================================
// REG-005: Validación de cantidades
// IMP-007.9.5
// ============================================

async function comprobarCompraValida(
    productoId,
    cantidad,
    precioEsperado,
    stockInicialEsperado
) {

    const estadoAntes = await obtenerEstadoBD();

    const productoAntes = estadoAntes.productos.find(
        p => p.id === productoId
    );

    assert.ok(productoAntes);

    assert.equal(
        productoAntes.stock,
        stockInicialEsperado
    );

    assert.equal(
        Number(productoAntes.precio),
        precioEsperado
    );

    const totalEsperado = precioEsperado * cantidad;

    const respuesta = await expect(
        '/compras',
        'POST',
        buy([productoId, cantidad]),
        201
    );

    const venta = respuesta.venta;

    assert.ok(Number.isInteger(venta.id));
    assert.ok(venta.id > 0);

    assert.equal(venta.total, totalEsperado);
    assert.equal(venta.productos.length, 1);

    const item = venta.productos[0];

    assert.equal(item.id, productoId);
    assert.equal(item.nombre, productoAntes.nombre);
    assert.equal(item.precio, precioEsperado);
    assert.equal(item.cantidad, cantidad);
    assert.equal(item.subtotal, totalEsperado);

    const estadoDespues = await obtenerEstadoBD();

    // Verificar el inventario completo.

    const productosEsperados = estadoAntes.productos.map(
        producto => producto.id === productoId
            ? {
                ...producto,
                stock: stockInicialEsperado - cantidad
            }
            : producto
    );

    assert.deepEqual(
        estadoDespues.productos,
        productosEsperados
    );

    // Verificar la venta almacenada.

    assert.equal(
        estadoDespues.ventas.length,
        estadoAntes.ventas.length + 1
    );

    const ventaAlmacenada = estadoDespues.ventas.find(
        v => v.id === venta.id
    );

    assert.ok(ventaAlmacenada);

    assert.equal(
        Number(ventaAlmacenada.total),
        totalEsperado
    );

    assert.deepEqual(
        estadoDespues.ventas.filter(
            v => v.id !== venta.id
        ),
        estadoAntes.ventas
    );

    // Verificar el detalle de la venta.

    assert.equal(
        estadoDespues.detalles.length,
        estadoAntes.detalles.length + 1
    );

    const detalle = estadoDespues.detalles.find(
        d => d.venta_id === venta.id
    );

    assert.ok(detalle);

    assert.equal(detalle.producto_id, productoId);

    assert.equal(
        detalle.nombre_producto,
        productoAntes.nombre
    );

    assert.equal(
        Number(detalle.precio_unitario),
        precioEsperado
    );

    assert.equal(detalle.cantidad, cantidad);

    assert.equal(
        Number(detalle.subtotal),
        totalEsperado
    );

    assert.deepEqual(
        estadoDespues.detalles.filter(
            d => d.id !== detalle.id
        ),
        estadoAntes.detalles
    );

}

const casosReg005Validos = [
    {
        id: 'REG-005-01',
        descripcion: 'cantidad normal',
        productoId: 1,
        cantidad: 3,
        precio: 25000,
        stockInicial: 10
    },
    {
        id: 'REG-005-02',
        descripcion: 'cantidad mínima',
        productoId: 1,
        cantidad: 1,
        precio: 25000,
        stockInicial: 10
    },
    {
        id: 'REG-005-03',
        descripcion: 'cantidad máxima',
        productoId: 6,
        cantidad: 100,
        precio: 1,
        stockInicial: 100000
    }
];

for (const caso of casosReg005Validos) {

    test(`${caso.id} ${caso.descripcion}`, async () => {

        await comprobarCompraValida(
            caso.productoId,
            caso.cantidad,
            caso.precio,
            caso.stockInicial
        );

    });

}

const casosReg005Invalidos = [
    {
        id: 'REG-005-04',
        descripcion: 'cantidad superior al máximo',
        entradas: [101],
        estado: 400,
        codigo: 'CANTIDAD_INVALIDA'
    },
    {
        id: 'REG-005-05',
        descripcion: 'cantidad cero',
        entradas: [0],
        estado: 400,
        codigo: 'CANTIDAD_INVALIDA'
    },
    {
        id: 'REG-005-06',
        descripcion: 'cantidad negativa',
        entradas: [-1],
        estado: 400,
        codigo: 'CANTIDAD_INVALIDA'
    },
    {
        id: 'REG-005-07',
        descripcion: 'cantidad decimal',
        entradas: [1.5],
        estado: 400,
        codigo: 'CANTIDAD_INVALIDA'
    },
    {
        id: 'REG-005-08',
        descripcion: 'cantidad como texto',
        entradas: ['3'],
        estado: 400,
        codigo: 'CANTIDAD_INVALIDA'
    },
    {
        id: 'REG-005-09',
        descripcion: 'tipo de cantidad inválido',
        entradas: [
            null,
            undefined,
            true,
            false,
            {},
            []
        ],
        estado: 400,
        codigo: 'CANTIDAD_INVALIDA'
    },
    {
        id: 'REG-005-10',
        descripcion: 'cantidad válida con stock insuficiente',
        entradas: [11, 100],
        estado: 409,
        codigo: 'STOCK_INSUFICIENTE'
    }
];

for (const caso of casosReg005Invalidos) {

    test(`${caso.id} ${caso.descripcion}`, async () => {

        for (const cantidad of caso.entradas) {

            await comprobarRechazoSinCambios(
                '/compras',
                'POST',
                buy([1, cantidad]),
                caso.estado,
                caso.codigo
            );

        }

    });

}



// REG-006: límites monetarios (IMP-007.9.6)
// Los fixtures se restablecen antes de cada test.
async function comprobarTotalMonetario(items, totalEsperado) {
    const antes = await obtenerEstadoBD();
    const respuesta = await expect('/compras', 'POST', buy(...items), 201);
    const venta = respuesta.venta;
    assert.ok(Number.isSafeInteger(venta.id) && venta.id > 0);
    assert.equal(venta.total, totalEsperado);
    assert.equal(venta.productos.length, items.length);
    const despues = await obtenerEstadoBD();
    assert.deepEqual(despues.productos, antes.productos.map(p => {
        const item = items.find(([id]) => id === p.id);
        return item ? {...p, stock: p.stock - item[1]} : p;
    }));
    const almacenada = despues.ventas.find(v => v.id === venta.id);
    assert.ok(almacenada);
    assert.equal(Number(almacenada.total), totalEsperado);
    assert.deepEqual(despues.ventas.filter(v => v.id !== venta.id), antes.ventas);
    const detalles = despues.detalles.filter(d => d.venta_id === venta.id);
    assert.equal(detalles.length, items.length);
    assert.deepEqual(despues.detalles.filter(d => d.venta_id !== venta.id), antes.detalles);
    for (const [id, cantidad] of items) {
        const p = antes.productos.find(p => p.id === id);
        const precio = Number(p.precio);
        const subtotal = precio * cantidad;
        const item = venta.productos.find(i => i.id === id);
        assert.deepEqual(item, {id, nombre: p.nombre, precio, cantidad, subtotal});
        const detalle = detalles.find(d => d.producto_id === id);
        assert.ok(detalle);
        assert.equal(detalle.nombre_producto, p.nombre);
        assert.equal(Number(detalle.precio_unitario), precio);
        assert.equal(detalle.cantidad, cantidad);
        assert.equal(Number(detalle.subtotal), subtotal);
    }
}

test('REG-006-01 importe mínimo', () => comprobarCompraValida(6, 1, 1, 100000));
test('REG-006-02 subtotal cercano al máximo', () => comprobarCompraValida(5, 10, 9999999, 100));
test('REG-006-03 subtotal superior al máximo', () => comprobarRechazoSinCambios('/compras', 'POST', buy([5, 11]), 400, 'LIMITE_MONETARIO_EXCEDIDO'));
test('REG-006-04 total de múltiples productos', () => comprobarTotalMonetario([[1, 2], [2, 1]], 65000));
test('REG-006-05 total exactamente máximo', () => comprobarTotalMonetario([[5, 10], [6, 9]], 99999999));
test('REG-006-06 total un peso superior al máximo', () => comprobarRechazoSinCambios('/compras', 'POST', buy([5, 10], [6, 10]), 400, 'LIMITE_MONETARIO_EXCEDIDO'));
test('REG-006-07 total superior al máximo en orden inverso', () => comprobarRechazoSinCambios('/compras', 'POST', buy([6, 10], [5, 10]), 400, 'LIMITE_MONETARIO_EXCEDIDO'));
test('REG-006-08 total un peso inferior al máximo', () => comprobarTotalMonetario([[5, 10], [6, 8]], 99999998));
