# Autenticación y autorización — IMP-008

## Estado de desarrollo

IMP-008.1: tabla `usuarios` y relación opcional `ventas.usuario_id`, mediante `schema.sql` para instalaciones nuevas y `database/migrations/001_usuarios.sql` para bases existentes.

IMP-008.2: registro de clientes por API REST, verificado por Felipe (309 pruebas totales).

IMP-008.3: inicio de sesión y generación/verificación de access tokens JWT, verificado por Felipe (364 pruebas; commit 4363285).

IMP-008.4/008.5: middleware de autenticación y autorización, perfil autenticado y protección de rutas de productos, compras e historial. IMP-008.6 incorpora interfaz y sesión web. IMP-008.7 agrega defensas locales, sesiones revocables y límites iniciales de abuso. Faltan verificación de correo y recuperación de contraseña. El servidor permanece local (127.0.0.1).

### POST /api/auth/registro

Content-Type: application/json

Ejemplo ficticio, únicamente para desarrollo local:

```json
{
  "nombre": "Cliente Demo",
  "email": "cliente@example.invalid",
  "password": "Frase ficticia de demostración 42!"
}
```

Respuesta 201 (ID ilustrativo):

```json
{
  "id": 1,
  "nombre": "Cliente Demo",
  "email": "cliente@example.invalid",
  "rol": "cliente"
}
```

| Estado | Código de error | Causa |
|---|---|---|
| 400 | REGISTRO_INVALIDO | Cuerpo sin estructura de objeto |
| 400 | NOMBRE_INVALIDO | Nombre no admitido |
| 400 | EMAIL_INVALIDO | Formato de correo no admitido |
| 400 | PASSWORD_INVALIDA | Contraseña fuera de política |
| 409 | EMAIL_DUPLICADO | Colisión de la restricción UNIQUE |
| 500 | ERROR_INTERNO | Error inesperado |

El middleware previo también gestiona el JSON malformado y cuerpos excesivos.

### Reglas y decisiones

- Nombre: espacios exteriores eliminados, 1 a 100 caracteres Unicode; se rechazan controles y cadenas mal formadas.
- Email: recorte de espacios exteriores, formato ASCII convencional y normalización a minúsculas. Máximo 254 caracteres y parte local de hasta 64. No es una validación exhaustiva de RFC ni acredita que el correo exista o pertenezca al usuario.
- Password: mínimo 15 caracteres Unicode, máximo 72 bytes UTF-8, no se recortan espacios ni se normaliza la cadena. Se rechazan valores nulos en la cadena y cadenas mal formadas.
- bcrypt 6.0.0, operación asíncrona, costo 12 y salt aleatorio por hash. El valor se almacena en `password_hash`. Bcrypt fue elegido para esta etapa de aprendizaje; OWASP prefiere Argon2id para aplicaciones nuevas. Revisar la decisión y medir costo antes de desplegar.
- La API usa una consulta preparada con parámetros y fuerza `rol='cliente'` y `activo=TRUE`. Los campos extra no se usan. No se crea ningún administrador mediante registro público.
- La restricción UNIQUE de MySQL resuelve de forma atómica registros duplicados, incluso concurrentes. No se realiza un SELECT previo como garantía.
- No se retornan passwords, hashes ni detalles de consultas SQL.
- El código 409 permite inferir si un correo está registrado; es una decisión provisional para desarrollo local. IMP-008.7 limita intentos y concurrencia; revisar enumeración de cuentas, límites apropiados a un despliegue, transporte HTTPS, verificación de correo y política de hashing antes de una demo en Internet.

Referencias técnicas:
- https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- https://github.com/kelektiv/node.bcrypt.js

## IMP-008.3 — Login mediante JWT

### Configuración de claves

Desde la raíz del repositorio, con ambos archivos privados ya configurados:

```powershell
npm --prefix backend ci
npm --prefix backend run config:jwt
```

El script genera una clave independiente de 32 bytes con `crypto.randomBytes(32)` para cada entorno. Guarda únicamente en `backend/.env` y `backend/.env.test` el valor hexadecimal de 64 caracteres, sin imprimirlo. Si una clave válida ya existe, la conserva. Si falta alguno de los archivos, no tiene el NODE_ENV correspondiente, contiene una clave inválida no vacía o ambos comparten la misma clave, se detiene; corregir localmente sin compartir los secretos. Si el .env anterior no declara NODE_ENV, agregar NODE_ENV=development. Las configuraciones de prueba nunca heredan la clave del proceso ni de desarrollo. Las variables de proceso tienen precedencia sobre .env en desarrollo/producción, conforme al mecanismo previo; no reutilizar claves entre entornos.

