# Pruebas de integración con MySQL

Crear un esquema dedicado `tienda_test` en MySQL 8. Seleccionarlo y ejecutar `backend/database/schema.sql` una sola vez si es una instalación nueva. En un esquema existente previo a IMP-008.1, aplicar una sola vez `backend/database/migrations/001_usuarios.sql` como administrador tras revisar la base seleccionada. No repetir la migración si ya existe la tabla usuarios y la relación de ventas.

Crear la cuenta `storeapi_test`@`localhost` con contraseña propia y conceder únicamente SELECT, INSERT, UPDATE, DELETE sobre `tienda_test.*`. No conceder permisos sobre la base de desarrollo.

Desde la raíz, si todavía no existe el archivo privado, `Copy-Item backend/.env.test.example backend/.env.test` y editar la contraseña. Mantener NODE_ENV=test, PORT=0, DB_NAME=tienda_test y DB_USER=storeapi_test. El runner valida la identidad de cada conexión utilizada para limpiar y restablece cuatro tablas antes de cada prueba; no usar datos reales en ese esquema. El orden es detalle_ventas, ventas, usuarios, productos y luego las fixtures de productos.

Después de npm ci y una vez configurados los dos archivos privados, ejecutar `npm --prefix backend run config:jwt` para generar las claves JWT independientes. No compartirlas.

Ejecutar `npm --prefix backend run test:integration`. Se esperan 112 pruebas (82 funcionales adaptadas a JWT + 8 de registro + 8 de login + 12 de autorización + 2 de sesión web) ejecutadas secuencialmente. La suite carga sus fixtures automáticamente; no importar seed.test.sql manualmente. Las pruebas funcionales y de autorización crean usuarios de prueba con roles definidos directamente en tienda_test, tras verificar la conexión, y emiten JWT de prueba para evitar repetir login en cada caso. Las pruebas de registro/login siguen utilizando el flujo HTTP real. No ejecutar dos suites paralelas contra la misma base de pruebas.

Las pruebas de frontend y contrato usan simulaciones, no un navegador real. El contrato de negocio inyecta el principal autorizado; la autenticación se comprueba con las rutas HTTP de las suites aisladas y reales. Las pruebas aisladas de backend no requieren MySQL; las pruebas de autenticación HTTP utilizan bcrypt real, JWT real (en los casos de login) y un pool simulado. Pendientes: REG-007 a REG-010 (32 casos de la matriz), pruebas funcionales de navegador y revisión de accesibilidad. Consultar [AUTENTICACION.md](AUTENTICACION.md) para los nuevos casos.

## Resultados

- Base previa confirmada por Felipe: 144 pruebas backend, 37 frontend/contrato, 82 integración; total 263.
- IMP-008.2: 182 backend, 37 frontend/contrato y 90 integración real aprobadas por Felipe; total 309. Commit b620a20 en feature/auth.
- IMP-008.3: 229 backend, 37 frontend/contrato y 98 integración real aprobadas por Felipe; total 364, commit 4363285.
- IMP-008.4/008.5: 246 backend y 37 frontend/contrato aprobadas en entorno de preparación, 0 vulnerabilidades informadas por npm audit. 110 integración real confirmadas en Windows, total 393, commit 1732e02.

- IMP-008.6: 256 backend (10 WEB-HTTP nuevas), 44 frontend/contrato (7 WEB-FRONT nuevas), 112 MySQL esperadas (2 WEB-REAL nuevas). Total esperado 412. Las 300 pruebas sin MySQL pasan durante la preparación, npm audit 0. Posteriormente confirmado por el autor en Windows: 412/412 y 14/14 comprobaciones funcionales manuales (cliente y administrador).

## Pruebas manuales de sesión web (local, sin pagos)

Detener el backend antiguo y Live Server. Arrancar desde la raíz con `npm --prefix backend start`. Abrir únicamente `http://localhost:3000/`. Usar cuentas ficticias y productos demo, no datos reales.

