import { L, enteroEnRango } from "./limites.js";
import { crearCatalogo } from "./productos.js";
import { mostrarNotificacion as notificar } from "./utils.js";
import { guardarProducto, eliminarProducto, mensajeError, leerRespuesta } from "./api.js";

import { iniciarSesionUI } from "./sesion.js";
import { iniciarHistorial } from "./historial.js";

const sesion = await iniciarSesionUI();
if (sesion.usuario?.rol === "admin") {
    document.getElementById("accesoAdmin").hidden = true;
    document.getElementById("panelAdmin").hidden = false;
    iniciarAdmin();
} else {
    document.getElementById("accesoAdmin").textContent = sesion.usuario ? "Esta sección requiere una cuenta administradora." : "Inicia sesión con una cuenta administradora desde Mi cuenta.";
}

function iniciarAdmin() {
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

    const mensajesAdmin = document.getElementById("mensajesAdmin");
    const mostrarNotificacion = (mensaje, tipo) => notificar(mensajesAdmin, mensaje, tipo);
    const { cargarProductos, buscarProducto } = crearCatalogo({modo: "admin"});
    listaProductos.addEventListener("click", async (event) => {
        const eliminar = event.target.closest('button[data-accion="eliminar"]');
        if (eliminar) {
            const id = Number(eliminar.dataset.id);
            const producto = buscarProducto(id);
            if (!producto || !confirm(`¿Eliminar ${producto.nombre}? El historial de ventas se conservará.`)) return;
            eliminar.disabled = true;
            try {
                const respuesta = await eliminarProducto(id);
                const datos = await leerRespuesta(respuesta);
                if (!respuesta.ok) throw new Error(mensajeError(datos, "No se pudo eliminar el producto."));
                if (productoEditandoId === id) btnCancelarEdicion.click();
                mostrarNotificacion("Producto eliminado.", "exito");
                await cargarProductos();
            } catch (error) {
                mostrarNotificacion(error.message, "error");
            } finally { eliminar.disabled = false; }
            return;
        }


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

    cargarProductos();
    iniciarHistorial();
}
