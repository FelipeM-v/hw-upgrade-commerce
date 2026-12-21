const fs = require('node:fs');
const path = require('node:path');
const { configurarJwt } = require('./jwt');
function validarEntorno(env) {
    const modo = env.NODE_ENV || 'development';
    if (!['development', 'test', 'production'].includes(modo)) throw Error('NODE_ENV inválido');
    for (const k of ['DB_HOST','DB_USER','DB_NAME','DB_PASSWORD']) {
        if (typeof env[k] !== 'string' || (k !== 'DB_PASSWORD' && !env[k].trim())) throw Error(`Falta ${k}`);
    }
    if (modo === 'test' && (env.DB_NAME !== 'tienda_test' || env.DB_USER !== 'storeapi_test' || !env.DB_PASSWORD)) throw Error('Configuración de pruebas insegura');
    if (modo !== 'test' && (env.DB_NAME === 'tienda_test' || env.DB_USER === 'storeapi_test')) throw Error('Entorno de pruebas fuera de modo test');
    function puerto(v, defecto, minimo) {
        const s = v ?? String(defecto);
        if (!/^\d+$/.test(s) || Number(s) < minimo || Number(s) > 65535) throw Error('Puerto inválido');
        return Number(s);
    }
    return { modo, jwt: configurarJwt(env, modo), port: puerto(env.PORT, modo === 'test' ? 0 : 3000, 0), db: {host:env.DB_HOST, port:puerto(env.DB_PORT,3306,1), user:env.DB_USER,password:env.DB_PASSWORD,database:env.DB_NAME} };
}
function cargarEntorno(env = process.env, raiz = path.resolve(__dirname,'..')) {
    const modo = env.NODE_ENV || 'development';
    const archivo = path.join(raiz, modo === 'test' ? '.env.test' : '.env');
    const existe = fs.existsSync(archivo);
    if (modo === 'test' && !existe) throw Error('Falta .env.test');
    const datos = existe ? require('dotenv').parse(fs.readFileSync(archivo)) : {};
    if (modo === 'test') {
        if (datos.NODE_ENV !== 'test') throw Error('.env.test debe declarar NODE_ENV=test');
        return validarEntorno(datos); // nunca heredar credenciales de desarrollo
    }
    if (datos.NODE_ENV && datos.NODE_ENV !== modo) throw Error('NODE_ENV no coincide con el modo de arranque');
    return validarEntorno({...datos,...env,NODE_ENV:modo});
}
async function verificarConexionPruebas(db, config) {
    if (config.modo !== 'test') throw Error('Se requiere modo test');
    const [filas] = await db.query('SELECT DATABASE() AS base, CURRENT_USER() AS cuenta');
    if (filas[0]?.base !== 'tienda_test' || filas[0]?.cuenta !== 'storeapi_test@localhost') throw Error('Conexión de pruebas no autorizada');
}
module.exports = {validarEntorno,cargarEntorno,verificarConexionPruebas};
