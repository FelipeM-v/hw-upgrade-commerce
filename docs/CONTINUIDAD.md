# HwUpgradeCommerce — continuidad técnica

Proyecto de portafolio full stack de hardware y periféricos; simulación de comercio electrónico sin pagos reales.

## Arquitectura y entornos

- Node.js, Express, MySQL 8, JavaScript ES Modules, HTML y CSS; MySQL/InnoDB con consultas parametrizadas y compra transaccional.
- `backend/`, `frontend/`, `tests/`, `docs/`, `scripts/`. La interfaz y la API REST se sirven por el mismo origen local.
- Base de demostración separada de `tienda_test` y usuario `storeapi_test` con permisos CRUD exclusivos sobre pruebas. Validación de identidad SQL y reset transaccional. No usar bases con información real.
- Validación de límites monetarios enteros CLP, inventario e IDs; errores estructurados. Las sesiones web usan un identificador opaco revocable y clientes API usan JWT Bearer de 15 minutos.
- `main` contiene la versión inicial v0.1.0; `feature/auth` reúne las mejoras de autenticación. La candidata v0.2.0 requiere validación final, PR, etiqueta y revisión antes de hacer el repositorio público.

## Roadmap

| Bloque | Estado |
|---|---|
| IMP-001 a IMP-006 | API REST, catálogo, compra, frontend modular, validación y contrato |
| IMP-007 / 007.9.6 | BD aislada, fixtures, reset protegido, regresión REG-001 a REG-006 |
| PORT-001 / v0.1.0 | Reorganización backend/frontend, GitHub y primera etiqueta |
| IMP-008.1 | Usuarios y relación de ventas; migración 001 |
| IMP-008.2 | Registro cliente, bcrypt |
| IMP-008.3 | Login y JWT |
| IMP-008.4/008.5 | Roles, autorización, propiedad de ventas |
| IMP-008.6 | Interfaz de cuenta, sesión web, historial propio y administración; 412 pruebas y 14 comprobaciones manuales aprobadas |
| IMP-008.7 | Completado: sesiones revocables, controles de abuso, cabeceras de seguridad, CSP y pruebas automatizadas |
| IMP-008.8 | Validación automatizada completada: 429 pruebas aprobadas, corrección de arranque y verificación de publicación sin bloqueos ni avisos. PR, etiqueta v0.2.0 y publicación pendientes |
| IMP-009 / v0.3.0 | Mejorar navegación, carrito lateral, catálogo, imágenes autorizadas y responsive |
| IMP-010 / v1.0.0 | Consolidación, accesibilidad, pruebas y portafolio |
| IMP-011 / v1.1.0 | Despliegue seguro con infraestructura de demostración aislada |
| IMP-012 / v2.0.0 | Frontend React reutilizando API REST |
| IMP-013 | TypeScript, pruebas de navegador y CI/CD |

No declarar cobertura completa: REG-007 a REG-010, casos frontend restantes y ROB-001 a ROB-005 aún requieren revisión. ROB-006 ya comprobado. Las etapas 6–10 del roadmap original son robustez/accesibilidad, autenticación/seguridad, portafolio, React y tecnologías avanzadas.

## Continuar

Ejecutar las pruebas de [PRUEBAS.md](PRUEBAS.md), consultar [AUTENTICACION.md](AUTENTICACION.md) y seguir [PUBLICACION.md](PUBLICACION.md). La nueva versión no requiere cambios de MySQL, dependencias ni credenciales. Antes de un despliegue, revisar explícitamente los límites de las sesiones en memoria, HTTPS, abuso, privacidad, infraestructura y configuración del entorno.
