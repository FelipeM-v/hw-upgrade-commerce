import { crearCatalogo } from "./productos.js";
import { crearCarrito } from "./carrito.js";

import { iniciarSesionUI } from "./sesion.js";

const sesion = await iniciarSesionUI();
const catalogo = crearCatalogo({modo: "tienda", alCargar: productos => carrito.sincronizarCarrito(productos)});
const carrito = crearCarrito(catalogo, () => sesion.usuario);
document.getElementById("listaProductos").addEventListener("click", carrito.agregarDesdeEvento);
carrito.mostrarCarrito();
catalogo.cargarProductos();
