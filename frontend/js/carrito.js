import { L, recuperarCarrito, compraMonetariaValida } from "./limites.js";
import { formatoPrecio, mostrarNotificacion as notificar } from "./utils.js";
import { enviarCompra, mensajeError, leerRespuesta } from "./api.js";

export function crearCarrito({buscarProducto, cargarProductos}, obtenerUsuario = () => null) {
    const carritoGuardado = localStorage.getItem("carrito");
    const listaCarrito =
        document.getElementById("listaCarrito");

    const btnVaciarCarrito =
        document.getElementById("btnVaciarCarrito");

    const mensajesCarrito =
        document.getElementById("mensajesCarrito");

    const btnFinalizarCompra =
        document.getElementById("btnFinalizarCompra");


    const mostrarNotificacion = (mensaje, tipo) => notificar(mensajesCarrito, mensaje, tipo);
    let carrito = [];
    let catalogoSincronizado = false;

    if (carritoGuardado) {
        try {
            const datos = JSON.parse(carritoGuardado);
            carrito = recuperarCarrito(datos);
            if (JSON.stringify(datos) !== JSON.stringify(carrito)) {
                guardarCarrito();
                mostrarNotificacion("Se ajustaron o retiraron productos incompatibles del carrito guardado.", "advertencia");
            }
        } catch (error) {
            console.error(
                "No se pudo recuperar el carrito:",
                error
            );

            carrito = [];
            guardarCarrito();
        }
    }

    function guardarCarrito() {
        localStorage.setItem(
            "carrito",
            JSON.stringify(carrito)
        );
    }

    function sincronizarCarrito(productos) {
        catalogoSincronizado = true;
        const avisos = [];

        carrito = carrito
            .map(productoCarrito => {
                const productoActual = productos.find(
                    producto => producto.id === productoCarrito.id
                );

                // El producto ya no existe en la base de datos.
                if (!productoActual) {
                    avisos.push(
                        `Se quitó ${productoCarrito.nombre} del carrito porque ya no existe en la tienda.`
                    );

                    return null;
                }

                // El producto existe, pero ya no tiene stock.
                if (productoActual.stock <= 0) {
                    avisos.push(
                        `Se quitó ${productoActual.nombre} del carrito porque ya no tiene stock.`
                    );

                    return null;
                }

                // Calcular la cantidad permitida.
                const cantidadActualizada = Math.min(
                    productoCarrito.cantidad,
                    productoActual.stock,
                    L.CANTIDAD_MAXIMA
                );

                // Avisar si la cantidad tuvo que reducirse.
                if (
                    cantidadActualizada <
                    productoCarrito.cantidad
                ) {
                    avisos.push(
                        `La cantidad de ${productoActual.nombre} se ajustó de ${productoCarrito.cantidad} a ${cantidadActualizada} unidades por el stock disponible o el límite de cantidad.`
                    );
                }

                // Actualizar los datos del producto.
                return {
                    ...productoActual,
                    cantidad: cantidadActualizada
                };
            })
            .filter(producto => producto !== null);

        // Guardar el carrito actualizado.
        guardarCarrito();

        avisos.forEach(mensaje => {
            mostrarNotificacion(mensaje, "advertencia");
        });

        // Actualizar el carrito en pantalla.
        mostrarCarrito();
    }
    btnVaciarCarrito.addEventListener("click", () => {
        if (carrito.length === 0) {
            return alert("El carrito ya está vacío");
        }

        const confirmar = confirm(
            "¿Estás seguro de que quieres vaciar el carrito?"
        );

        if (!confirmar) {
            return;
        }

        carrito.length = 0;

        guardarCarrito();
        mostrarCarrito();
    });
    btnFinalizarCompra.addEventListener("click", async () => {

        if (!catalogoSincronizado) {
            mostrarNotificacion("Espera a que se cargue el catálogo antes de comprar.", "advertencia");
            return;
        }
        // Comprobar que el carrito tenga productos
        if (carrito.length === 0) {
            mostrarNotificacion(
                "No puedes finalizar una compra con el carrito vacío.",
                "advertencia"
            );

            return;
        }

        if (!compraMonetariaValida(carrito)) {
            mostrarNotificacion("La compra supera el límite monetario permitido. Reduce las cantidades.", "advertencia");
            return;
        }

        const usuario = obtenerUsuario();
        if (!usuario) {
            mostrarNotificacion("Inicia sesión desde Mi cuenta para finalizar la compra. Tu carrito se conservará.", "advertencia");
            document.getElementById("enlaceCuenta")?.focus();
            return;
        }
        if (usuario.rol !== "cliente") {
            mostrarNotificacion("Las compras requieren una cuenta de cliente.", "advertencia");
            return;
        }
        // Calcular un total informativo para la confirmación.
        // El total definitivo lo calcula el backend.
        const total = carrito.reduce(
            (acumulador, producto) =>
                acumulador + producto.precio * producto.cantidad,
            0
        );

        const confirmar = confirm(
            `¿Confirmas la compra de ${carrito.length} producto(s)?\n\n` +
            `Total estimado: ${formatoPrecio(total)}`
        );

        if (!confirmar) {
            return;
        }

        try {
            // Evitar múltiples envíos mientras se procesa la compra
            btnFinalizarCompra.disabled = true;
            btnFinalizarCompra.textContent = "Procesando compra...";

            // Enviar solamente los ID y las cantidades.
            // El backend consulta los precios reales en MySQL.
            const respuesta = await enviarCompra(carrito.map(producto => ({
                id: producto.id, cantidad: producto.cantidad
            })));

            const resultado = await leerRespuesta(respuesta);

            // Si el backend rechaza la compra,
            // conservar el carrito para que el usuario pueda corregirlo.
            if (!respuesta.ok) {
                mostrarNotificacion(
                    mensajeError(resultado, "No se pudo procesar la compra."),
                    "error"
                );

                // Actualizar el catálogo por si cambió el stock.
                await cargarProductos();

                return;
            }

            // La compra fue confirmada por el backend.
            carrito = [];
            guardarCarrito();
            mostrarCarrito();

            mostrarNotificacion(
                `¡Compra realizada correctamente! ` +
                `Venta N.º ${resultado.venta.id}. ` +
                `Total: ${formatoPrecio(Number(resultado.venta.total))}.`,
                "exito"
            );

            // Actualizar el catálogo con el stock nuevo.
            await cargarProductos();

        } catch (error) {
            console.error(
                "Error al procesar la compra:",
                error
            );

            mostrarNotificacion(
                "No se pudo obtener una respuesta del servidor. " +
                "Comprueba el estado de la compra antes de volver a intentarlo.",
                "error"
            );

        } finally {
            btnFinalizarCompra.disabled = false;
            btnFinalizarCompra.textContent = "Finalizar compra";
        }
    });
    listaCarrito.addEventListener("click", (event) => {
        if (!event.target.matches("button[data-accion]")) {
            return;
        }

        const accion = event.target.dataset.accion;
        const id = Number(event.target.dataset.id);

        const productoEnCarrito = carrito.find(
            producto => producto.id === id
        );

        if (!productoEnCarrito) {
            return;
        }

        // ========================================
        // AUMENTAR CANTIDAD
        // ========================================

        if (accion === "aumentar") {
            if (
                productoEnCarrito.cantidad >=
                productoEnCarrito.stock
            ) {
                return alert(
                    "No hay más unidades disponibles"
                );
            }

            if (!puedeAgregar(productoEnCarrito)) return;
            productoEnCarrito.cantidad++;

            guardarCarrito();
            mostrarCarrito();
        }

        // ========================================
        // DISMINUIR CANTIDAD
        // ========================================

        else if (accion === "disminuir") {
            productoEnCarrito.cantidad--;

            if (productoEnCarrito.cantidad === 0) {
                const index = carrito.indexOf(
                    productoEnCarrito
                );

                carrito.splice(index, 1);
            }

            guardarCarrito();
            mostrarCarrito();
        }

        // ========================================
        // ELIMINAR PRODUCTO
        // ========================================

        else if (accion === "eliminar") {
            const indice = carrito.findIndex(
                producto => producto.id === id
            );

            if (indice === -1) {
                return alert(
                    "Error al eliminar el producto del carrito"
                );
            }

            carrito.splice(indice, 1);

            guardarCarrito();
            mostrarCarrito();
        }
    });
    function puedeAgregar(producto, cantidad = producto.cantidad) {
        if (cantidad >= L.CANTIDAD_MAXIMA) {
            mostrarNotificacion("Máximo 100 unidades por producto.", "advertencia");
            return false;
        }
        const propuesta = carrito.filter(p => p.id !== producto.id);
        propuesta.push({...producto, cantidad: cantidad + 1});
        if (!compraMonetariaValida(propuesta)) {
            mostrarNotificacion("La compra supera el límite monetario permitido.", "advertencia");
            return false;
        }
        return true;
    }
    function calcularSubtotal(precio, cantidad) {
        return precio * cantidad;
    }
    function crearTarjetaCarrito(producto) {

        // ========================================
        // CREAR CONTENEDOR DEL PRODUCTO
        // ========================================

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
        precio.textContent =
            `Precio: ${formatoPrecio(producto.precio)}`;

        // ========================================
        // CANTIDAD DEL PRODUCTO
        // ========================================

        const cantidad = document.createElement("p");
        cantidad.textContent =
            `Cantidad: ${producto.cantidad}`;

        // ========================================
        // SUBTOTAL DEL PRODUCTO
        // ========================================

        const subtotal = document.createElement("p");

        subtotal.textContent =
            `Subtotal: ${formatoPrecio(
                calcularSubtotal(
                    producto.precio,
                    producto.cantidad
                )
            )}`;

        // ========================================
        // BOTÓN DISMINUIR
        // ========================================

        const btnDisminuir = document.createElement("button");

        btnDisminuir.type = "button";
        btnDisminuir.textContent = "-";
        btnDisminuir.classList.add("btnDisminuir");
        btnDisminuir.dataset.accion = "disminuir";
        btnDisminuir.dataset.id = producto.id;

        // ========================================
        // BOTÓN AUMENTAR
        // ========================================

        const btnAumentar = document.createElement("button");

        btnAumentar.type = "button";
        btnAumentar.textContent = "+";
        btnAumentar.classList.add("btnAumentar");
        btnAumentar.dataset.accion = "aumentar";
        btnAumentar.dataset.id = producto.id;

        // ========================================
        // BOTÓN ELIMINAR
        // ========================================

        const btnEliminar = document.createElement("button");

        btnEliminar.type = "button";
        btnEliminar.textContent = "Eliminar";
        btnEliminar.classList.add("btnEliminar");
        btnEliminar.dataset.accion = "eliminar";
        btnEliminar.dataset.id = producto.id;

        // ========================================
        // AGREGAR ELEMENTOS A LA TARJETA
        // ========================================

        tarjeta.append(
            nombre,
            precio,
            cantidad,
            subtotal,
            btnDisminuir,
            btnAumentar,
            btnEliminar
        );

        return tarjeta;
    }


    // ========================================
    // MOSTRAR CARRITO
    // ========================================

    // Guardar la identidad del control antes de reemplazar el DOM.
    function capturarFocoCarrito() {
        const activo = document.activeElement;
        if (!listaCarrito.contains(activo) ||
            !activo.matches("button[data-accion][data-id]")) {
            return null;
        }
        const tarjetas = [...listaCarrito.querySelectorAll(".producto")];
        return {
            id: activo.dataset.id,
            accion: activo.dataset.accion,
            indice: tarjetas.indexOf(activo.closest(".producto"))
        };
    }

    function restaurarFocoCarrito(foco) {
        if (!foco) return;

        const botones = [...listaCarrito.querySelectorAll("button[data-accion][data-id]:not(:disabled)")];
        const equivalente = botones.find(boton =>
            boton.dataset.id === foco.id && boton.dataset.accion === foco.accion
        );
        const mismoProducto = botones.find(boton => boton.dataset.id === foco.id);
        const tarjetas = [...listaCarrito.querySelectorAll(".producto")];
        const tarjetaVecina = tarjetas[Math.min(Math.max(foco.indice, 0), tarjetas.length - 1)];
        const vecino = tarjetaVecina?.querySelector(`button[data-accion="${foco.accion}"]:not(:disabled)`) ||
            tarjetaVecina?.querySelector("button:not(:disabled)");
        const destino = equivalente || mismoProducto || vecino || document.getElementById("busqueda");
        destino?.focus();
    }

    function mostrarCarrito() {
        const foco = capturarFocoCarrito();

        // ========================================
        // COMPROBAR SI EL CARRITO ESTÁ VACÍO
        // ========================================

        if (carrito.length === 0) {

            const carroVacio = document.createElement("p");

            carroVacio.textContent =
                "El carrito está vacío.";

            listaCarrito.replaceChildren(carroVacio);
            restaurarFocoCarrito(foco);

            return;
        }

        // ========================================
        // CALCULAR TOTAL
        // ========================================

        const total = carrito.reduce(
            (acumulador, producto) => {

                return acumulador + calcularSubtotal(
                    producto.precio,
                    producto.cantidad
                );

            },
            0
        );

        // ========================================
        // CREAR TARJETAS DEL CARRITO
        // ========================================

        const tarjetas = carrito.map(crearTarjetaCarrito);

        // ========================================
        // CREAR ELEMENTO DEL TOTAL
        // ========================================

        const elementoTotal = document.createElement("p");

        elementoTotal.textContent =
            `Total: ${formatoPrecio(total)}`;

        // ========================================
        // MOSTRAR TARJETAS Y TOTAL
        // ========================================

        listaCarrito.replaceChildren(
            ...tarjetas,
            elementoTotal
        );
        if (!compraMonetariaValida(carrito)) {
            const aviso = document.createElement("p");
            aviso.textContent = "Total fuera del límite permitido. Reduce las cantidades antes de comprar.";
            listaCarrito.append(aviso);
        }
        restaurarFocoCarrito(foco);
    }

    function agregarDesdeEvento(event) {
        if (event.target.matches("button[data-id]")) {
            const id = Number(event.target.dataset.id);

            const findProducto = buscarProducto(id);

            if (!findProducto) {
                return;
            }

            const productoEnCarrito = carrito.find(
                producto => producto.id === id
            );

            // Comprobar stock
            if (findProducto.stock <= 0) {
                return alert("El producto no tiene stock");
            }

            // Producto ya existe en el carrito
            if (productoEnCarrito) {
                if (
                    productoEnCarrito.cantidad >=
                    findProducto.stock
                ) {
                    return alert(
                        "No hay más unidades disponibles"
                    );
                }

                if (!puedeAgregar(findProducto, productoEnCarrito.cantidad)) return;
                productoEnCarrito.cantidad++;

            } else {

                if (!puedeAgregar(findProducto, 0)) return;
                // Agregar producto nuevo
                carrito.push({
                    ...findProducto,
                    cantidad: 1
                });

            }

            guardarCarrito();
            mostrarCarrito();
        }

    }
    return { sincronizarCarrito, mostrarCarrito, agregarDesdeEvento };
}
