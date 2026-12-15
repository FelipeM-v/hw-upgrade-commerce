import { L, enteroEnRango } from "./limites.js";
import { crearCatalogo } from "./productos.js";
import { formatoPrecio, mostrarNotificacion as notificar } from "./utils.js";
import { guardarProducto, obtenerVentas, obtenerDetalleVenta, mensajeError, leerRespuesta } from "./api.js";

let productoEditandoId = null;
const listaProductos =
    document.getElementById("listaProductos");
const formProducto =
    document.getElementById("formProducto");

const nombreProducto =
    document.getElementById("nombreProducto");

const precioProducto =
    document.getElementById("precioProducto");

const stockProducto =
    document.getElementById("stockProducto");

const mensajeFormulario =
    document.getElementById("mensajeFormulario");

const btnCancelarEdicion =
    document.getElementById("btnCancelarEdicion");

const btnActualizarVentas =
    document.getElementById("btnActualizarVentas");

const mensajeHistorial =
    document.getElementById("mensajeHistorial");

const listaVentas =
    document.getElementById("listaVentas");

const detalleVenta =
    document.getElementById("detalleVenta");

const mensajesAdmin = document.getElementById("mensajesAdmin");
const mostrarNotificacion = (mensaje, tipo) => notificar(mensajesAdmin, mensaje, tipo);
const { cargarProductos, buscarProducto } = crearCatalogo({modo: "admin"});
listaProductos.addEventListener("click", (event) => {

    // ========================================
    // IDENTIFICAR EL BOTÓN EDITAR
    // ========================================

    const botonEditar = event.target.closest(
        'button[data-accion="editar"]'
    );

    // ========================================
    // EDITAR PRODUCTO
    // ========================================

    if (botonEditar) {
        const id = Number(botonEditar.dataset.id);

        const productoSeleccionado = buscarProducto(id);

        if (!productoSeleccionado) {
            return alert("No se encontró el producto.");
        }

        // Cargar los datos en el formulario
        productoEditandoId = productoSeleccionado.id;

        nombreProducto.value =
            productoSeleccionado.nombre;

        precioProducto.value =
            productoSeleccionado.precio;

        stockProducto.value =
            productoSeleccionado.stock;

        // Mostrar un mensaje
        mensajeFormulario.textContent =
            "Editando producto: " +
            productoSeleccionado.nombre;

        btnCancelarEdicion.hidden = false;

        return;
    }

});
formProducto.addEventListener("submit", async (event) => {
    event.preventDefault();

    // ========================================
    // OBTENER LOS VALORES DEL FORMULARIO
    // ========================================

    const nombre = nombreProducto.value.trim();
    const precio = Number(precioProducto.value);
    const stock = Number(stockProducto.value);

    // ========================================
    // VALIDAR EL NOMBRE
    // ========================================

    if (!nombre || nombre.length > L.NOMBRE_MAXIMO) {
        mensajeFormulario.textContent = "El nombre debe tener entre 1 y 100 caracteres.";
        return;
    }
    if (!precioProducto.value || !enteroEnRango(precio,L.PRECIO_MINIMO,L.PRECIO_MAXIMO)) {
        mensajeFormulario.textContent = "El precio debe ser un entero entre 1 y 9999999.";
        return;
    }
    if (!stockProducto.value || !enteroEnRango(stock,L.STOCK_MINIMO,L.STOCK_MAXIMO)) {
        mensajeFormulario.textContent = "El stock debe ser un entero entre 0 y 100000.";
        return;
    }

    // ========================================
    // ENVIAR EL PRODUCTO AL BACKEND
    // ========================================

    try {
        mensajeFormulario.textContent =
            "Guardando producto...";

        // Determinar si creamos o editamos
        const estaEditando =
            productoEditandoId !== null;

        const respuesta = await guardarProducto({nombre, precio, stock}, productoEditandoId);

        const resultado = await leerRespuesta(respuesta);

        // Comprobar la respuesta del servidor
        if (!respuesta.ok) {
            mensajeFormulario.textContent =
                mensajeError(resultado, "No se pudo guardar el producto.");

            return;
        }

        // ========================================
        // CONFIRMAR LA OPERACIÓN
        // ========================================

        if (estaEditando) {
            mensajeFormulario.textContent =
                "Producto actualizado correctamente.";
        } else {
            mensajeFormulario.textContent =
                "Producto creado correctamente.";
        }

        // Mostrar notificación visual de éxito
        mostrarNotificacion(
            estaEditando
                ? "Producto actualizado correctamente."
                : "Producto creado correctamente.",
            "exito"
        );

        // ========================================
        // ACTUALIZAR LA LISTA DE PRODUCTOS
        // ========================================

        await cargarProductos();

        // ========================================
        // RESTABLECER EL FORMULARIO
        // ========================================

        productoEditandoId = null;
        formProducto.reset();
        btnCancelarEdicion.hidden = true;

    } catch (error) {
        console.error(
            "Error al guardar el producto:",
            error
        );

        mensajeFormulario.textContent =
            "No se pudo conectar con el servidor.";
    }
});
btnCancelarEdicion.addEventListener("click", () => {

    // Salir del modo edición
    productoEditandoId = null;

    // Limpiar los campos del formulario
    formProducto.reset();

    // Limpiar el mensaje
    mensajeFormulario.textContent = "";

    // Ocultar el botón de cancelar
    btnCancelarEdicion.hidden = true;
});
function crearTarjetaVenta(venta) {
    const tarjeta = document.createElement("article");
    tarjeta.classList.add("tarjeta-venta");

    // Número de venta
    const numeroVenta = document.createElement("h3");
    numeroVenta.textContent = `Número de venta: ${venta.id}`;

    // Fecha de venta
    const fechaVenta = document.createElement("p");

    const fecha = new Date(venta.fecha);

    const opcionesFecha = {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    };

    const fechaFormateada = fecha.toLocaleString(
        "es-CL",
        opcionesFecha
    );

    fechaVenta.textContent = `Fecha de venta: ${fechaFormateada}`;

    // Total de venta
    const total = document.createElement("p");
    total.textContent = `Total: ${formatoPrecio(Number(venta.total))}`;

    // Botón para ver el detalle
    const boton = document.createElement("button");
    boton.type = "button";
    boton.classList.add("btnVerDetalle");
    boton.dataset.id = String(venta.id);
    boton.textContent = "Ver detalle";

    // Contenedor del detalle
    const detalle = document.createElement("div");
    detalle.classList.add("detalleVenta");
    detalle.id = `detalleVenta-${venta.id}`;
    detalle.hidden = true;

    // Agregar elementos a la tarjeta
    tarjeta.append(
        numeroVenta,
        fechaVenta,
        total,
        boton,
        detalle
    );

    return tarjeta;
}
async function cargarVentas() {
    try {
        mensajeHistorial.textContent = "Cargando historial...";
        listaVentas.replaceChildren();
        detalleVenta.replaceChildren();

        const respuesta = await obtenerVentas();

        const datos = await leerRespuesta(respuesta);
        if (!respuesta.ok) throw new Error(mensajeError(datos, "No se pudo obtener el historial."));

        if (!Array.isArray(datos)) {
            throw new Error("La API no devolvió un arreglo de ventas");
        }

        if (datos.length === 0) {
            mensajeHistorial.textContent =
                "Todavía no hay compras registradas.";

            return;
        }

        mensajeHistorial.textContent = "";

        const tarjetas = datos.map(
            venta => crearTarjetaVenta(venta)
        );

        listaVentas.replaceChildren(...tarjetas);

    } catch (error) {
        console.error("Error al cargar las ventas:", error);

        mensajeHistorial.textContent =
            error.message || "No se pudo cargar el historial.";
    }
}
async function verDetalleVenta(id) {

    const contenedorDetalle = document.getElementById(
        `detalleVenta-${id}`
    );

    if (!contenedorDetalle) {
        return;
    }

    // Permitir mostrar u ocultar el detalle.

    if (!contenedorDetalle.hidden) {
        contenedorDetalle.hidden = true;
        return;
    }

    try {

        contenedorDetalle.hidden = false;
        contenedorDetalle.textContent =
            "Cargando detalle de la venta...";

        const respuesta = await obtenerDetalleVenta(id);

        const datos = await leerRespuesta(respuesta);

        if (!respuesta.ok) {
            throw new Error(
                mensajeError(datos, "No se pudo obtener el detalle.")
            );
        }

        // ========================================
        // VALIDAR PRODUCTOS
        // ========================================

        if (
            !Array.isArray(datos.productos) ||
            datos.productos.length === 0
        ) {
            throw new Error(
                "No hay productos asociados a la venta."
            );
        }

        // ========================================
        // CREAR CONTENEDOR DEL DETALLE
        // ========================================

        const fragmento = document.createDocumentFragment();

        // Título

        const titulo = document.createElement("h4");

        titulo.textContent =
            `Detalle de la venta N.º ${datos.id}`;

        // Fecha

        const fecha = document.createElement("p");

        const fechaOriginal = new Date(datos.fecha);

        const opcionesFecha = {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        };

        const fechaFormateada = fechaOriginal.toLocaleString(
            "es-CL",
            opcionesFecha
        );

        fecha.textContent = `Fecha: ${fechaFormateada}`;

        fragmento.append(titulo, fecha);

        // ========================================
        // CREAR TABLA
        // ========================================

        const tabla = document.createElement("table");

        const encabezado = document.createElement("thead");

        const filaEncabezado = document.createElement("tr");

        const columnas = [
            "Producto",
            "Cantidad",
            "Precio unitario",
            "Subtotal"
        ];

        columnas.forEach(nombre => {

            const th = document.createElement("th");

            th.textContent = nombre;

            filaEncabezado.appendChild(th);

        });

        encabezado.appendChild(filaEncabezado);

        const cuerpo = document.createElement("tbody");

        // ========================================
        // AGREGAR PRODUCTOS A LA TABLA
        // ========================================

        datos.productos.forEach(producto => {

            const fila = document.createElement("tr");

            const valores = [
                producto.nombre_producto,
                producto.cantidad,
                formatoPrecio(Number(producto.precio_unitario)),
                formatoPrecio(Number(producto.subtotal))
            ];

            valores.forEach(valor => {

                const celda = document.createElement("td");

                // Mostrar el contenido como texto.

                celda.textContent = String(valor);

                fila.appendChild(celda);

            });

            cuerpo.appendChild(fila);

        });

        tabla.append(encabezado, cuerpo);

        fragmento.appendChild(tabla);

        // ========================================
        // MOSTRAR TOTAL DE LA VENTA
        // ========================================

        const total = document.createElement("h4");

        total.textContent =
            `Total: ${formatoPrecio(Number(datos.total))}`;

        fragmento.appendChild(total);

        // ========================================
        // MOSTRAR DETALLE
        // ========================================

        contenedorDetalle.replaceChildren(fragmento);

    } catch (error) {

        console.error(
            "Error al consultar el detalle:",
            error
        );

        contenedorDetalle.textContent =
            error.message ||
            "No se pudo cargar el detalle de la venta.";

    }

}
listaVentas.addEventListener("click", event => {
    const boton = event.target.closest(".btnVerDetalle");

    if (!boton) {
        return;
    }

    const id = boton.dataset.id;

    verDetalleVenta(id);
});
btnActualizarVentas.addEventListener(
    "click",
    cargarVentas
);

cargarProductos();
cargarVentas();
