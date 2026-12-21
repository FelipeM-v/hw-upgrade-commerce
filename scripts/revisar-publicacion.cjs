#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseEnv } = require('node:util');

const LIMITE_BLOB = 2 * 1024 * 1024;
const reglasTexto = [
    ['CLAVE_PRIVADA', /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
    ['JWT_LITERAL', /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
    ['TOKEN_GITHUB', /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{50,})\b/],
    ['CLAVE_API_PROVEEDOR', /\b(?:AKIA[A-Z0-9]{16}|ASIA[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35}|sk_live_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{15,})\b/],
    ['URI_CON_CREDENCIAL', /\b(?:mysql|postgres(?:ql)?|mongodb(?:\+srv)?|redis):\/\/[^\s:@/]+:[^\s@/]+@/i],
    ['VARIABLE_SECRETA_NO_VACIA', /^[ \t]*(?:export[ \t]+)?(?:DB_PASSWORD|JWT_SECRET|API_KEY|ACCESS_TOKEN|CLIENT_SECRET)[ \t]*=[ \t]*[^\s#\r\n][^\r\n]*/mi]
];

function rutaBloqueada(nombre) {
    const normal = nombre.replaceAll('\\', '/');
    const archivo = normal.split('/').at(-1);
    if (/^\.env(?:\..*)?$/i.test(archivo) && !['.env.example','.env.test.example'].includes(archivo)) return 'ENV_PRIVADO';
    if (/(?:^|\/)(?:node_modules|coverage|\.vscode|respaldo-pre-audit)(?:\/|$)/i.test(normal)) return 'CARPETA_NO_PUBLICABLE';
    if (/\.(?:pem|key|p12|pfx|zip|7z|tar|gz|dump|bak|log)$/i.test(archivo) || /^(?:id_rsa|id_ed25519)$/i.test(archivo)) return 'ARCHIVO_SENSIBLE_O_RESPALDO';
    if (/\.sql$/i.test(archivo) && !/^backend\/database\/(?:schema\.sql|seed\.demo\.sql|seed\.test\.sql|migrations\/\d+_[a-z0-9_]+\.sql)$/.test(normal)) return 'SQL_NO_AUTORIZADO';
    return null;
}
function revisarTexto(texto, secretos = []) {
    const hallazgos = reglasTexto.filter(([, patron]) => patron.test(texto)).map(([codigo]) => codigo);
    // Comparar literalmente valores privados locales suficientemente largos, sin mostrarlos.
    if (secretos.some(valor => texto.includes(valor))) hallazgos.push('COINCIDENCIA_CON_SECRETO_LOCAL');
    return hallazgos;
}
function revisarRepositorio(raiz) {
    const git = (...args) => execFileSync('git', args, { cwd: raiz, maxBuffer: 32 * 1024 * 1024, stdio:['ignore','pipe','pipe'] });
    const textoGit = (...args) => git(...args).toString('utf8');
    const bloqueos = [];
    const avisos = [];
    const secretos = [];
    for (const relativo of ['backend/.env','backend/.env.test']) {
        const archivo = path.join(raiz, relativo);
        if (!fs.existsSync(archivo)) { avisos.push({codigo:'ENV_LOCAL_NO_DISPONIBLE', ruta:relativo}); continue; }
        const env = parseEnv(fs.readFileSync(archivo,'utf8'));
        for (const [clave, valor] of Object.entries(env)) {
            if (!/(?:PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)/i.test(clave) || !valor) continue;
            if (valor.length < 8) avisos.push({codigo:'SECRETO_CORTO_REVISAR_Y_ROTAR',ruta:relativo});
            else secretos.push(valor);
        }
    }
    const vistos = new Set();
    const vistosSql = new Set();
    const avisosBinarios = new Set();
    const rutas = new Set();
    const registrar = (codigo, referencia, ruta) => bloqueos.push({codigo, referencia, ruta});
    function contenido(ref, ruta, oid, modo) {
        const riesgo = rutaBloqueada(ruta);
        if (riesgo && !rutas.has(ruta+'\0'+riesgo)) { rutas.add(ruta+'\0'+riesgo); registrar(riesgo,ref,ruta); }
        if (modo === '120000' || modo === '160000') { registrar('ENLACE_O_SUBMODULO_REVISAR',ref,ruta); return; }
        const esSql = /\.sql$/i.test(ruta);
        const nuevo = !vistos.has(oid);
        const revisarSql = esSql && !vistosSql.has(oid);
        if (!nuevo && !revisarSql) return;
        vistos.add(oid);
        if (esSql) vistosSql.add(oid);
        const tamano = Number(textoGit('cat-file','-s',oid).trim());
        if (!Number.isSafeInteger(tamano) || tamano > LIMITE_BLOB) { avisosBinarios.add(ruta); return; }
        const bytes = git('cat-file','blob',oid);
        if (bytes.includes(0)) { avisosBinarios.add(ruta); return; }
        const texto = bytes.toString('utf8');
        if (texto.includes('\uFFFD')) { avisosBinarios.add(ruta); return; }
        if (nuevo) for (const codigo of revisarTexto(texto,secretos)) registrar(codigo,ref,ruta);
        // Los únicos SQL publicables deben ser esquema, migraciones y fixtures de catálogo, no usuarios/ventas reales.
        if (revisarSql && /\bINSERT\s+INTO\s+(?:`?\w+`?\.)?`?(?:usuarios|ventas|detalle_ventas)`?\s*(?:\(|VALUES)/i.test(texto)) registrar('SQL_CON_DATOS_DE_USUARIOS_O_VENTAS',ref,ruta);
    }
    const commits = textoGit('rev-list','--all').trim().split(/\r?\n/).filter(Boolean);
    for (const ref of commits) {
        const mensaje = textoGit('show','-s','--format=%B',ref);
        for (const codigo of revisarTexto(mensaje,secretos)) registrar(codigo,ref,'mensaje de commit');
        for (const registro of textoGit('ls-tree','-r','-z','--full-tree',ref).split('\0').filter(Boolean)) {
            const tab = registro.indexOf('\t');
            const [modo, tipo, oid] = registro.slice(0,tab).split(' ');
            if (tipo === 'blob' || tipo === 'commit') contenido(ref,registro.slice(tab+1),oid,modo);
        }
    }
    // Incluye el índice: la revisión puede ejecutarse después de aplicar el parche y antes del commit.
    const indice = textoGit('ls-files','-s','-z').split('\0').filter(Boolean);
    for (const registro of indice) {
        const tab = registro.indexOf('\t');
        const [modo, oid, etapa] = registro.slice(0,tab).split(' ');
        const ruta = registro.slice(tab+1);
        if (etapa !== '0') { registrar('CONFLICTO_EN_INDICE','INDEX',ruta); continue; }
        contenido('INDEX',ruta,oid,modo);
    }
    // Mensajes anotados de tags (no se imprimen ni se extraen credenciales al terminal).
    for (const tag of textoGit('for-each-ref','--format=%(objectname) %(objecttype)','refs/tags').trim().split(/\r?\n/).filter(Boolean)) {
        const [oid,tipo] = tag.split(' ');
        if (tipo === 'tag') for (const codigo of revisarTexto(textoGit('cat-file','tag',oid),secretos)) registrar(codigo,oid,'tag anotado');
    }
    for (const ruta of avisosBinarios) avisos.push({codigo:'BINARIO_O_ARCHIVO_GRANDE_REVISION_MANUAL',ruta});
    return { commits:commits.length, blobs:vistos.size, indice:indice.length, bloqueos, avisos };
}

function main() {
    try {
        const resultado = revisarRepositorio(path.resolve(__dirname,'..'));
        console.log(`Revisión local: ${resultado.commits} commits alcanzables, ${resultado.blobs} blobs únicos, ${resultado.indice} entradas del índice.`);
        for (const b of resultado.bloqueos) console.log(`BLOQUEO ${b.codigo} | ${b.referencia.slice(0,12)} | ${JSON.stringify(b.ruta)}`);
        for (const a of resultado.avisos) console.log(`AVISO ${a.codigo} | ${JSON.stringify(a.ruta)}`);
        console.log(`Bloqueos: ${resultado.bloqueos.length}. Avisos: ${resultado.avisos.length}.`);
        console.log('Verificación heurística, no garantiza ausencia de secretos. Revisar historial remoto, PR, logs, autores, binarios y documentación antes de publicar.');
        if (resultado.bloqueos.length) { console.log('DETENTE: resuelve los bloqueos y rota cualquier secreto expuesto antes de publicar.'); process.exitCode = 1; }
    } catch {
        // No imprimir excepciones de lectura, comandos ni contenido de archivos privados.
        console.error('No se pudo completar la revisión del repositorio. No publiques hasta resolverlo.');
        process.exitCode = 2;
    }
}
if (require.main === module) main();
module.exports = { rutaBloqueada, revisarTexto, revisarRepositorio };
