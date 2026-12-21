import { iniciarSesionUI } from "./sesion.js";
import { registrarCuenta, abrirSesion, mensajeError, leerRespuesta } from "./api.js";
import { iniciarHistorial } from "./historial.js";

const sesion = await iniciarSesionUI();
const porId = id => document.getElementById(id);
const usuario = sesion.usuario;
if (usuario) {
    porId("perfilCuenta").hidden = false;
    porId("nombreCuenta").textContent = usuario.nombre;
    porId("emailCuenta").textContent = usuario.email;
    porId("rolCuenta").textContent = usuario.rol === "admin" ? "Administrador" : "Cliente";
    if (usuario.rol === "cliente") {
        porId("seccionHistorial").hidden = false;
        iniciarHistorial();
    }
} else if (!sesion.error) {
    porId("formulariosCuenta").hidden = false;
    const registro = porId("formRegistro");
    const login = porId("formLogin");
    let ocupado = false;
    function configurar(form, mensaje, accion, alExito) {
        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            if (ocupado) return;
            ocupado = true;
            const datos = Object.fromEntries(new FormData(form));
            // No recortar, normalizar ni truncar la contraseña.
            const botones = [registro, login].map(f => f.querySelector('button[type="submit"]'));
            botones.forEach(b => { b.disabled = true; });
            mensaje.textContent = "Procesando…";
            try {
                const respuesta = await accion(datos);
                const resultado = await leerRespuesta(respuesta);
                if (!respuesta.ok) throw new Error(mensajeError(resultado, "No se pudo completar la solicitud."));
                alExito(resultado, datos);
            } catch (error) {
                mensaje.textContent = error.message || "No se pudo conectar con el servidor.";
            } finally {
                form.elements.password.value = "";
                botones.forEach(b => { b.disabled = false; });
                ocupado = false;
            }
        });
    }
    configurar(registro, porId("mensajeRegistro"), registrarCuenta, (_resultado, datos) => {
        registro.reset();
        login.elements.email.value = datos.email;
        porId("mensajeRegistro").textContent = "Cuenta creada. Inicia sesión con tu correo y contraseña.";
        login.elements.password.focus();
    });
    configurar(login, porId("mensajeLogin"), abrirSesion, () => location.reload());
}
