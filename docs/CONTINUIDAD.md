# HwUpgradeCommerce — continuidad IMP-008.6
Fecha de preparación: 20 de diciembre de 2026.

## Objetivo profesional
Felipe Maripangue estudia Técnico en Análisis y Programación Computacional (IACC, Chile), busca práctica profesional en desarrollo web o full stack en Santiago. El proyecto es un ecommerce demostrativo de hardware, accesorios y periféricos para PC. Debe servir como portafolio profesional y como ejercicio de aprendizaje; avanzar en bloques comprobables, no sobreextender pruebas antes de entregar funcionalidades útiles. No hay pagos reales.

## Repositorio y entorno
- Repositorio: https://github.com/FelipeM-v/hw-upgrade-commerce
- En Windows: C:\Users\Felipe\Desktop\hw-upgrade-commerce
- `main`: primera versión publicada en GitHub, tag v0.1.0, commit inicial 6c49bbd.
- Rama de trabajo: `feature/auth`; IMP-008.1 fue aplicado a ambas bases y subido a esta rama. IMP-008.2 publicado en b620a20 (feature/auth) con 309 pruebas aprobadas en Windows; IMP-008.3 publicado en 4363285 y 364 pruebas aprobadas. Mantener main estable. No fusionar hasta verificar la autenticación completa.
- Node.js 24 y npm 11 locales, Express 5, mysql2, dotenv, cors; bcrypt 6.0.0 agregado en IMP-008.2 y jsonwebtoken 9.0.3 en IMP-008.3. Frontend JavaScript ES modules, HTML y CSS; React se planifica como segunda versión.
- backend/, frontend/, tests/contrato.test.mjs, docs/.
- MySQL 8 InnoDB: `tienda` desarrollo, `tienda_test` pruebas con cuenta `storeapi_test@localhost` de permisos CRUD exclusivos. .env y .env.test privados dentro de backend y no versionados; .env.example y .env.test.example sí.
- Configuración de pruebas exige NODE_ENV=test e identidad SQL DATABASE()/CURRENT_USER(); reset protegido, sin TRUNCATE y sin tocar la base de desarrollo.
- Catálogo CRUD, carrito localStorage, compra transaccional y conservación de historial/detalle de venta. Contrato de importes en CLP enteros; nombre de producto 1–100, precio 1–9.999.999, stock 0–100.000, cantidad 1–100, ID hasta 2.147.483.647, subtotal/total 1–99.999.999; errores estructurados `{error:{codigo,mensaje}}`.

## Estado del trabajo
| Bloque | Estado |
|---|---|
| IMP-001 a IMP-006 | Backend validado y robustecido, frontend modular, validaciones y contrato |
| IMP-007 / 007.9.6 | BD aislada, fixtures, reset, casos de regresión REG-001 a REG-006 |
| PORT-001 | Reorganización backend/frontend, GitHub main, v0.1.0 |
| IMP-008.1 | Migración usuarios y FK ventas.usuario_id aplicada en tienda y tienda_test; validación por Felipe |
| IMP-008.2 | Registro de clientes, bcrypt, pruebas, reset; verificado y publicado en feature/auth (b620a20) |
| IMP-008.3 | Login y JWT; verificado y publicado 4363285 |
| IMP-008.4 | Middleware de autenticación, autorización por rol y perfil; verificado y publicado en 1732e02 |
| IMP-008.5 | Protección de endpoints, propiedad de ventas; verificado junto a IMP-008.4 y publicado en 1732e02 |
| IMP-008.6 | Interfaz de registro/login/logout, perfil, historial, sesión cookie; parche listo, pendiente de validación local |
| IMP-008.7 | Regresión completa de autenticación, controles de abuso y revisión de seguridad |
| IMP-008.8 | PR feature/auth → main, tag v0.2.0, README/capturas y auditoría de secretos antes de publicar repositorio |
| IMP-009 | Mejorar tienda visual, navegación, carrito lateral, imágenes propias/autorizadas, catálogo y diseño responsive; v0.3.0 |
| IMP-010 | Consolidación de portafolio y primera versión estable v1.0.0 |
| IMP-011 | Demo desplegada solo después de verificar seguridad, aislamiento y permisos |
| IMP-012 | Segunda versión frontend React reutilizando API |
| IMP-013 | TypeScript, pruebas de navegador, automatización CI/CD y evolución técnica |

La numeración posterior es un plan de continuidad y puede ajustarse a la búsqueda de práctica. Etapas originales 6–10: robustez/accesibilidad, autenticación, portafolio, React, tecnologías avanzadas.

Pendientes de regresión anterior: REG-007 a REG-010 (32 casos), revisión de 63 casos frontend de la matriz y ROB-001 a ROB-005 según planificación anterior; ROB-006 comprobado. Revisar vigencia de la matriz antes de declarar cobertura completa.

## IMP-008.2 (completado)
El endpoint POST /api/auth/registro registra clientes, con nombre/email/password y bcrypt costo 12. Rol cliente/activo true forzados en SQL; email UNIQUE, errores estructurados y respuesta sin secretos. Ver docs/AUTENTICACION.md.

Felipe confirmó 182 backend, 37 frontend/contrato y 90 integración real, sin fallos ni vulnerabilidades informadas por npm audit. Commit b620a20 publicado en feature/auth.

