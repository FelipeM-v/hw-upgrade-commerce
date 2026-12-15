# Pruebas de integración con MySQL

Crear un esquema dedicado `tienda_test` en MySQL 8. Seleccionarlo y ejecutar `backend/database/schema.sql` una sola vez. Crear la cuenta `storeapi_test`@`localhost` con contraseña propia y conceder únicamente SELECT, INSERT, UPDATE, DELETE sobre `tienda_test.*`. No conceder permisos sobre la base de desarrollo.

Desde la raíz, `Copy-Item backend/.env.test.example backend/.env.test` y editar la contraseña. Mantener NODE_ENV=test, PORT=0, DB_NAME=tienda_test y DB_USER=storeapi_test. El runner verifica la identidad de la conexión y restablece las tres tablas antes de cada prueba; no usar datos reales en ese esquema.

Ejecutar `npm --prefix backend run test:integration`. Se esperan 82 pruebas. La suite carga sus fixtures automáticamente; no importar seed.test.sql manualmente.

Las pruebas de frontend y contrato usan simulaciones, no un navegador real. Las pruebas aisladas de backend no requieren MySQL. Pendientes: REG-007 a REG-010 (32 casos de la matriz), pruebas funcionales de navegador y revisión de accesibilidad.
