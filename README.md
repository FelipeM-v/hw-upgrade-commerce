# HwUpgradeCommerce

E-commerce full stack de hardware, accesorios y periféricos de PC. Proyecto personal de portafolio orientado al desarrollo web y al diseño de APIs REST.

**Versión de referencia: v0.2.0 · 429 pruebas automatizadas aprobadas · Demostración local**

La aplicación integra un catálogo de productos, carrito de compras, cuentas de usuario, historial de ventas y administración de inventario. Las compras son simuladas, sin pagos reales.

## Funcionalidades

- Catálogo público con búsqueda y filtro de disponibilidad.
- Carrito persistido en el navegador y compra con validación de stock.
- Registro de clientes, inicio y cierre de sesión y perfil de usuario.
- Historial de compras restringido a su propietario.
- Panel administrativo para crear, modificar y eliminar productos y consultar las ventas.
- Compra transaccional en MySQL: actualización de stock, registro de venta y detalle en una misma transacción.
- Conservación del historial de ventas después de eliminar un producto.
- Validación de entradas, importes en pesos chilenos (CLP) y respuestas de error estructuradas.

## Tecnologías

| Capa | Tecnologías |
| --- | --- |
| Frontend | HTML5, CSS3, JavaScript (ES Modules) |
| Backend | Node.js, Express 5, API REST |
| Base de datos | MySQL 8, InnoDB, mysql2 |
| Autenticación y autorización | bcrypt, JWT Bearer, cookies HttpOnly, sesiones web revocables, roles |
| Pruebas | node:test, integración real con MySQL y pruebas de contrato |
| Control de versiones | Git y GitHub |

## Arquitectura

El frontend y la API se sirven desde el mismo origen local mediante Express. El backend separa rutas, middleware, controladores, servicios, validación y acceso a datos.

```mermaid
flowchart LR
    UI["Frontend: HTML, CSS, JavaScript"] -->|"HTTP / JSON"| API["Express: rutas y middleware"]
    API --> C["Controladores y servicios"]
    C --> DB[("MySQL / InnoDB")]
```

| Directorio | Responsabilidad |
| --- | --- |
| `backend/` | API REST, autenticación, autorización, conexión MySQL y lógica de negocio |
| `backend/database/` | Esquema relacional, migraciones y datos de demostración y prueba |
| `backend/tests/` | Pruebas aisladas y de integración HTTP/MySQL |
| `frontend/` | Interfaz de tienda, cuenta y panel administrativo |
| `frontend/tests/` | Pruebas unitarias de frontend |
| `tests/` | Pruebas de contrato entre frontend y backend |
| `docs/` | Documentación técnica, pruebas y continuidad |
| `scripts/` | Herramientas de revisión del repositorio |

## Instalación local

Requisitos: Node.js 22 o 24, npm y MySQL 8. Los comandos siguientes corresponden a Windows y PowerShell.

### 1. Preparar MySQL

En MySQL Workbench, crea y selecciona un esquema de demostración nuevo llamado `hw_upgrade_demo`:

```sql
CREATE DATABASE hw_upgrade_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE hw_upgrade_demo;
```

Ejecuta, en ese orden y una sola vez, los archivos [schema.sql](backend/database/schema.sql) y [seed.demo.sql](backend/database/seed.demo.sql).

Crea un usuario local de aplicación (por ejemplo, `hw_upgrade_demo_user`) con contraseña propia y únicamente permisos SELECT, INSERT, UPDATE y DELETE sobre `hw_upgrade_demo.*`. No uses root como cuenta de aplicación.

**Si actualizas una instalación anterior:** no vuelvas a ejecutar el esquema ni los datos iniciales sobre una base existente. Revisa la [migración de usuarios](backend/database/migrations/001_usuarios.sql) y aplícala únicamente si corresponde, después de respaldar la base.

### 2. Instalar dependencias y configurar el entorno

```powershell
git clone https://github.com/FelipeM-v/hw-upgrade-commerce.git
cd hw-upgrade-commerce
npm --prefix backend ci
```

Crea los archivos de configuración privados solo si no existen:

```powershell
if (-not (Test-Path backend/.env)) {
    Copy-Item backend/.env.example backend/.env
}
if (-not (Test-Path backend/.env.test)) {
    Copy-Item backend/.env.test.example backend/.env.test
}
```

En `backend/.env`, configura las variables siguientes:

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `development` |
| `PORT` | `3000` |
| `DB_HOST` | `localhost` |
| `DB_PORT` | `3306` (o el puerto de tu MySQL) |
| `DB_USER` | Usuario local de aplicación |
| `DB_PASSWORD` | Contraseña de dicho usuario |
| `DB_NAME` | `hw_upgrade_demo` |
| `JWT_SECRET` | Generada por el comando siguiente; no compartir |

El generador de JWT requiere que existan ambos archivos de entorno. Crea claves independientes manteniendo la configuración local correspondiente:

```powershell
npm --prefix backend run config:jwt
```

Configura la base aislada de pruebas según [PRUEBAS.md](docs/PRUEBAS.md) antes de ejecutar la integración real. No publiques `.env` ni `.env.test`.

### 3. Iniciar la aplicación

```powershell
npm --prefix backend start
```

- **Tienda:** <http://localhost:3000/>
- **API de productos:** <http://localhost:3000/api/productos>