Los archivos example contienen solo el campo vacío. En nuevos clones, copiar los ejemplos y configurar MySQL antes de ejecutar config:jwt. A partir de IMP-008.3 el backend requiere JWT_SECRET válido en el arranque incluso si todavía se usan endpoints públicos. Reiniciar el backend al cambiar la configuración. La rotación invalida los tokens anteriores; no se implementa rotación automática.

### POST /api/auth/login

Content-Type: application/json. Ejemplo de cuenta ficticia previamente registrada:

```json
{
  "email": "cliente@example.invalid",
  "password": "Frase ficticia de demostración 42!"
}
```

Respuesta HTTP 200 (ID ilustrativo y texto de token solo como marcador, no es un JWT real):

```json
{
  "usuario": {
    "id": 1,
    "nombre": "Cliente Demo",
    "email": "cliente@example.invalid",
    "rol": "cliente"
  },
  "token": "<token firmado>",
  "tipoToken": "Bearer",
  "expiraEn": 900
}
```

| Estado | Código | Significado |
|---|---|---|
| 400 | LOGIN_INVALIDO / EMAIL_INVALIDO / PASSWORD_INVALIDA | Solicitud malformada |
| 401 | CREDENCIALES_INVALIDAS | Cuenta inexistente, desactivada o contraseña incorrecta |
| 500 | ERROR_INTERNO | Error de base de datos o aplicación |

Se reutiliza la normalización de email del registro. La contraseña no se modifica ni trunca; se admite texto no vacío de hasta 72 bytes UTF-8, y una contraseña corta sintácticamente válida se evalúa como credencial, no se impone el mínimo de registro al login. Campos adicionales son descartados. La consulta parametrizada obtiene el hash real y comprueba con bcrypt.compare asíncrono. Ante email inexistente también se realiza una comparación con hash ficticio de costo 12, para reducir diferencias obvias de tiempo (no se garantiza tiempo idéntico). No se revelan secretos ni hashes. La respuesta de login prohíbe cacheo con Cache-Control: no-store.

### Contrato del access token

- jsonwebtoken 9.0.3; algoritmo HS256, clave simétrica de 256 bits generada aleatoriamente.
- Duración fija de 900 segundos (15 minutos), sin refresh token en esta etapa.
- Claims: sub (ID canónico como texto), iat, exp, iss (separado por entorno), aud (API). Encabezado typ propia de access token.
- El JWT está firmado, no cifrado. No contiene email, nombre, contraseña, hash ni rol.
- `utils/tokens.js` implementa `emitirToken` y `verificarToken`: firma, algoritmo permitido, tipo, audiencia, emisor, sujeto y vigencia.
- El rol del perfil devuelto por login procede de la base. Desde IMP-008.4 el middleware consulta la identidad y el rol actual en MySQL en cada petición protegida; no se confía en roles proporcionados por el cliente.
- No enviar tokens por URL, no registrarlos en logs ni compartirlos. IMP-008.6 introdujo la cookie HttpOnly. Desde IMP-008.7 la cookie web contiene un identificador opaco revocable, no un JWT. Los Bearer siguen sin revocación individual.

## IMP-008.4 e IMP-008.5 — Autenticación y autorización

### Matriz de acceso

| Endpoint | Visitante | Cliente | Admin |
|---|---|---|---|
| POST /api/auth/registro | Sí | Sí | Sí |
| POST /api/auth/login | Sí | Sí | Sí |
| GET /api/auth/me | 401 | Perfil propio | Perfil propio |
| GET /api/productos y /api/productos/:id | Público | Público | Público |
| POST /api/productos | 401 | 403 | Sí |
| PUT/DELETE /api/productos/:id | 401 | 403 | Sí |
| POST /api/compras | 401 | Sí | 403 |
| GET /api/ventas | 401 | Ventas propias | Todas |
| GET /api/ventas/:id | 401 | Propia o 404 | Todas |

Decisión de diseño: el rol admin administra el catálogo y consulta el historial; las compras quedan reservadas al rol cliente. Una cuenta no tiene ambos roles simultáneamente. La decisión puede revisarse explícitamente si el negocio necesita compras de administradores.

### Peticiones protegidas

Para clientes API no web, enviar el access token en la cabecera:

```http
Authorization: Bearer <token firmado>
```

No enviar tokens como parámetros de URL, dentro del body ni almacenarlos en logs. No hay token de ejemplo real en el repositorio.

El middleware verifica token y consulta por ID en usuarios (sin seleccionar password_hash). Una cuenta desactivada o no existente recibe 401; los cambios de rol se comprueban en la siguiente petición. Respuestas de rutas protegidas no se cachean. El contexto autenticado se establece en res.locals.usuario. La función autorizarRoles comprueba el rol antes de validar parámetros de negocio o acceder a recursos protegidos. Se admite un token válido y no expirado; la autenticación no representa por sí sola autorización. Los JWT Bearer no se revocan individualmente; las sesiones web sí se revocan al cerrar sesión (IMP-008.7).