## IMP-008.3 (completado)
POST /api/auth/login, JWT HS256 15 minutos, claims sub/iat/exp/iss/aud, sin rol/contraseña/email. Normalización de email, bcrypt.compare, cuenta activa y respuesta 401 genérica. Verificación estricta en utils/tokens.js. Claves privadas independientes de 32 bytes hex (JWT_SECRET) generadas mediante npm run config:jwt; el archivo .env de Felipe necesitaba agregar NODE_ENV=development, ya corregido. .env.test declara NODE_ENV=test. No subir claves a GitHub. Felipe confirmó 229 backend, 37 frontend/contrato y 98 integración real, total 364. Commit 4363285 publicado en feature/auth; .vscode/ apareció no versionada y no se incluyó en el commit.

## IMP-008.4 e IMP-008.5 (entrega conjunta)
Base de preparación: código local equivalente al parche IMP-008.3 aplicado y verificado por Felipe. No se accedió al equipo Windows ni se modificó el remoto.

- Nuevo middleware autenticar: Authorization: Bearer, verifica JWT, consulta el usuario por ID en cada solicitud, exige activo=1 y rol conocido. res.locals.usuario contiene id/nombre/email/rol sin hash. Middleware autorizarRoles: 401 autenticación requerida; 403 acceso denegado.
- GET /api/auth/me: perfil propio autenticado.
- GET productos público; POST/PUT/DELETE productos solo admin. POST compras solo cliente; venta persiste FK usuario_id desde identidad autenticada dentro de la transacción (no desde body).
- GET ventas e ID: admin todas, cliente propias únicamente, 404 indistinguible en venta ajena o inexistente. usuario_id añadido a respuesta del historial; ventas anteriores con NULL visibles solo admin, sin alterar datos antiguos.
- No hay migraciones nuevas ni dependencias nuevas. Contratos de negocio adaptados (principal autorizado inyectado en simulación); regresión MySQL obtiene actores temporales y tokens de prueba con identidad SQL comprobada.
- Resultados en entorno de preparación: 246 backend, 37 frontend/contrato aprobadas (283), npm audit 0 vulnerabilidades. 110 integración real confirmadas por Felipe; total 393 aprobadas, npm audit 0. Commit 1732e02 publicado en feature/auth.
- Aplicar parche usando git apply --check --index y git apply --index desde feature/auth. No repetir npm ci ni config:jwt si IMP-008.3 está instalada y configurada. Ejecutar todas las pruebas y confirmar que .env y .env.test no están versionados. Commit sugerido feat(auth): enforce roles and sales ownership. Push sin fusionar.
- En esta etapa el frontend todavía no adjuntaba JWT y compras/administración recibían 401. IMP-008.6 resuelve esto sin restaurar acceso público: interfaz de registro/login/logout, estado de sesión, llamadas autenticadas, restricción de menú, gestión 401/403 y presentación de historial. Después IMP-008.7 controles antiabuso, sesión, seguridad y accesibilidad; IMP-008.8 PR y publicación.
- Crear cuenta administrativa demo solo mediante operación local deliberada y autorizada de MySQL (promoción de cuenta específica); registro público jamás otorga admin. Las pruebas crean sus propios usuarios de prueba. No desplegar hasta revisar HTTPS, rate limiting, CORS, política de sesión, UI y seguridad general.

## IMP-008.6 (entrega pendiente de instalar)
- Base exacta: feature/auth `1732e02`, confirmada por Felipe el 20 de diciembre de 2026, 393 pruebas aprobadas.
- Express sirve index, admin y nueva cuenta.html, CSS y JS. Abrir localhost:3000; no usar Live Server o servir frontend aparte. No cambiar credenciales ni ejecutar migraciones. CORS abierto eliminado (dependencia no retirada para conservar lockfile).
- Cookie HttpOnly, SameSite Strict, Path=/api, 900s, Secure en producción; Origin local exacto para login/logout y mutaciones por cookie. Bearer permanece compatible. Sin revocación inmediata; uso local solamente. Sesión y rol se verifican con GET /api/auth/me. Datos privados ocultos al salir o cambiar identidad; carrito se conserva en navegador, no asociado a cuenta.
- Registro y login en cuenta.html, cierre de sesión, perfil e historial propio, panel admin restringido y CRUD incluidos. Historial modular compartido. Sin rediseño completo ni carrito lateral todavía.
- 256 backend y 44 frontend/contrato pasan (300); 112 MySQL esperadas y pendientes en Windows, total previsto 412. npm audit 0. Pruebas visuales manuales pendientes: Chromium no estaba instalado en entorno de preparación.
- Próximo: aplicar ZIP con git apply --check --index y git apply --index, ejecutar las tres suites + audit, recorrido manual de docs/PRUEBAS.md, confirmar y commit `feat(auth): integrate web sessions and account interface`. Mantener main estable.
- Urgencia profesional: publicar código en GitHub con v0.2.0 al cerrar IMP-008.8, sin esperar React ni desplegar la app. Prioridad .7 revisión seguridad; .8 PR, README, capturas y revisar historial de todas las ramas/tags para secretos o información innecesaria ANTES de visibilidad pública. La documentación histórica contiene contexto personal de continuidad y conviene revisarla (incluido historial; eliminar del último commit no borra versiones anteriores).
