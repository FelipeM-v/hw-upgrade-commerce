const test = require('node:test');
const assert = require('node:assert/strict');
const { validarId, validarDatosProducto, validarDatosCompra } = require('../middlewares/validacion.middleware');
const { rutaNoEncontrada, gestionarErrores } = require('../middlewares/errores.middleware');

function contexto(req = {}) {
    const res = { locals: {}, headersSent: false, status(n) { this.estado = n; return this; }, json(body) { this.body = body; return this; } };
    const llamadas = [];
    return { req, res, llamadas, next: (...args) => llamadas.push(args) };
}
function rechazo(c, estado, codigo) {
    assert.equal(c.res.estado, estado);
    assert.equal(c.res.body.error.codigo, codigo);
    assert.equal(typeof c.res.body.error.mensaje, 'string');
    assert.deepEqual(c.llamadas, []);
}
for (const id of ['1','2147483647']) test(`ID válido ${id}`, () => {
    const c = contexto({params:{id}}); validarId(c.req,c.res,c.next);
    assert.equal(c.res.locals.idValidado, Number(id)); assert.deepEqual(c.llamadas,[[]]); assert.equal(c.res.body,undefined);
});
for (const id of ['051','5.1e1','0','2147483648','1\n','-1','',51,undefined]) test(`ID inválido ${JSON.stringify(id)}`, () => {
    const c = contexto({params:{id}}); validarId(c.req,c.res,c.next); rechazo(c,400,'ID_INVALIDO'); assert.equal(c.res.locals.idValidado,undefined);
});
test('producto normalizado sin modificar body', () => {
    const body = {nombre:' Mouse ',precio:19990,stock:0,extra:true}; const c=contexto({body}); validarDatosProducto(c.req,c.res,c.next);
    assert.deepEqual(c.res.locals.datosValidados,{nombre:'Mouse',precio:19990,stock:0}); assert.equal(body.nombre,' Mouse '); assert.deepEqual(c.llamadas,[[]]); assert.equal(c.res.body,undefined);
});
for (const [body,codigo] of [[undefined,'NOMBRE_INVALIDO'],[{nombre:' '},'NOMBRE_INVALIDO'],[{nombre:'X',precio:1.5,stock:0},'PRECIO_INVALIDO'],[{nombre:'X',precio:10000000,stock:0},'PRECIO_INVALIDO'],[{nombre:'X',precio:1,stock:100001},'STOCK_INVALIDO']]) test(`producto inválido ${JSON.stringify(body)}`,()=>{const c=contexto({body});validarDatosProducto(c.req,c.res,c.next);rechazo(c,400,codigo);assert.equal(c.res.locals.datosValidados,undefined);});
test('compra normalizada descarta precio',()=>{const c=contexto({body:{items:[{id:1,cantidad:100,precio:1}]}});validarDatosCompra(c.req,c.res,c.next);assert.deepEqual(c.res.locals.datosValidados,{items:[{id:1,cantidad:100}]});assert.deepEqual(c.llamadas,[[]]);});
for(const [items,codigo] of [[[],'COMPRA_INVALIDA'],[[null],'COMPRA_INVALIDA'],[[{id:'1',cantidad:1}],'ID_INVALIDO'],[[{id:1,cantidad:101}],'CANTIDAD_INVALIDA'],[[{id:1,cantidad:1},{id:1,cantidad:2}],'PRODUCTO_DUPLICADO']]) test(`compra inválida ${JSON.stringify(items)}`,()=>{const c=contexto({body:{items}});validarDatosCompra(c.req,c.res,c.next);rechazo(c,400,codigo);});
test('ruta inexistente',()=>{const c=contexto();rutaNoEncontrada(c.req,c.res);rechazo(c,404,'RUTA_NO_ENCONTRADA');});
for(const [err,status,codigo] of [[Object.assign(new SyntaxError('secreto'),{type:'entity.parse.failed',status:400}),400,'JSON_INVALIDO'],[Object.assign(new Error(),{type:'entity.too.large',status:413}),413,'CUERPO_DEMASIADO_GRANDE'],[Object.assign(new URIError(),{status:400}),400,'ID_INVALIDO'],[Object.assign(new Error(),{type:'charset.unsupported',status:415}),415,'FORMATO_NO_COMPATIBLE'],[new Error('contraseña secreta'),500,'ERROR_INTERNO'],[new SyntaxError('error de programación'),500,'ERROR_INTERNO']]) test(`error ${codigo} ${err.name}`,()=>{const c=contexto();gestionarErrores(err,c.req,c.res,c.next);rechazo(c,status,codigo);assert.ok(!JSON.stringify(c.res.body).includes('secreto'));assert.ok(!JSON.stringify(c.res.body).includes('contraseña'));});
test('cabeceras enviadas: delega error',()=>{const c=contexto();c.res.headersSent=true;const err=new Error();gestionarErrores(err,c.req,c.res,c.next);assert.deepEqual(c.llamadas,[[err]]);assert.equal(c.res.body,undefined);});
test('firma de middleware de error',()=>assert.equal(gestionarErrores.length,4));
