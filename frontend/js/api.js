import { productoValido } from "./limites.js";
export const API_URL = "http://localhost:3000/api";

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

export async function enviarCompra(items) {
    return fetch(`${API_URL}/compras`, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({items})});
}

export async function guardarProducto(producto, id = null) {
    return fetch(id === null ? `${API_URL}/productos` : `${API_URL}/productos/${id}`, {method: id === null ? "POST" : "PUT", headers: {"Content-Type": "application/json"}, body: JSON.stringify(producto)});
}

export function obtenerVentas() { return fetch(`${API_URL}/ventas`); }
export function obtenerDetalleVenta(id) { return fetch(`${API_URL}/ventas/${id}`); }
