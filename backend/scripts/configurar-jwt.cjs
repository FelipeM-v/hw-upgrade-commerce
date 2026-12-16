// Genera claves locales independientes, sin imprimirlas ni sustituir claves existentes.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const dotenv = require('dotenv');
const { secretoValido } = require('../config/jwt');

function planificar(texto, modo, generar = () => crypto.randomBytes(32).toString('hex')) {
    const vars = dotenv.parse(texto);
    if (vars.NODE_ENV !== modo) throw Error('NODE_ENV no coincide con el archivo esperado.');
    const patron = /^[ \t]*(?:export[ \t]+)?JWT_SECRET[ \t]*=[^\r\n]*/gm;
    const coincidencias = [...texto.matchAll(patron)];
    if (coincidencias.length > 1) throw Error('JWT_SECRET está repetida; corrígela manualmente.');
    if (vars.JWT_SECRET) {
        if (!secretoValido(vars.JWT_SECRET)) throw Error('JWT_SECRET existente inválida; no se reemplazará automáticamente.');
        return { texto, clave: vars.JWT_SECRET, cambio: false };
    }
    const clave = generar();
    if (!secretoValido(clave)) throw Error('No se pudo generar una clave válida.');
    const salto = texto.includes('\r\n') ? '\r\n' : '\n';
    const linea = 'JWT_SECRET='+clave;
    const nuevo = coincidencias.length === 1
        ? texto.replace(patron, linea)
        : texto + (texto.endsWith('\n') || !texto ? '' : salto) + linea + salto;
    return { texto: nuevo, clave, cambio: true };
}

function configurarArchivos(raiz = path.resolve(__dirname, '..')) {
    // Primero validar ambos archivos; no crear .env a partir de credenciales de otro entorno.
    const archivos = [['.env', 'development'], ['.env.test', 'test']].map(([nombre, modo]) => {
        const archivo = path.join(raiz, nombre);
        if (!fs.existsSync(archivo)) throw Error('Falta '+nombre+'; configura primero ese entorno.');
        return { nombre, archivo, ...planificar(fs.readFileSync(archivo, 'utf8'), modo) };
    });
    if (archivos[0].clave.toLowerCase() === archivos[1].clave.toLowerCase()) {
        throw Error('Las claves JWT de desarrollo y pruebas deben ser distintas.');
    }
    for (const dato of archivos) {
        if (dato.cambio) fs.writeFileSync(dato.archivo, dato.texto, { encoding: 'utf8', mode: 0o600 });
        console.log(dato.nombre+': '+(dato.cambio ? 'clave JWT generada' : 'clave JWT existente conservada'));
    }
}

if (require.main === module) {
    try { configurarArchivos(); }
    catch (error) {
        // Evitar mensajes de E/S que pudieran revelar contenido o rutas innecesarias.
        console.error(error.code ? 'Error de archivo: '+error.code : error.message);
        process.exitCode = 1;
    }
}
module.exports = { planificar, configurarArchivos };
