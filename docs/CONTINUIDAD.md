# HwUpgradeCommerce — continuidad IMP-008.3
Fecha de preparación: 15 de diciembre de 2026.

## Objetivo profesional
Felipe Maripangue estudia Técnico en Análisis y Programación Computacional (IACC, Chile), busca práctica profesional en desarrollo web o full stack en Santiago. El proyecto es un ecommerce demostrativo de hardware, accesorios y periféricos para PC. Debe servir como portafolio profesional y como ejercicio de aprendizaje; avanzar en bloques comprobables, no sobreextender pruebas antes de entregar funcionalidades útiles. No hay pagos reales.

## Repositorio y entorno
- Repositorio: https://github.com/FelipeM-v/hw-upgrade-commerce
- En Windows: C:\Users\Felipe\Desktop\hw-upgrade-commerce
- `main`: primera versión publicada en GitHub, tag v0.1.0, commit inicial 6c49bbd.
- Rama de trabajo: `feature/auth`; IMP-008.1 fue aplicado a ambas bases y subido a esta rama. IMP-008.2 publicado en b620a20 (feature/auth) con 309 pruebas aprobadas en Windows. Mantener main estable. No fusionar hasta verificar la autenticación completa.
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
| IMP-008.3 | Login y JWT; preparado, pendiente de aplicar y validar en Windows |
| IMP-008.4 | Middleware de autenticación y autorización por rol |
| IMP-008.5 | Protección de endpoints de administración/compras/historial y asociación de ventas a usuario |
| IMP-008.6 | Interfaz de registro/login y sesión; gestión de permisos |
| IMP-008.7 | Regresión completa de autenticación, controles de abuso y revisión de seguridad |
| IMP-008.8 | PR feature/auth → main, revisión/merge y tag v0.2.0 |
| IMP-009 | Mejorar tienda visual, navegación, carrito lateral, imágenes propias/autorizadas, catálogo y diseño responsive; v0.3.0 |
| IMP-010 | Portafolio GitHub: README, capturas, documentación y primera versión pública adecuada, v1.0.0 |
| IMP-011 | Demo desplegada solo después de verificar seguridad, aislamiento y permisos |
| IMP-012 | Segunda versión frontend React reutilizando API |
| IMP-013 | TypeScript, pruebas de navegador, automatización CI/CD y evolución técnica |

La numeración posterior es un plan de continuidad y puede ajustarse a la búsqueda de práctica. Etapas originales 6–10: robustez/accesibilidad, autenticación, portafolio, React, tecnologías avanzadas.

Pendientes de regresión anterior: REG-007 a REG-010 (32 casos), revisión de 63 casos frontend de la matriz y ROB-001 a ROB-005 según planificación anterior; ROB-006 comprobado. Revisar vigencia de la matriz antes de declarar cobertura completa.

## IMP-008.2 (completado)
El endpoint POST /api/auth/registro registra clientes, con nombre/email/password y bcrypt costo 12. Rol cliente/activo true forzados en SQL; email UNIQUE, errores estructurados y respuesta sin secretos. Ver docs/AUTENTICACION.md.

Felipe confirmó 182 backend, 37 frontend/contrato y 90 integración real, sin fallos ni vulnerabilidades informadas por npm audit. Commit b620a20 publicado en feature/auth.

## IMP-008.3
Base de preparación: copia local de los 16 archivos del parche anterior IMP-008.2, más respaldo PORT-001 y migración ya recuperada. No se modificó el repositorio remoto ni el equipo Windows.

Nuevo endpoint POST /api/auth/login. Entrada email/password; busca usuario con consulta preparada, verifica bcrypt y activo. Credenciales erróneas, email inexistente y cuenta inactiva comparten respuesta 401. Hash ficticio de costo 12 reduce diferencias obvias de tiempo con cuentas inexistentes. Respuesta 200: usuario mínimo, token, tipoToken Bearer, expiraEn 900. Perfil toma rol de MySQL; token HS256 solo sub, iat, exp, iss y aud (sin rol ni correo), header hwuc-access+jwt.

Nuevas claves privadas JWT_SECRET de 64 caracteres hex (32 bytes) exigidas en configuración. Generar independientemente en backend/.env y backend/.env.test mediante npm run config:jwt, que no imprime ni reemplaza secretos válidos. .env.example/.env.test.example solo contienen placeholder vacío. No copiar credenciales ni versiones reales de archivos dotenv a GitHub. Modo test no hereda configuraciones de desarrollo. No se modifica SQL, fixtures ni frontend.

- Base verificada por Felipe: 309 pruebas; commit b620a20.
- Preparación: 229 backend aisladas, 37 frontend/contrato aprobadas (266); npm ci correcto; 0 vulnerabilidades informadas por npm audit. Las 98 pruebas de integración real (90 previas + 8 de login) pendientes de ejecución en Windows. Total previsto: 364.
- Tras aplicar parche: npm ci, npm run config:jwt, npm test, npm run test:integration, npm audit en backend; desde raíz node --test frontend/tests/imp005.test.mjs tests/contrato.test.mjs.
- Revisar git status, git diff --cached --check y git ls-files backend/.env backend/.env.test; commit solo si todas pasan: feat(auth): add JWT login. Push exclusivamente feature/auth.
- Próxima etapa IMP-008.4: middleware de autenticación, autorización por rol y endpoint de perfil autenticado; verificar token y consultar rol/estado actual de usuario en MySQL. Luego IMP-008.5 proteger administración, compras y ventas, asociar ventas al usuario. IMP-008.6 interfaz de login/registro y sesión sin exponer credenciales.
- Todavía no hay autorización efectiva, refresh token, revocación, HTTPS ni límites antiabuso. El servidor debe permanecer local; no hacer merge ni desplegar antes de validar la autenticación completa. Revisar elección bcrypt vs Argon2id para un futuro despliegue.
