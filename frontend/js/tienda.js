import { crearCatalogo } from "./productos.js";
import { crearCarrito } from "./carrito.js";

const catalogo = crearCatalogo({modo: "tienda", alCargar: productos => carrito.sincronizarCarrito(productos)});
const carrito = crearCarrito(catalogo);
document.getElementById("listaProductos").addEventListener("click", carrito.agregarDesdeEvento);
carrito.mostrarCarrito();
catalogo.cargarProductos();
