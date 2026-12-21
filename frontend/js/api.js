import { productoValido } from "./limites.js";
export const API_URL = "/api";

export function mensajeError(datos, alternativo) {
    for (const valor of [datos?.error?.mensaje, datos?.error, datos?.mensaje]) {
        if (typeof valor === "string" && valor.trim()) return valor;
    }
    return alternativo;
}
export async function leerRespuesta(respuesta) {
    if (respuesta.ok) return respuesta.json();
    try { return await respuesta.json(); } catch { return null; }
}
export async function obtenerProductos() {
    const respuesta = await fetch(`${API_URL}/productos`);
    const datos = await leerRespuesta(respuesta);
    if (!respuesta.ok) throw new Error(mensajeError(datos, "Error al obtener los productos"));
    if (!Array.isArray(datos) || !datos.every(productoValido) || new Set(datos.map(p=>p.id)).size!==datos.length) {
        throw new Error("La API devolvió un catálogo incompatible.");
    }
    return datos;
}

// La cookie HttpOnly se envía automáticamente al mismo origen. No leer ni guardar JWT en JS.
async function solicitar(ruta, { method = "GET", body, protegida = false } = {}) {
    const respuesta = await fetch(`${API_URL}${ruta}`, {
        method, credentials: "same-origin", cache: "no-store",
        ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    });
    if (protegida && [401, 403].includes(respuesta.status) && typeof window !== "undefined") {
        window.dispatchEvent(new Event("hwuc:verificar-sesion"));
    }
    return respuesta;
}

export function registrarCuenta(datos) { return solicitar("/auth/registro", { method: "POST", body: datos }); }
export function abrirSesion(datos) { return solicitar("/auth/sesion", { method: "POST", body: datos }); }
export function cerrarSesion() { return solicitar("/auth/sesion/cerrar", { method: "POST" }); }
export async function obtenerPerfil() {
    const respuesta = await solicitar("/auth/me");
    if (respuesta.status === 401) return null;
    const datos = await leerRespuesta(respuesta);
    if (!respuesta.ok) throw new Error(mensajeError(datos, "No se pudo comprobar la sesión."));
    if (!datos || !Number.isInteger(datos.id) || datos.id < 1 || typeof datos.nombre !== "string" ||
        typeof datos.email !== "string" || !["cliente", "admin"].includes(datos.rol)) {
        throw new Error("La API devolvió un perfil incompatible.");
    }
    return { id: datos.id, nombre: datos.nombre, email: datos.email, rol: datos.rol };
}
export function enviarCompra(items) {
    return solicitar("/compras", { method: "POST", body: { items }, protegida: true });
}
export function guardarProducto(producto, id = null) {
    return solicitar(id === null ? "/productos" : `/productos/${id}`, { method: id === null ? "POST" : "PUT", body: producto, protegida: true });
}
export function eliminarProducto(id) { return solicitar(`/productos/${id}`, { method: "DELETE", protegida: true }); }
export function obtenerVentas() { return solicitar("/ventas", { protegida: true }); }
export function obtenerDetalleVenta(id) { return solicitar(`/ventas/${id}`, { protegida: true }); }
