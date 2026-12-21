import { formatoPrecio, esProductoDisponible } from "./utils.js";
import { obtenerProductos } from "./api.js";

function crearTarjetaProducto(producto, modo) {

    // Crear el contenedor principal de la tarjeta.
    const tarjeta = document.createElement("div");
    tarjeta.classList.add("producto");

    // ========================================
    // NOMBRE DEL PRODUCTO
    // ========================================

    const nombre = document.createElement("h3");
    nombre.textContent = producto.nombre;

    // ========================================
    // PRECIO DEL PRODUCTO
    // ========================================

    const precio = document.createElement("p");
    precio.classList.add("precio");
    precio.textContent = `Precio: ${formatoPrecio(producto.precio)}`;

    // ========================================
    // STOCK DEL PRODUCTO
    // ========================================

    const stock = document.createElement("p");
    stock.classList.add("stock");
    stock.textContent = `Stock: ${producto.stock}`;

    // ========================================
    // ESTADO DEL PRODUCTO
    // ========================================

    const estado = document.createElement("p");

    if (esProductoDisponible(producto)) {

        estado.textContent = "Producto disponible";
        estado.classList.add("disponible");

    } else {

        estado.textContent = "Producto sin stock";
        estado.classList.add("agotado");

    }

    // ========================================
    // BOTÓN AGREGAR AL CARRITO
    // ========================================

    const botonAgregar = document.createElement("button");

    botonAgregar.type = "button";

    if (esProductoDisponible(producto)) {

        botonAgregar.textContent = "Agregar al carrito";
        botonAgregar.dataset.id = producto.id;

    } else {

        botonAgregar.textContent = "Sin stock";
        botonAgregar.disabled = true;

    }

    // ========================================
    // BOTÓN EDITAR
    // ========================================

    const botonEditar = document.createElement("button");

    botonEditar.type = "button";
    botonEditar.textContent = "Editar";
    botonEditar.classList.add("btnEditar");
    botonEditar.dataset.accion = "editar";
    botonEditar.dataset.id = producto.id;

    // ========================================
    // AGREGAR ELEMENTOS A LA TARJETA
    // ========================================

    tarjeta.append(
        nombre,
        precio,
        stock,
        estado,
        modo === "admin" ? botonEditar : botonAgregar
    );

    if (modo === "admin") {
        const eliminar = document.createElement("button");
        eliminar.type = "button";
        eliminar.dataset.accion = "eliminar";
        eliminar.dataset.id = producto.id;
        eliminar.textContent = "Eliminar";
        tarjeta.append(eliminar);
    }
    // Devolver la tarjeta completa.
    return tarjeta;
}

export function crearCatalogo({modo, alCargar = () => {}}) {
    let productos = [];
    let soloDisponiblesActivo = false;
    let errorCarga = false;
const listaProductos =
    document.getElementById("listaProductos");

const btnDisponibles =
    document.getElementById("btnDisponibles");

const btnTodos =
    document.getElementById("btnTodos");

const busqueda =
    document.getElementById("busqueda");

function mostrarProductos(lista) {

    const tarjetas = lista.map(producto => crearTarjetaProducto(producto, modo));

    listaProductos.replaceChildren(...tarjetas);
}

function actualizarProductos() {
    if (errorCarga) return;
    let lista = productos;

    if (soloDisponiblesActivo) {
        lista = lista.filter(esProductoDisponible);
    }

    const textoBusqueda = busqueda.value.trim().toLowerCase();

    lista = lista.filter(producto =>
        producto.nombre
            .toLowerCase()
            .includes(textoBusqueda)
    );

    if (lista.length === 0) {

        const mensaje = document.createElement("p");

        mensaje.textContent = "No se encontraron productos";

        listaProductos.replaceChildren(mensaje);

        return;
    }

    mostrarProductos(lista);
}
function actualizarFiltrosVisuales() {
    btnDisponibles.classList.toggle("activo", soloDisponiblesActivo);
    btnDisponibles.setAttribute("aria-pressed", soloDisponiblesActivo);

    btnTodos.classList.toggle("activo", !soloDisponiblesActivo);
    btnTodos.setAttribute("aria-pressed", !soloDisponiblesActivo);
}

    async function cargarProductos() {
        try {
            productos = await obtenerProductos();
            errorCarga = false;
            alCargar(productos);
            actualizarProductos();
        } catch (error) {
            errorCarga = true;
            console.error("Error al cargar los productos:", error);
            const mensaje = document.createElement("p");
            mensaje.textContent = error.message || "No se pudieron cargar los productos.";
            listaProductos.replaceChildren(mensaje);
        }
    }
btnDisponibles.addEventListener("click", () => {
    soloDisponiblesActivo = true;
    busqueda.value = "";
    actualizarFiltrosVisuales();
    actualizarProductos();
});


// ========================================
// MOSTRAR TODOS LOS PRODUCTOS
// ========================================

btnTodos.addEventListener("click", () => {
    soloDisponiblesActivo = false;
    busqueda.value = "";
    actualizarFiltrosVisuales();
    actualizarProductos();
});


// ========================================
// BUSCAR PRODUCTOS
// ========================================

busqueda.addEventListener("input", () => {
    actualizarProductos();

    });
    actualizarFiltrosVisuales();
    return { cargarProductos, buscarProducto: id => productos.find(p => p.id === id) };
}
