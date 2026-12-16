// Política de registro local. No normalizar ni truncar contraseñas.
const PASSWORD_MINIMO = 15;
const PASSWORD_MAX_BYTES = 72;

function invalido(codigo, mensaje) {
    return { valido: false, error: { codigo, mensaje } };
}

function normalizarEmail(valor) {
    if (typeof valor !== 'string') {
        return null;
    }
    // Esta aplicación admite direcciones ASCII y las trata sin distinguir mayúsculas.
    const emailOriginal = valor.trim();
    if (/[^\x21-\x7e]/.test(emailOriginal)) {
        return null;
    }
    const email = emailOriginal.toLowerCase();
    const partes = email.split('@');
    const [local, dominio] = partes;
    const localValido = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local) &&
        local.length <= 64 && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..');
    const dominioValido = dominio && dominio.split('.').length >= 2 &&
        dominio.split('.').every(etiqueta => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(etiqueta));
    if (partes.length !== 2 || email.length > 254 || !localValido || !dominioValido) {
        return null;
    }
    return email;
}

function validarRegistro(datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
        return invalido('REGISTRO_INVALIDO', 'El registro debe contener nombre, email y password.');
    }
    if (typeof datos.nombre !== 'string' || !datos.nombre.isWellFormed()) {
        return invalido('NOMBRE_INVALIDO', 'El nombre es obligatorio y debe ser texto.');
    }
    const nombre = datos.nombre.trim();
    if ([...nombre].length < 1 || [...nombre].length > 100 || /[\x00-\x1f\x7f]/.test(nombre)) {
        return invalido('NOMBRE_INVALIDO', 'El nombre debe tener entre 1 y 100 caracteres sin caracteres de control.');
    }
    const email = normalizarEmail(datos.email);
    if (email === null) return invalido('EMAIL_INVALIDO', 'El correo electrónico no es válido.');
    const { password } = datos;
    // bcrypt solo utiliza los primeros 72 bytes UTF-8: rechazar en lugar de truncar.
    if (typeof password !== 'string' || !password.isWellFormed() || !password.trim() ||
        Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES || [...password].length < PASSWORD_MINIMO ||
        password.includes('\0')) {
        return invalido('PASSWORD_INVALIDA', 'La contraseña debe tener al menos 15 caracteres y un máximo de 72 bytes UTF-8, sin caracteres nulos.');
    }
    // Lista permitida: rol, activo, id y otros campos del cliente no se propagan.
    return { valido: true, datos: { nombre, email, password } };
}

function validarLogin(datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
        return invalido('LOGIN_INVALIDO', 'El login debe contener email y password.');
    }
    const email = normalizarEmail(datos.email);
    if (email === null) return invalido('EMAIL_INVALIDO', 'El correo electrónico no es válido.');
    const { password } = datos;
    // El login no impone el mínimo de registro: una contraseña corta pero sintácticamente
    // válida se tratará como credencial incorrecta, sin truncar ni modificar el valor.
    if (typeof password !== 'string' || !password.isWellFormed() || !password.trim() ||
        Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES || password.includes('\0')) {
        return invalido('PASSWORD_INVALIDA', 'La contraseña debe ser texto no vacío y tener un máximo de 72 bytes UTF-8.');
    }
    return { valido: true, datos: { email, password } };
}

module.exports = { validarRegistro, validarLogin, PASSWORD_MINIMO, PASSWORD_MAX_BYTES };
