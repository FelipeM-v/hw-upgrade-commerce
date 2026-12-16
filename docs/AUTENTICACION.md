# Autenticación y autorización — IMP-008

## Estado de desarrollo

IMP-008.1: tabla `usuarios` y relación opcional `ventas.usuario_id`, mediante `schema.sql` para instalaciones nuevas y `database/migrations/001_usuarios.sql` para bases existentes.

IMP-008.2: registro de clientes por API REST, verificado por Felipe (309 pruebas totales).

IMP-008.3: inicio de sesión y generación/verificación de access tokens JWT. Todavía faltan middleware de autenticación, autorización por rol en rutas, interfaz, verificación de correo, recuperación de contraseña y controles de abuso. El servidor permanece local (127.0.0.1).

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
- El código 409 permite inferir si un correo está registrado; es una decisión provisional para desarrollo local. Revisar enumeración de cuentas, rate limiting, límites de concurrencia del hash, transporte HTTPS, verificación de correo y la política de hashing antes de publicar una demo en Internet.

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
- El rol del perfil devuelto por login procede de la base. En IMP-008.4 el middleware consultará la identidad y el rol actual en MySQL; no se confiará en roles proporcionados por el cliente.
- No enviar tokens por URL, no registrarlos en logs ni compartirlos. Su transporte y almacenamiento en una interfaz se decidirán en IMP-008.6 con controles XSS/CSRF apropiados. El cierre efectivo de sesión y la revocación no se han implementado; expirar un token no equivale a invalidarlo inmediatamente.

Aunque exista login, las rutas de productos, compras y ventas todavía conservan su comportamiento anterior. **No exponer la API en Internet.** Rate limiting, protección contra abuso, políticas de sesión, HTTPS y autorización por recursos son requisitos pendientes.

Referencias:
- https://www.rfc-editor.org/rfc/rfc8725.html
- https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- https://github.com/auth0/node-jsonwebtoken

### Pruebas

```powershell
npm --prefix backend ci
npm --prefix backend run config:jwt
npm --prefix backend test
node --test frontend/tests/imp005.test.mjs tests/contrato.test.mjs
npm --prefix backend run test:integration
npm --prefix backend audit
```

La integración exige `backend/.env.test` local con el esquema `tienda_test`, el usuario `storeapi_test` y la migración 001 aplicada. El reset elimina detalles, ventas, usuarios y productos en ese orden, dentro de una transacción con verificación de identidad SQL. No ejecutar la suite en una base con datos reales.

IMP-008.2: Felipe confirmó 182 backend aisladas, 37 frontend/contrato y 90 integración real (309 aprobadas total), commit b620a20. IMP-008.3: 229 backend aisladas (HTTP con pool simulado, bcrypt y JWT reales), 37 frontend/contrato y 0 vulnerabilidades informadas por npm audit en el entorno de preparación. Se esperan 98 pruebas MySQL reales (90 previas + 8 de login), pendientes de validar en Windows. Total previsto: 364.
