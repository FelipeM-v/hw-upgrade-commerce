# Pruebas de integración con MySQL

Crear un esquema dedicado `tienda_test` en MySQL 8. Seleccionarlo y ejecutar `backend/database/schema.sql` una sola vez si es una instalación nueva. En un esquema existente previo a IMP-008.1, aplicar una sola vez `backend/database/migrations/001_usuarios.sql` como administrador tras revisar la base seleccionada. No repetir la migración si ya existe la tabla usuarios y la relación de ventas.

Crear la cuenta `storeapi_test`@`localhost` con contraseña propia y conceder únicamente SELECT, INSERT, UPDATE, DELETE sobre `tienda_test.*`. No conceder permisos sobre la base de desarrollo.

Desde la raíz, si todavía no existe el archivo privado, `Copy-Item backend/.env.test.example backend/.env.test` y editar la contraseña. Mantener NODE_ENV=test, PORT=0, DB_NAME=tienda_test y DB_USER=storeapi_test. El runner valida la identidad de cada conexión utilizada para limpiar y restablece cuatro tablas antes de cada prueba; no usar datos reales en ese esquema. El orden es detalle_ventas, ventas, usuarios, productos y luego las fixtures de productos.

Después de npm ci y una vez configurados los dos archivos privados, ejecutar `npm --prefix backend run config:jwt` para generar las claves JWT independientes. No compartirlas.

Ejecutar `npm --prefix backend run test:integration`. Se esperan 110 pruebas (82 funcionales adaptadas a JWT + 8 de registro + 8 de login + 12 de autorización) ejecutadas secuencialmente. La suite carga sus fixtures automáticamente; no importar seed.test.sql manualmente. Las pruebas funcionales y de autorización crean usuarios de prueba con roles definidos directamente en tienda_test, tras verificar la conexión, y emiten JWT de prueba para evitar repetir login en cada caso. Las pruebas de registro/login siguen utilizando el flujo HTTP real. No ejecutar dos suites paralelas contra la misma base de pruebas.

Las pruebas de frontend y contrato usan simulaciones, no un navegador real. El contrato de negocio inyecta el principal autorizado; la autenticación se comprueba con las rutas HTTP de las suites aisladas y reales. Las pruebas aisladas de backend no requieren MySQL; las pruebas de autenticación HTTP utilizan bcrypt real, JWT real (en los casos de login) y un pool simulado. Pendientes: REG-007 a REG-010 (32 casos de la matriz), pruebas funcionales de navegador y revisión de accesibilidad. Consultar [AUTENTICACION.md](AUTENTICACION.md) para los nuevos casos.

## Resultados

- Base previa confirmada por Felipe: 144 pruebas backend, 37 frontend/contrato, 82 integración; total 263.
- IMP-008.2: 182 backend, 37 frontend/contrato y 90 integración real aprobadas por Felipe; total 309. Commit b620a20 en feature/auth.
- IMP-008.3: 229 backend, 37 frontend/contrato y 98 integración real aprobadas por Felipe; total 364, commit 4363285.
- IMP-008.4/008.5: 246 backend y 37 frontend/contrato aprobadas en entorno de preparación, 0 vulnerabilidades informadas por npm audit. 110 integración real esperadas, pendientes de validación en Windows. Total previsto 393.
