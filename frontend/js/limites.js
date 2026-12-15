export const L = Object.freeze({NOMBRE_MINIMO:1,NOMBRE_MAXIMO:100,PRECIO_MINIMO:1,PRECIO_MAXIMO:9999999,STOCK_MINIMO:0,STOCK_MAXIMO:100000,CANTIDAD_MINIMA:1,CANTIDAD_MAXIMA:100,ID_MINIMO:1,ID_MAXIMO:2147483647,SUBTOTAL_MAXIMO:99999999,TOTAL_MAXIMO:99999999});
export const enteroEnRango = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;
export function productoValido(p) {
    return !!p && enteroEnRango(p.id,L.ID_MINIMO,L.ID_MAXIMO) && typeof p.nombre === 'string' && p.nombre.trim().length>=1 && p.nombre.trim().length<=L.NOMBRE_MAXIMO && enteroEnRango(p.precio,L.PRECIO_MINIMO,L.PRECIO_MAXIMO) && enteroEnRango(p.stock,L.STOCK_MINIMO,L.STOCK_MAXIMO);
}
export function compraMonetariaValida(items) {
    let total=0;
    return items.length>0 && items.every(p=> {
        const subtotal=p.precio*p.cantidad;
        total+=subtotal;
        return enteroEnRango(p.precio,L.PRECIO_MINIMO,L.PRECIO_MAXIMO) && enteroEnRango(p.cantidad,1,L.CANTIDAD_MAXIMA) && enteroEnRango(subtotal,1,L.SUBTOTAL_MAXIMO) && enteroEnRango(total,1,L.TOTAL_MAXIMO);
    });
}
export function recuperarCarrito(datos) {
    if (!Array.isArray(datos)) return [];
    const ids=new Set();
    return datos.filter(p=>productoValido(p) && enteroEnRango(p.cantidad,1,Number.MAX_SAFE_INTEGER) && p.stock>0 && !ids.has(p.id) && ids.add(p.id)).map(p=>({...p,cantidad:Math.min(p.cantidad,p.stock,L.CANTIDAD_MAXIMA)}));
}
