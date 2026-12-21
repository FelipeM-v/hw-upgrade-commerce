const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {rutaBloqueada,revisarTexto,revisarRepositorio}=require('../../scripts/revisar-publicacion.cjs');
test('PUB-001 permite plantillas y SQL de esquema/fixtures; bloquea credenciales y respaldos',()=>{
    for(const p of ['backend/.env.example','backend/.env.test.example','backend/database/schema.sql','backend/database/seed.demo.sql','backend/database/migrations/001_usuarios.sql'])assert.equal(rutaBloqueada(p),null,p);
    for(const p of ['backend/.env','backend/.env.test','secret.pem','respaldo.zip','db.sql','node_modules/pkg/index.js','backend/.vscode/settings.json'])assert.ok(rutaBloqueada(p),p);
});
test('PUB-002 plantillas vacías no son hallazgo; variables literales no vacías y token conocido sí',()=>{
    assert.deepEqual(revisarTexto(['DB_PASSWORD=','DB_NAME=demo','JWT_SECRET=','# comentario'].join('\n')),[]);
    assert.ok(revisarTexto('DB_PASSWORD='+'valor-ficticio').includes('VARIABLE_SECRETA_NO_VACIA'));
    assert.ok(revisarTexto('eyJ'+'x'.repeat(15)+'.'+'y'.repeat(20)+'.'+'z'.repeat(20)).includes('JWT_LITERAL'));
    assert.ok(revisarTexto('ghp_'+'x'.repeat(36)).includes('TOKEN_GITHUB'));
    assert.ok(revisarTexto('texto '+ 'valor-privado-ficticio',['valor-privado-ficticio']).includes('COINCIDENCIA_CON_SECRETO_LOCAL'));
});
test('PUB-003 detecta secreto eliminado en rama/tag e índice sin devolver el valor',()=>{
    const raiz=fs.mkdtempSync(path.join(os.tmpdir(),'hwuc-publicacion-'));
    const git=(...args)=>execFileSync('git',args,{cwd:raiz,stdio:'ignore'});
    try{
        git('init','-q');git('config','user.name','Pruebas');git('config','user.email','prueba@example.invalid');
        fs.writeFileSync(path.join(raiz,'README.md'),'Demo');git('add','README.md');git('commit','-qm','Inicial');
        fs.mkdirSync(path.join(raiz,'backend'));const secreto='valor-ficticio-'+require('node:crypto').randomBytes(12).toString('hex');
        fs.writeFileSync(path.join(raiz,'backend','.env'),'DB_PASSWORD='+secreto+'\n');
        fs.writeFileSync(path.join(raiz,'config.txt'),'dato '+secreto);git('add','config.txt');git('commit','-qm','Configuración antigua');git('tag','historial');
        git('rm','-q','config.txt');git('commit','-qm','Retirar archivo');
        fs.writeFileSync(path.join(raiz,'privado.key'),'ficticio');git('add','privado.key');
        const r=revisarRepositorio(raiz);
        assert.equal(r.commits,3);assert.ok(r.bloqueos.some(b=>b.ruta==='config.txt'&&b.codigo==='COINCIDENCIA_CON_SECRETO_LOCAL'));
        assert.ok(r.bloqueos.some(b=>b.referencia==='INDEX'&&b.ruta==='privado.key'));
        assert.ok(!JSON.stringify(r).includes(secreto));
    }finally{fs.rmSync(raiz,{recursive:true,force:true});}
});
