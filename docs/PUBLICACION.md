# Publicación de la candidata v0.2.0

Objetivo: que un reclutador pueda revisar el código fuente, la documentación y el trabajo técnico realizado. El servicio seguirá funcionando solo en el equipo local. No activar GitHub Pages ni desplegar el backend en esta entrega.

## 1. Validar en local

Desde la raíz, en `feature/auth`, con la base de pruebas dedicada y las credenciales locales ya configuradas:

```powershell
npm --prefix backend test
npm --prefix backend run test:integration
node --test frontend/tests/*.test.mjs tests/contrato.test.mjs
npm --prefix backend audit
```

Esperamos 273, 112 y 44 pruebas (429 en total, con la corrección de arranque), sin fallos. Revisar cualquier vulnerabilidad de la auditoría antes de continuar. Reiniciar el backend y comprobar la lista breve de IMP-008.7 en PRUEBAS.md. Una sesión anterior al cambio ya no será válida; volver a iniciar sesión. Capturas recomendadas según screenshots/README.md.

## 2. Revisar secretos, datos e historial antes de compartir

```powershell
git fetch --all --tags --prune
git status
git diff --cached --check
git ls-files backend/.env backend/.env.test
git check-ignore backend/.env backend/.env.test
node scripts/revisar-publicacion.cjs
```

Los dos archivos reales de entorno deben estar ignorados; el comando ls-files no debe listar ninguno. Los .example sí se versionan, sin contraseñas o JWT reales. El verificador analiza el índice, commits alcanzables por refs locales y tags anotados con reglas heurísticas. No imprime valores secretos. Requiere Node 22/24 y Git. Un BLOQUEO o error impide avanzar; revisar AVISOS (especialmente archivos binarios o credenciales cortas). No imprime credenciales, pero puede identificar rutas y commits: no difundir salidas con datos personales.

Revisión humana imprescindible:

- Comprobar las ramas y etiquetas remotas, mensajes e historial, incluidas versiones anteriores de README y docs/CONTINUIDAD.md. La eliminación de información del último commit no la elimina del historial. Revisar el contexto profesional, nombre, institución y rutas locales publicados anteriormente y decidir si se desea compartirlos. Revisar también los correos de autor de Git (localmente, no pegarlos en chats): `git log --all --format="%an <%ae>"`. El autor puede configurar el correo no-reply de GitHub para commits futuros, pero no modifica los previos.
- Evaluar contenido de issues, pull requests, comentarios, releases, adjuntos, ramas remotas y, si existen, logs y artefactos de Actions. El script local no puede verificar esos datos y tampoco garantiza encontrar todo secreto.
- No añadir dumps, datos reales de usuarios/ventas, credenciales, configuraciones privadas, archivos de respaldo ni tokens. No añadir la carpeta privada de continuidad ni el ZIP de esta entrega. Revisar capturas y metadatos.
- Si aparece un secreto o dato no autorizado: detener publicación; si es credencial, rotar/revocar primero. Evaluar limpieza del historial sin ejecutar reescrituras ni pushes forzados a ciegas. Una vez limpio volver a verificar.
- Confirmar que los resultados documentados corresponden a las pruebas realizadas. Cambiar en README la fila de candidata a 429 aprobadas y en PRUEBAS.md/CONTINUIDAD.md actualizar solo tras verificar el resultado. Mantener la descripción de las limitaciones.

## 3. Commit, push y pull request (repositorio todavía privado)

```powershell
git status
git diff --cached --stat
git diff --cached --check
node scripts/revisar-publicacion.cjs
git commit -m "feat(security): harden local web sessions and prepare v0.2.0"
git push
```

Añadir explícitamente los archivos de documentación que se actualizaron y las capturas revisadas, si se tomaron. El parche se aplica al índice; los cambios posteriores deben añadirse antes del commit. No añadir .env ni respaldos.

En GitHub crear o actualizar PR con base `main` y compare `feature/auth`. Título sugerido: **feat: authentication, authorization and local security (v0.2.0)**. Descripción: registro/bcrypt, JWT Bearer, sesiones web revocables, roles, propiedad de ventas, controles locales de abuso, cabeceras, documentación y resultados verificados. Aclarar que no es un despliegue productivo.

Revisar pestaña Files changed y confirmar todas las comprobaciones; fusionar cuando no existan bloqueos. Preferir merge commit para preservar la historia de aprendizaje. Antes de fusionar, ajustar README al resultado real y al estado de lanzamiento (v0.2.0), sin afirmar pruebas no ejecutadas.

## 4. Etiquetar y verificar la rama principal

```powershell
git switch main
git pull --ff-only origin main
git status
git tag -a v0.2.0 -m "Local commerce with authentication and authorization"
git push origin v0.2.0
git fetch --all --tags --prune
node scripts/revisar-publicacion.cjs
```

Si la etiqueta ya existe, comprobarla en vez de reemplazarla. Revisar que main contenga el README correcto; crear, opcionalmente, una release para v0.2.0. Mantener la visibilidad privada hasta finalizar revisión manual. Revisar también activos de la release.

## 5. Hacer público y comprobar

Solo después de completar los controles anteriores: GitHub > Settings > General > Danger Zone > Change repository visibility > Public. Lee las consecuencias y confirma el repositorio correcto. El contenido e historial visibles podrán descargarse y bifurcarse; cambiar de nuevo a privado no elimina copias de terceros. Revisar las opciones de seguridad disponibles (secret scanning y push protection) después del cambio.

Abrir la URL del repositorio desde una ventana privada sin iniciar sesión. Verificar README, archivos, etiqueta y documentación. Agregar enlace al CV y fijar el repositorio en el perfil. Publicar el código no expone MySQL ni ejecuta automáticamente Express.

Descripción breve para GitHub: Full-stack hardware e-commerce | Node.js, Express, MySQL, JavaScript | authentication, roles and integration tests.

Referencias de GitHub:
- https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility
- https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository
- https://docs.github.com/en/code-security/secret-scanning/introduction/about-secret-scanning
