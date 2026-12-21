import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../js/api.js';
const perfil={id:1,nombre:'Cliente',email:'cliente@example.invalid',rol:'cliente'};
function escenario(nombre,fn){test(nombre,async()=>{const original=globalThis.fetch;try{await fn();}finally{globalThis.fetch=original;}});}
escenario('WEB-FRONT-001 envía cookie únicamente al mismo origen y no adjunta JWT JS',async()=>{
    globalThis.fetch=async(url,opciones)=>{
        assert.equal(url,'/api/compras');assert.equal(opciones.credentials,'same-origin');assert.equal(opciones.cache,'no-store');assert.equal(opciones.headers.Authorization,undefined);assert.deepEqual(JSON.parse(opciones.body),{items:[{id:1,cantidad:1}]});return Response.json({}, {status:201});
    };
    assert.equal((await api.enviarCompra([{id:1,cantidad:1}])).status,201);
});
escenario('WEB-FRONT-002 perfil 401 indica visitante y no se considera fallo de red',async()=>{globalThis.fetch=async()=>Response.json({},{status:401});assert.equal(await api.obtenerPerfil(),null);});
escenario('WEB-FRONT-003 perfil validado y datos ajenos descartados',async()=>{globalThis.fetch=async()=>Response.json({...perfil,token:'no utilizar',password_hash:'no utilizar'});assert.deepEqual(await api.obtenerPerfil(),perfil);});
escenario('WEB-FRONT-004 perfil incompatible rechaza rol desconocido',async()=>{globalThis.fetch=async()=>Response.json({...perfil,rol:'superadmin'});await assert.rejects(api.obtenerPerfil,/incompatible/);});
escenario('WEB-FRONT-005 fallo 500 no simula visitante',async()=>{globalThis.fetch=async()=>Response.json({error:{mensaje:'Error interno'}},{status:500});await assert.rejects(api.obtenerPerfil,/Error interno/);});
escenario('WEB-FRONT-006 login conserva contraseña y utiliza endpoint web',async()=>{const datos={email:perfil.email,password:'  frase de prueba 42!  '};globalThis.fetch=async(url,opciones)=>{assert.equal(url,'/api/auth/sesion');assert.deepEqual(JSON.parse(opciones.body),datos);assert.equal(opciones.credentials,'same-origin');return Response.json(perfil);};assert.equal((await api.abrirSesion(datos)).status,200);});
escenario('WEB-FRONT-007 logout POST sin token JS, maneja 204',async()=>{globalThis.fetch=async(url,opciones)=>{assert.equal(url,'/api/auth/sesion/cerrar');assert.equal(opciones.method,'POST');assert.equal(opciones.headers,undefined);return new Response(null,{status:204});};assert.equal((await api.cerrarSesion()).status,204);});
