# HwUpgradeCommerce — continuidad IMP-008.2
Fecha de preparación: 15 de diciembre de 2026.

## Objetivo profesional
Felipe Maripangue estudia Técnico en Análisis y Programación Computacional (IACC, Chile), busca práctica profesional en desarrollo web o full stack en Santiago. El proyecto es un ecommerce demostrativo de hardware, accesorios y periféricos para PC. Debe servir como portafolio profesional y como ejercicio de aprendizaje; avanzar en bloques comprobables, no sobreextender pruebas antes de entregar funcionalidades útiles. No hay pagos reales.

## Repositorio y entorno
- Repositorio: https://github.com/FelipeM-v/hw-upgrade-commerce
- En Windows: C:\Users\Felipe\Desktop\hw-upgrade-commerce
- `main`: primera versión publicada en GitHub, tag v0.1.0, commit inicial 6c49bbd.
- Rama de trabajo: `feature/auth`; IMP-008.1 fue aplicado a ambas bases y subido a esta rama (según conversación previa). Mantener main estable. No fusionar hasta verificar la autenticación completa.
- Node.js 24 y npm 11 locales, Express 5, mysql2, dotenv, cors; bcrypt 6.0.0 agregado en IMP-008.2. Frontend JavaScript ES modules, HTML y CSS; React se planifica como segunda versión.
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
| IMP-008.2 | Archivos de registro, bcrypt, pruebas y reset actualizado preparados, pendientes de aplicar en Windows y commit |
| IMP-008.3 | Login y JWT |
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

## IMP-008.2
Base de preparación: respaldo HwUpgradeCommerce-PORT-001.zip y esquema/migración IMP-008.1 recuperados de los archivos guardados; no se editó el repositorio remoto ni la instalación Windows.

Nuevo endpoint POST /api/auth/registro, body nombre/email/password. Validador, middleware, controlador, servicio, rutas y bcrypt con costo 12. Registro de clientes; rol/activo forzados en SQL. Email UNIQUE maneja duplicados; password no pasa al JSON. Todavía no existe login ni autorización; no exponer a Internet. Ver docs/AUTENTICACION.md.

- Antes: 263 pruebas verificadas en Windows (144 backend, 37 frontend/contrato, 82 integración).
- Ahora: 182 backend y 37 frontend/contrato verificadas en entorno de preparación, 0 vulnerabilidades informadas por npm audit. Ocho casos nuevos de MySQL real preparados, 90 esperadas en total; no han sido ejecutados en MySQL de Felipe.
- Total previsto si todas pasan: 309. No declarar todavía 309 aprobadas.
- Tras aplicar parche: npm ci, npm test, npm run test:integration y npm audit en backend; desde raíz node --test frontend/tests/imp005.test.mjs tests/contrato.test.mjs.
- Revisar git status, git diff, que .env y .env.test no estén versionados y hacer commit `feat(auth): add customer registration with bcrypt` en feature/auth solo si todo pasa.
- Siguiente: IMP-008.3 login + JWT, conservando contrato, política de password, entorno separado y pruebas. Verificar requisitos de secretos antes de añadirlos a ejemplos; jamás publicar credenciales reales. No asumir que registro equivale a autenticación completa.
