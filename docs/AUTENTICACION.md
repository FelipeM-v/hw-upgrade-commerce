# Autenticación y autorización — IMP-008

## Estado de desarrollo

IMP-008.1: tabla `usuarios` y relación opcional `ventas.usuario_id`, mediante `schema.sql` para instalaciones nuevas y `database/migrations/001_usuarios.sql` para bases existentes.

IMP-008.2: registro de clientes por API REST. No incluye todavía login, JWT, protección de endpoints, verificación de correo, recuperación de contraseña ni interfaz de autenticación. El servidor permanece local (127.0.0.1).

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

### Pruebas

```powershell
npm --prefix backend ci
npm --prefix backend test
node --test frontend/tests/imp005.test.mjs tests/contrato.test.mjs
npm --prefix backend run test:integration
npm --prefix backend audit
```

La integración exige `backend/.env.test` local con el esquema `tienda_test`, el usuario `storeapi_test` y la migración 001 aplicada. El reset elimina detalles, ventas, usuarios y productos en ese orden, dentro de una transacción con verificación de identidad SQL. No ejecutar la suite en una base con datos reales.

Resultados verificados en entorno de preparación: 182 backend aisladas (incluyen HTTP con pool simulado y bcrypt real), 37 frontend/contrato, 0 vulnerabilidades informadas por npm audit en esa ejecución. Las 90 pruebas con MySQL real (82 existentes y 8 nuevas) están pendientes de verificación local en Windows.
