export function formatoPrecio(precio) {
    return precio.toLocaleString("es-CL", {
        style: "currency",
        currency: "CLP"
    });
}

export function esProductoDisponible(producto) {
    return producto.stock > 0;
}

export function mostrarNotificacion(contenedor, mensaje, tipo = "advertencia") {
    const notificacion = document.createElement("div");
    notificacion.className = `notificacion ${tipo}`;

    const texto = document.createElement("p");
    texto.textContent = mensaje;

    const botonCerrar = document.createElement("button");
    botonCerrar.type = "button";
    botonCerrar.textContent = "×";
    botonCerrar.setAttribute("aria-label", "Cerrar notificación");

    notificacion.append(texto, botonCerrar);
    contenedor.appendChild(notificacion);

    const temporizador = setTimeout(() => {
        notificacion.remove();
    }, 5000);

    botonCerrar.addEventListener("click", () => {
        clearTimeout(temporizador);
        notificacion.remove();
    });
}
