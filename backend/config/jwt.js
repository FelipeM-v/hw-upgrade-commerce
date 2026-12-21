const DURACION_TOKEN = 15 * 60;
const ALGORITMO_TOKEN = 'HS256';
const TIPO_TOKEN = 'hwuc-access+jwt';

function secretoValido(valor) {
    // La clave es de 32 bytes aleatorios representados por 64 caracteres hex.
    // Rechazar valores triviales no demuestra entropía: usar el generador local.
    return typeof valor === 'string' && valor.length === 64 &&
        /^[0-9a-f]{64}$/i.test(valor) && !/^([0-9a-f])\1{63}$/i.test(valor);
}

function configurarJwt(env, modo) {
    if (!secretoValido(env.JWT_SECRET)) {
        throw Error('JWT_SECRET ausente o inválido: generar una clave aleatoria de 32 bytes en el entorno correspondiente.');
    }
    return {
        clave: Buffer.from(env.JWT_SECRET, 'hex'),
        emisor: 'hw-upgrade-commerce:'+modo,
        audiencia: 'hw-upgrade-commerce-api',
        duracion: DURACION_TOKEN
    };
}

module.exports = { configurarJwt, secretoValido, DURACION_TOKEN, ALGORITMO_TOKEN, TIPO_TOKEN };
