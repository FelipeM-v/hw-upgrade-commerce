import { obtenerPerfil, cerrarSesion, leerRespuesta, mensajeError } from "./api.js";

// El estado se obtiene siempre del servidor, nunca del almacenamiento del navegador.
export async function iniciarSesionUI() {
    const estado = document.getElementById("estadoSesion");
    const enlaceAdmin = document.getElementById("enlaceAdmin");
    const botonSalir = document.getElementById("btnCerrarSesion");
    const sesion = { usuario: null, error: false };
    async function consultar() {
        try { return { usuario: await obtenerPerfil(), error: false }; }
        catch { return { usuario: null, error: true }; }
    }
    function presentar() {
        const u = sesion.usuario;
        estado.textContent = sesion.error ? "No se pudo comprobar la sesión. Vuelve a intentarlo." :
            u ? `Sesión de ${u.nombre} (${u.rol === "admin" ? "administración" : "cliente"}).` : "No has iniciado sesión.";
        enlaceAdmin.hidden = u?.rol !== "admin";
        // Permitir limpiar una cookie aunque el servidor no haya podido verificar el perfil.
        botonSalir.hidden = !u && !sesion.error;
    }
    Object.assign(sesion, await consultar());
    presentar();
    let comprobando = false;
    let repetir = false;
    let saliendo = false;
    async function comprobar() {
        if (saliendo) return;
        if (comprobando) { repetir = true; return; }
        comprobando = true;
        try {
            do {
                repetir = false;
                const actual = await consultar();
                if (saliendo) return;
                if (actual.usuario?.id !== sesion.usuario?.id || actual.usuario?.rol !== sesion.usuario?.rol || actual.error !== sesion.error) {
                    // Descartar datos privados y operaciones de una sesión anterior.
                    document.querySelectorAll("[data-privado]").forEach(el => { el.hidden = true; });
                    location.reload();
                    return;
                }
                Object.assign(sesion, actual);
                presentar();
            } while (repetir);
        } finally { comprobando = false; }
    }
    window.addEventListener("hwuc:verificar-sesion", comprobar);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) comprobar(); });
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
    window.addEventListener("pagehide", () => document.querySelectorAll("[data-privado]").forEach(el => { el.hidden = true; }));
    setInterval(() => { if (!document.hidden) comprobar(); }, 30000);
    botonSalir.addEventListener("click", async () => {
        saliendo = true;
        botonSalir.disabled = true;
        try {
            const respuesta = await cerrarSesion();
            if (!respuesta.ok) throw new Error(mensajeError(await leerRespuesta(respuesta), "No se pudo cerrar la sesión."));
            document.querySelectorAll("[data-privado]").forEach(el => { el.hidden = true; });
            location.assign("index.html");
        } catch (error) {
            estado.textContent = error.message || "No se pudo cerrar la sesión. Intenta nuevamente.";
            saliendo = false;
            botonSalir.disabled = false;
        }
    });
    return sesion;
}