No es necesario iniciar Live Server ni un servidor HTTP independiente. Si el puerto está ocupado (EADDRINUSE), comprueba qué proceso está escuchando y detén únicamente la instancia anterior que corresponda.

Registra una cuenta de cliente desde Mi cuenta. Para acceder a la administración, crea otra cuenta de demostración y sigue la guía de promoción explícita por ID en [AUTENTICACION.md](docs/AUTENTICACION.md). No existen credenciales de administrador predeterminadas.

## API REST

| Método | Ruta | Acceso |
| --- | --- | --- |
| POST | `/api/auth/registro` | Público; registro de cliente |
| POST | `/api/auth/login` | Público; devuelve JWT Bearer |
| POST | `/api/auth/sesion` | Origen local; crea sesión web con cookie HttpOnly |
| POST | `/api/auth/sesion/cerrar` | Origen local; revoca sesión web y elimina cookie |
| GET | `/api/auth/me` | Usuario autenticado |
| GET | `/api/productos` | Público |
| GET | `/api/productos/:id` | Público |
| POST | `/api/productos` | Administrador |
| PUT | `/api/productos/:id` | Administrador |
| DELETE | `/api/productos/:id` | Administrador |
| POST | `/api/compras` | Cliente |
| GET | `/api/ventas` | Administrador: todas; cliente: propias |
| GET | `/api/ventas/:id` | Administrador: todas; cliente: propias |

Ejemplo de cuerpo JSON para una compra:

```json
{
  "items": [
    {
      "id": 1,
      "cantidad": 2
    }
  ]
}
```

El producto debe existir y disponer de stock suficiente. El servidor determina el precio, el subtotal y el total; no confía en importes enviados por el cliente.

## Pruebas y calidad

**429 pruebas automatizadas aprobadas en Windows para v0.2.0**, incluidas 112 pruebas contra MySQL real.

| Suite | Ejecutadas | Aprobadas | Fallidas |
| --- | ---: | ---: | ---: |
| Backend aislado | 273 | 273 | 0 |
| Frontend y contrato | 44 | 44 | 0 |
| Integración real con MySQL | 112 | 112 | 0 |
| **Total** | **429** | **429** | **0** |

La validación de esta versión incluyó controles de autenticación, autorización, propiedad de ventas, concurrencia, transacciones, casos límite, revocación de sesiones, límites de solicitudes y manejo de errores de arranque. La auditoría npm realizada durante la preparación de v0.2.0 informó cero vulnerabilidades; el verificador local de publicación informó cero bloqueos y avisos. Estos resultados corresponden a las ejecuciones registradas y no constituyen una garantía de cobertura o seguridad total.

### Ejecutar pruebas

Desde la raíz del repositorio:

```powershell
npm --prefix backend test
node --test frontend/tests/*.test.mjs tests/contrato.test.mjs
```

Para las pruebas con base de datos real, configura primero el entorno dedicado `tienda_test` tal como se describe en [PRUEBAS.md](docs/PRUEBAS.md). La suite limpia y recrea datos de prueba: no la ejecutes sobre una base de desarrollo ni sobre datos reales.

```powershell
npm --prefix backend run test:integration
npm --prefix backend audit
```

## Seguridad y alcance

- Contraseñas protegidas mediante hashing bcrypt; no se almacenan en texto plano.
- Autorización mediante roles, comprobación de identidad y propiedad de recursos en el servidor.
- Acceso a MySQL mediante consultas parametrizadas.
- Sesiones web con identificadores opacos, cookies HttpOnly y revocación al cerrar sesión. Expiran a los 15 minutos y se invalidan al reiniciar el proceso.
- JWT Bearer independientes, con expiración de 15 minutos y sin revocación individual.
- Validación de Host y Origin, CSP, cabeceras de seguridad, límite de cuerpo JSON y controles locales de abuso.

**Este proyecto es una demostración local, no un servicio de producción.** Express escucha en loopback. Publicar el código fuente no equivale a desplegar la tienda en Internet. Antes de habilitar un despliegue público, será necesario revisar HTTPS, infraestructura de sesiones, controles de abuso distribuidos, gestión de secretos y mecanismos de recuperación de cuenta.

## Roadmap

| Versión | Objetivo | Estado |
| --- | --- | --- |
| v0.1.0 | API REST, interfaz JavaScript, MySQL y pruebas automatizadas | Completada |
| v0.2.0 | Autenticación, roles, sesiones web, seguridad local y documentación de portafolio | Completada |
| v0.3.0 | Navegación, carrito lateral, catálogo comercial y diseño responsive | Próxima etapa |
| v1.0.0 | Accesibilidad, validación final, documentación y consolidación del portafolio | Planificada |
| v1.1.0 | Despliegue seguro | Planificada |
| v2.0.0 | Frontend React reutilizando la API REST | Planificada |
| Futuro | TypeScript, pruebas de navegador y CI/CD | Planificado |

## Documentación

- [Autenticación y autorización](docs/AUTENTICACION.md).
- [Configuración de pruebas y resultados](docs/PRUEBAS.md).
- [Continuidad técnica y roadmap](docs/CONTINUIDAD.md).
- [Procedimiento de publicación](docs/PUBLICACION.md).

## Autor

**Felipe Maripangue** — proyecto personal de desarrollo web full stack, creado para aprendizaje y portafolio profesional.

[Perfil de GitHub](https://github.com/FelipeM-v)