- 401 AUTENTICACION_REQUERIDA: token ausente, inválido, expirado o identidad no activa; cabecera WWW-Authenticate: Bearer.
- 403 ACCESO_DENEGADO: identidad válida sin el rol exigido.
- 404 VENTA_NO_ENCONTRADA: venta inexistente o no propia para cliente; mismo código y respuesta para evitar revelar existencia.
- 500 ERROR_INTERNO: fallos inesperados (conexión, configuración), sin detalles internos.

GET /api/auth/me retorna un objeto con id, nombre, email y rol. No retorna contraseña, hash, token ni estado interno.

### Compra e historial

La venta guarda usuario_id obtenido del contexto autenticado dentro de la misma transacción que registra detalles y actualiza stock. Los campos usuario_id, usuarioId, rol u otros enviados desde el cliente no pueden establecer el propietario. El body sigue siendo { "items": [{ "id": 1, "cantidad": 1 }] }. Se conserva el contrato previo de respuesta de compra.

GET /api/ventas y GET /api/ventas/:id agregan usuario_id a los datos de venta. Consultas de clientes filtran por propietario en SQL; el detalle verifica también el propietario. Ventas históricas con usuario_id NULL se conservan y son visibles solo por admin. No se migra ni se asigna retrospectivamente la propiedad. La migración 001 ya aplicada es suficiente; no ejecutar nuevamente.

### Administrador local

No hay registro público de administradores. Todas las cuentas nuevas son clientes. Si deseas una cuenta administrativa de demostración, registra primero una cuenta específica para administración, con una contraseña privada. Tras comprobar que usas el esquema de desarrollo (tienda, no tienda_test ni una base real), un operador autorizado de MySQL puede promover únicamente esa cuenta mediante una actualización por ID específico, después de verificar el nombre, email y rol. No ejecutar UPDATE sin WHERE; nunca compartir la contraseña ni crear un admin con credenciales públicas. No es necesario crear ningún admin manualmente para las pruebas: las fixtures de pruebas crean actores temporales en tienda_test.

**Compatibilidad:** IMP-008.6 conecta el frontend HTML/CSS/JS mediante cookie de sesión y conserva el contrato Bearer. Las pruebas de contrato inyectan un principal autorizado para verificar los contratos de negocio; las suites HTTP prueban el middleware real.

**No exponer la API en Internet.** Antes del despliegue faltan HTTPS, controles de abuso distribuidos y una revisión de la política de sesión y del entorno de producción. CORS abierto fue eliminado en IMP-008.6.

Referencias:
- https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/


Referencias:
- https://www.rfc-editor.org/rfc/rfc8725.html
- https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- https://github.com/auth0/node-jsonwebtoken

### Pruebas

```powershell
npm --prefix backend ci
npm --prefix backend run config:jwt
npm --prefix backend test
node --test frontend/tests/*.test.mjs tests/contrato.test.mjs
npm --prefix backend run test:integration
npm --prefix backend audit
```

La integración exige `backend/.env.test` local con el esquema `tienda_test`, el usuario `storeapi_test` y la migración 001 aplicada. El reset elimina detalles, ventas, usuarios y productos en ese orden, dentro de una transacción con verificación de identidad SQL. No ejecutar la suite en una base con datos reales.

IMP-008.2: Felipe confirmó 182 backend, 37 frontend/contrato y 90 integración real (309 aprobadas), commit b620a20. IMP-008.3: 229 backend, 37 frontend/contrato y 98 integración real (364 aprobadas), commit 4363285. IMP-008.4/008.5: 246 backend (17 nuevas HTTP de autorización), 37 frontend/contrato aprobadas en el entorno de preparación; npm audit informó 0 vulnerabilidades. Las 110 pruebas MySQL reales se confirmaron en Windows, total 393 aprobadas y commit 1732e02 publicado.


## IMP-008.6 — Interfaz de autenticación y sesión web

La interfaz pasa a servirse desde Express, `http://localhost:3000/` (o `http://127.0.0.1:3000/`, sin alternar hosts en una misma sesión). No usar Live Server/puerto 5500. API relativa `/api`, sin CORS abierto. Se conserva `POST /api/auth/login` para clientes Bearer.