| Caso | Acción | Resultado esperado |
|---|---|---|
| WEB-MAN-001 | Visitar tienda, añadir un producto con stock, finalizar sin sesión | Aviso de iniciar sesión; carrito intacto; menú admin oculto |
| WEB-MAN-002 | Mi cuenta, registrar cliente ficticio con contraseña válida, iniciar sesión | Perfil cliente; contraseña no visible; al recargar sesión persiste |
| WEB-MAN-003 | Volver a tienda y confirmar compra demo | Venta confirmada; stock disminuye; carrito se vacía |
| WEB-MAN-004 | Mi cuenta, Mis compras, Ver detalle | Solo compra del cliente, detalle y total visibles |
| WEB-MAN-005 | Acceder a /admin.html con cliente | Mensaje de permiso, panel oculto |
| WEB-MAN-006 | Cerrar sesión, abrir historial/admin; volver con Atrás | Datos privados no disponibles. Menú admin oculto. |
| WEB-MAN-007 | Crear cuenta admin local separada siguiendo AUTENTICACION.md, login, agregar/editar/eliminar un producto demo | Panel visible solo admin; CRUD funciona; admin no compra; historial global visible |
| WEB-MAN-008 | Ver herramientas DevTools, Application/Storage, Cookies | Cookie hwuc_session HttpOnly, SameSite Strict, Path /api; ni JWT ni password en Local/Session Storage. No copiar valor de cookie. |
| WEB-MAN-009 | Tras 15 minutos, volver a intentar operación protegida | 401, solicitar login y ocultar datos privados; no reenviar compra de forma automática |
| WEB-MAN-010 | Teclado (Tab/Enter), ancho móvil | Etiquetas, focos y estado legibles; formularios en una columna |

Las pruebas automatizadas de navegador quedan pendientes: el entorno de preparación no dispone de Chromium ejecutable. Las pruebas HTTP verifican respuestas reales de Express, no el comportamiento visual.

## IMP-008.7/008.8 — Candidata v0.2.0

- 271 pruebas aisladas de backend aprobadas en preparación (256 anteriores + 12 de seguridad + 3 de revisión de publicación). Se prueban la expiración y revocación de sesión, rotación de identificador, límites de capacidad, cabeceras, Host, JSON y mecanismos de abuso/acceso.
- 44 pruebas frontend y contrato aprobadas; 112 MySQL reales aprobadas en Windows (los casos de sesión existentes amplían sus aserciones contra reutilización y reactivación). Total confirmado: 427; npm audit informó 0 vulnerabilidades y el verificador de publicación no reportó bloqueos ni avisos.
- El verificador de publicación tiene pruebas con repositorios Git temporales y secretos ficticios. No reemplaza la auditoría humana del historial.
- Nueva revisión breve en navegador, después de reiniciar Express: catálogo y estilos; registro/login; recarga; carrito/compra/historial propio; admin y CRUD de un producto demo; cierre y acceso privado denegado; reinicio invalidando la sesión; probar Tab y ancho móvil. Confirmar que la consola no muestra bloqueos CSP de recursos requeridos. Usar cuentas ficticias y evitar credenciales/valores de cookie en capturas.
- Pendientes: casos REG-007 a REG-010 y ROB restantes, revisión completa de accesibilidad, automatización de navegador y CI/CD. No equivalen a una certificación de seguridad.

### Corrección de arranque

Se corrigió el acceso prematuro a server.address() cuando
Express 5 no consigue abrir el puerto.

- ARR-001: arranque correcto del servidor en loopback.
- ARR-002: manejo correcto del error EADDRINUSE cuando
  el puerto está ocupado.

### Resultados finales — v0.2.0

| Suite | Ejecutadas | Aprobadas | Fallidas |
|---|---:|---:|---:|
| Backend | 273 | 273 | 0 |
| Integración real con MySQL | 112 | 112 | 0 |
| Frontend y contrato | 44 | 44 | 0 |
| **Total** | **429** | **429** | **0** |

Resultados confirmados en Windows con MySQL real.

- Auditoría de dependencias: 0 vulnerabilidades informadas.
- Verificador de publicación: 0 bloqueos y 0 avisos.
- Arranque del servidor: correcto.
- Revisión funcional automatizada: aprobada.
- Revisión funcional manual: aprobada.
