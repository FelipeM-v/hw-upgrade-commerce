# HwUpgradeCommerce — HW Upgrade

E-commerce full stack de hardware y periféricos de PC. Proyecto de portafolio de Felipe Maripangue, orientado al desarrollo web y al diseño de APIs REST.

**Estado: v0.1.0 es la última versión etiquetada; v0.2.0 está en preparación (IMP-008.6).** Proyecto en evolución; ejecución local, sin despliegue público.

## Funcionalidades

- Catálogo con búsqueda y filtro de disponibilidad.
- Carrito persistido localmente y compra simulada (sin pagos reales).
- Registro de clientes, inicio y cierre de sesión, perfil e historial propio.
- Administración de productos e historial global de ventas, protegidos por rol.
- Compra transaccional e inventario consistente; historial conservado después de eliminar productos.
- Validación de entradas, límites monetarios en CLP y errores estructurados.

## Tecnologías y arquitectura

HTML, CSS, JavaScript ES Modules, Node.js, Express, MySQL 8, mysql2, bcrypt, JWT y node:test.

```mermaid
flowchart LR
    A[Frontend HTML CSS JS] -->|HTTP JSON - mismo origen| B[Express rutas y middleware]
    B --> C[Controladores y servicios]
    C --> D[(MySQL InnoDB)]
```

`backend/` contiene la API, esquema SQL y pruebas; `frontend/` la interfaz; `tests/` las pruebas de contrato y `docs/` la documentación técnica. Express sirve la interfaz y la API desde el mismo origen local; las sesiones del navegador usan una cookie HttpOnly y los clientes API pueden seguir usando Bearer.

## Instalación local (Windows / PowerShell)

Requisitos: Node.js 22 o 24, npm y MySQL 8.

1. En MySQL Workbench, crea un esquema nuevo `hw_upgrade_demo` y selecciónalo. Ejecuta `backend/database/schema.sql` y luego `backend/database/seed.demo.sql` una sola vez. No ejecutes estos scripts sobre una base existente con datos. Si actualizas desde v0.1.0, revisa `backend/database/migrations/001_usuarios.sql` antes de aplicarla una única vez a cada base que corresponda.
2. Crea un usuario local de aplicación con contraseña propia y permisos SELECT, INSERT, UPDATE, DELETE únicamente sobre `hw_upgrade_demo.*`.
3. Desde la raíz del repositorio, para una instalación nueva (no sobrescribas configuraciones existentes):

```powershell
npm --prefix backend ci
Copy-Item backend/.env.example backend/.env
Copy-Item backend/.env.test.example backend/.env.test
```

Edita `backend/.env`: configura DB_USER, DB_PASSWORD y DB_NAME=hw_upgrade_demo. Conserva NODE_ENV=development y PORT=3000. Los dos archivos privados son necesarios para el generador de claves; configura la base de pruebas por separado si ejecutarás integración MySQL. Nunca publiques ninguno de los `.env` reales.

```powershell
npm --prefix backend run config:jwt
npm --prefix backend start
```

Abre **http://localhost:3000/**. Ya no necesitas Live Server ni Python: utiliza el mismo host y puerto para todas las páginas. API: http://localhost:3000/api/productos.

Registra cuentas de cliente en Mi cuenta. Para administración local, crea una cuenta separada y sigue la promoción deliberada por ID documentada en [AUTENTICACION.md](docs/AUTENTICACION.md). No existen credenciales administrativas predeterminadas.

## API REST

| Método | Ruta | Acceso |
|---|---|---|
| POST | /api/auth/registro | Público; crea cliente |
| POST | /api/auth/login | Público; devuelve JWT Bearer |
| POST | /api/auth/sesion | Origen local; cookie HttpOnly |
| POST | /api/auth/sesion/cerrar | Origen local; elimina cookie |
| GET | /api/auth/me | Autenticado |
| GET | /api/productos, /api/productos/:id | Público |
| POST | /api/productos | Admin |
| PUT/DELETE | /api/productos/:id | Admin |
| POST | /api/compras | Cliente |
| GET | /api/ventas, /api/ventas/:id | Admin: todas; cliente: propias |

Ejemplo de compra: `{"items":[{"id":1,"cantidad":2}]}`. Requiere producto existente con stock suficiente. La API calcula el precio y total en el servidor.

## Pruebas

Desde la raíz:

```powershell
npm --prefix backend test
node --test frontend/tests/*.test.mjs tests/contrato.test.mjs
```

Para integración real, sigue [la configuración aislada de MySQL](docs/PRUEBAS.md), luego `npm --prefix backend run test:integration`. La revisión manual de interfaz está en el mismo documento.

### Resultados de pruebas

| Entrega | Backend aislado | Frontend y contrato | MySQL real | Total |
|---|---:|---:|---:|---:|
| PORT-001 (v0.1.0) | 144 | 37 | 82 | 263 aprobadas |
| IMP-008.4/008.5 | 246 | 37 | 110 | 393 aprobadas |
| IMP-008.6 (preparación) | 256 | 44 | 112 pendientes | 300 aprobadas / 412 esperadas |

En PORT-001, las 181 pruebas aisladas y de contrato se verificaron tras reorganizar el proyecto; las 82 de integración se ejecutaron posteriormente en Windows con MySQL real (2313,2033 ms). Las pruebas de IMP-008.4/008.5 fueron confirmadas en Windows. Para IMP-008.6 aún falta verificar la integración MySQL y la interfaz en el equipo local. Los resultados corresponden a ejecuciones separadas, no equivalen a una medición de cobertura total.

## Alcance y seguridad

Demostración local, sin pagos reales ni recuperación/verificación de correo. Cookies HttpOnly/SameSite Strict, comprobación de Origin para operaciones autenticadas por cookie, JWT de 15 minutos, autorización en servidor y SQL parametrizado. Logout elimina la cookie del navegador, pero no revoca un JWT extraído antes de su expiración. No exponer el backend a Internet; todavía faltan controles de abuso, revisión de seguridad y HTTPS para despliegue.

## Roadmap

- [x] v0.1.0 — API REST, frontend JavaScript, MySQL y pruebas automatizadas.
- [ ] v0.2.0 — IMP-008: autenticación, usuarios, roles, protección de endpoints, validación y publicación del repositorio tras revisar secretos y documentación.
- [ ] v0.3.0 — IMP-009: navegación, carrito lateral, catálogo comercial y mejoras responsive.
- [ ] v1.0.0 — IMP-010: validación final, accesibilidad, documentación y capturas.
- [ ] v1.1.0 — IMP-011: despliegue seguro.
- [ ] v2.0.0 — IMP-012: frontend React reutilizando la API REST.
- [ ] Futuro — TypeScript y CI/CD.

## Capturas

Pendientes de validación visual. Se incorporarán capturas reales del catálogo, carrito, Mi cuenta y administración en `docs/screenshots/`.

## Autor

Felipe Maripangue — proyecto personal de desarrollo full stack.