- `POST /api/auth/sesion`: mismo body de login; requiere Origin idéntico al origen local; responde 200 con perfil sin token. Establece cookie `hwuc_session`, HttpOnly, SameSite=Strict, Path=/api, Max-Age=900, sin Domain. Secure en modo production; en desarrollo HTTP solo local.
- `POST /api/auth/sesion/cerrar`: exige el mismo Origin, responde 204 y elimina la cookie incluso si está vencida. Desde IMP-008.7 revoca también la sesión web en el servidor; no revoca un JWT Bearer emitido por separado.
- `GET /api/auth/me` y las rutas protegidas aceptan Bearer o cookie. Una Authorization explícita inválida no puede caer a cookie. Se rechazan cookies duplicadas; las mutaciones autenticadas por cookie requieren Origin local exacto (403 ORIGEN_NO_PERMITIDO). El rol y el estado se consultan en MySQL como antes.
- JS no guarda tokens ni credenciales en localStorage/sessionStorage, ni lee la cookie. El carrito anterior sigue en localStorage: es un carrito del navegador, no de la cuenta; se conserva al salir o cambiar de usuario. No incluye datos sensibles.
- Menú admin solo con rol verificado; panel oculto al visitante y cliente. Acceso real sigue impuesto en backend. Mi cuenta permite registro, login e historial propio del cliente. Estado se vuelve a comprobar al cambiar visibilidad, ante 401/403 y periódicamente. No hay refresh token; volver a iniciar sesión al vencer.
- Limitación del entorno: cookie host-only, no aislada por puerto; usar un solo host local de confianza y no ejecutar servicios no confiables en ese host. El guard de Origin es deliberadamente local, no una configuración lista para proxy/despliegue público. IMP-008.7 añade CSP, límites locales y revocación de sesión web. No hay recuperación ni verificación de correo.

### Preparar un administrador local

Crea una segunda cuenta desde Mi cuenta con una contraseña propia (no reutilices clientes reales). Cierra sesión, selecciona en Workbench **la base de desarrollo**. Verifica primero `SELECT DATABASE();` (para este proyecto debe ser `tienda` o el esquema demo que configuraste, nunca `tienda_test`). Consulta `SELECT id,nombre,email,rol,activo FROM usuarios ORDER BY id;`. Identifica la cuenta exacta que acabas de registrar, no compartas resultados con datos personales.

Ejemplo con ID ilustrativo 123: **sustituir 123 por el ID correcto y ejecutar solo tras verificar la fila**.

```sql
SELECT id,nombre,email,rol,activo FROM usuarios WHERE id = 123;
UPDATE usuarios SET rol = 'admin' WHERE id = 123 AND rol = 'cliente' AND activo = 1;
SELECT id,nombre,email,rol,activo FROM usuarios WHERE id = 123;
```

Debe afectar exactamente una fila. Inicia sesión con esa cuenta. No se modifica el permiso de otros usuarios. No incluir una cuenta admin o contraseña predeterminada en el repositorio.

Referencia de diseño: https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html

## IMP-008.7 — Endurecimiento de la demostración local

- Las sesiones web pasan a identificadores opacos aleatorios de 32 bytes (64 caracteres hexadecimales). Solo se conserva su SHA-256 en memoria, asociado al ID y plazo de expiración fijo de 15 minutos. No se devuelve el identificador en el cuerpo de la respuesta. Se sustituye la sesión anterior al iniciar sesión; al salir se invalida el identificador inmediatamente, incluso si fue copiado. Si el usuario deja de ser válido en MySQL, su sesión web se revoca en la siguiente solicitud autenticada. Los tokens Bearer se conservan como contrato API independiente.
- Registro de sesiones acotado a 1024 entradas activas, limpieza de las vencidas y rechazo temporal si se alcanza capacidad. Un reinicio invalida las sesiones web, no necesariamente los JWT vigentes.
- Login Bearer y web comparten un límite de 30 solicitudes/5 minutos por dirección de socket; registro 40/15 minutos. Se limita a cuatro operaciones de autenticación concurrentes. Un 429 incluye Retry-After. En localhost se comparte una IP; esperar o reiniciar el proceso local durante desarrollo. El límite es de ventana fija, se pierde al reiniciar y no sustituye una política antiabuso pública.
- Host permitido: localhost o 127.0.0.1 y puerto real del servidor; trust proxy deshabilitado. Las solicitudes de sesión web que modifican datos mantienen comprobación estricta de Origin. No se aceptan cabeceras de proxy para identificar al cliente.
- CSP restringe scripts, estilos y conexiones al propio origen y prohíbe iframes, objetos y bases URL; también se aplican nosniff, DENY, no-referrer, Permissions-Policy, CORP y Cache-Control: no-store. JSON limitado a 100 KB, sin cuerpos comprimidos.
- No hay migraciones ni dependencias adicionales. No almacenar ni compartir identificadores de sesión, tokens, hashes o contraseñas. La aplicación sigue siendo local; HTTPS, almacenamiento de sesiones compartido, recuperación/verificación de correo, gestión de revocación de Bearer y controles de abuso de producción quedan fuera de alcance.

Referencias de diseño:
- https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
