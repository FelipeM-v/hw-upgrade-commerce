# HwUpgradeCommerce — HW Upgrade

E-commerce full stack de hardware y periféricos de PC. Proyecto de portafolio de Felipe Maripangue, orientado al desarrollo web y al diseño de APIs REST.

**Estado: v0.1.0 (versión inicial de desarrollo).** Proyecto en evolución; ejecución local, sin despliegue público.

## Funcionalidades

- Catálogo con búsqueda y filtro de disponibilidad.
- Carrito persistido en localStorage y compra simulada (sin pagos reales).
- Administración local de productos: creación, edición y eliminación.
- Historial y detalle de ventas; actualización transaccional de stock.
- Validación de entradas, límites monetarios en CLP y errores estructurados.

## Tecnologías y arquitectura

HTML, CSS, JavaScript ES Modules, Node.js, Express, MySQL 8, mysql2 y node:test.

```mermaid
flowchart LR
    A[Frontend HTML CSS JS] -->|fetch HTTP JSON| B[Express rutas y middleware]
    B --> C[Controladores y validadores]
    C --> D[(MySQL InnoDB)]
```

`backend/` contiene la API, esquema SQL y pruebas; `frontend/` la interfaz; `tests/` las pruebas de contrato y `docs/` la documentación técnica.

## Instalación local (Windows / PowerShell)

Requisitos: Node.js 22 o 24, npm, MySQL 8 y Python 3 para servir el frontend (o Live Server en VS Code).

1. Abre la carpeta del repositorio. En MySQL Workbench crea un esquema nuevo `hw_upgrade_demo` y selecciónalo. Ejecuta `backend/database/schema.sql` y luego `backend/database/seed.demo.sql` una sola vez. No ejecutes estos scripts sobre una base existente con datos.
2. Crea un usuario local de aplicación con contraseña propia y permisos SELECT, INSERT, UPDATE, DELETE únicamente sobre `hw_upgrade_demo.*`.
3. Desde la raíz del repositorio:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
```

Edita `.env`: configura DB_USER, DB_PASSWORD y DB_NAME=hw_upgrade_demo. Conserva NODE_ENV=development y PORT=3000. Nunca publiques `.env`.

```powershell
npm start
```

En otra terminal, desde la raíz:

```powershell
python -m http.server 5500 --bind 127.0.0.1 --directory frontend
```

Abre http://localhost:5500/ y http://localhost:5500/admin.html. API: http://localhost:3000/api/productos.

## API REST

| Método | Ruta | Operación |
|---|---|---|
| GET | /api/productos | Catálogo |
| GET | /api/productos/:id | Producto |
| POST | /api/productos | Crear |
| PUT | /api/productos/:id | Actualizar |
| DELETE | /api/productos/:id | Eliminar |
| POST | /api/compras | Registrar compra |
| GET | /api/ventas | Historial |
| GET | /api/ventas/:id | Detalle |

Ejemplo de compra: `{"items":[{"id":1,"cantidad":2}]}`. Requiere producto existente con stock suficiente. La API calcula el precio y total en el servidor.

## Pruebas

Desde la raíz:

```powershell
npm --prefix backend test
node --test frontend/tests/imp005.test.mjs tests/contrato.test.mjs
```

Para integración real, sigue [la configuración aislada de MySQL](docs/PRUEBAS.md), luego `npm --prefix backend run test:integration`.

Resultados de PORT-001:

| Suite | Aprobadas | Fallos |
|---|---:|---:|
| Backend aislado | 144 | 0 |
| Frontend | 27 | 0 |
| Contrato | 10 | 0 |
| Integración real MySQL | 82 | 0 |
| Total | 263 | 0 |

Las 181 pruebas aisladas y de contrato se verificaron tras reorganizar el proyecto; las 82 de integración se ejecutaron posteriormente en Windows con MySQL real (2313,2033 ms). Son resultados de ejecuciones separadas, no una medición de cobertura. Quedan pendientes pruebas adicionales de regresión, navegador y accesibilidad.

## Alcance y seguridad

Demostración educativa local: no incluye autenticación, autorización administrativa ni pagos reales. No exponer el backend a Internet. Consultas parametrizadas, transacciones, configuración por entorno y base de pruebas separada. CORS no sustituye autenticación.

## Roadmap

- [x] v0.1.0 — API REST, frontend JavaScript, MySQL y pruebas automatizadas.
- [ ] v0.2.0 — IMP-008: autenticación, usuarios, roles y protección de endpoints.
- [ ] v0.3.0 — IMP-009: navegación, carrito lateral, catálogo comercial y mejoras responsive.
- [ ] v1.0.0 — IMP-010: validación final, accesibilidad, documentación y capturas.
- [ ] v1.1.0 — IMP-011: despliegue seguro.
- [ ] v2.0.0 — IMP-012: frontend React reutilizando la API REST.
- [ ] Futuro — TypeScript y CI/CD.

## Capturas

Pendientes de validación visual. Se incorporarán capturas reales del catálogo, carrito y administración en `docs/screenshots/`.

## Autor

Felipe Maripangue — proyecto personal de desarrollo full stack.
