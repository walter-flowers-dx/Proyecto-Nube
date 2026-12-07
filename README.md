# Atlas Informática · UMSA

Visor 3D de la Carrera de Informática de la Universidad Mayor de San Andrés. Incluye la fachada y ocho planos navegables: subsuelo, planta baja y pisos 1 a 6. La geometría se dibujó a partir de las referencias y no representa medidas certificadas.

## Arranque local

Requiere Node.js 22.13 o posterior.

```sh
npm ci
npm start
```

Abre [localhost:3000](http://127.0.0.1:3000). El edificio 3D ocupa la pantalla: selecciona una franja de la fachada o un piso de la barra lateral para abrir su plano. El subsuelo también está en la barra. Selecciona un aula para consultar horarios; «Ambientes» abre la lista del piso. Cierra el panel con su botón o con Escape para volver al modelo. Usa «Edificio» para regresar a la fachada, o el buscador para llegar directamente a un aula. La barra de pisos, el plano 2D y la lista de ambientes se pueden manejar con teclado. Si WebGL no está disponible, se abre el plano 2D.

Cada aula y laboratorio tiene un horario semanal. También se pueden agendar el auditorio y la sala audiovisual. Cambia de semana o día para ver sus bloques. El buscador consulta aulas, docentes, materias con horario y bloques por día y hora en la semana seleccionada.

El formulario permite filtrar materias por las siete menciones y buscarlas por nombre o sigla. Seleccionar una completa materia y sigla; también se pueden escribir otras actividades. El catálogo incluye asignaturas comunes, materias por semestre, electivas específicas y programas de técnico superior, transcritos de los siete planes aportados (resolución HCU 533/2022). El catálogo no asigna aulas ni horarios. Las siglas y nombres están en `public/curriculum-a.js`, `public/curriculum-b.js` y `public/courses.js`.

Cuando hay horarios de ejemplo, el visor los identifica. Un día sin registros indica que todavía no se cargaron horarios para esa fecha.

## Reportar y publicar cambios

1. Abre un bloque, selecciona la nueva aula, día u horas y elige **Solo esta clase** o **Cada semana**. La clase de origen y su destino se eligen dentro de la misma semana. Estudiantes y docentes pueden indicar su rol y dejar un contacto privado. El rol es declarado.
2. Guarda el código del reporte. En **Reportes** puedes consultar su estado y la respuesta de administración.
3. Desde **Administración** o `/admin`, inicia sesión para abrir el panel de reportes. Filtra por pendientes, aprobados o rechazados y selecciona un reporte para comparar el horario actual con la propuesta. Puedes ajustarla antes de aprobarla. El servidor comprueba si se modificó el bloque y si el aula está ocupada. Los cambios aprobados aparecen en los horarios y el buscador. Los puntuales solo se aplican a la semana indicada.
4. Para editar el horario base, el administrador puede elegir **Agregar horario base** en un aula o **Editar horario base** al abrir un bloque. Para ajustar un bloque con cambios publicados, crea un nuevo reporte.

Para habilitar el acceso administrativo local, guarda `ATLAS_ADMIN_PASSWORD` (16 a 256 caracteres) en `.env`. Reinicia el servidor después de editar ese archivo. Puedes fijar `ATLAS_SESSION_SECRET` (32 caracteres como mínimo) para conservar las sesiones al reiniciar. Mantén ambos valores fuera de Git.

## Publicación posterior

### Datos en OneDrive en este PC

`npm start` carga la configuración local de `.env`. SQLite guarda los horarios, reportes e historial en `data/atlas.sqlite` por defecto. Puedes apuntar `ATLAS_DB` a un archivo en una carpeta sincronizada de OneDrive para desarrollo local.

Para configurar otro PC, copia `.env.example` a `.env`, ajusta `ATLAS_DB` y ejecuta `npm start`. `.env` no se incluye en Git. Las variables del entorno tienen prioridad sobre `.env`; sin configuración se conserva `data/atlas.sqlite`.

Usa esta base desde una sola instancia en un PC. Antes de abrirla en otro equipo o restaurarla, detén el servidor y espera a que OneDrive termine de sincronizar; la sincronización de archivos no coordina escrituras simultáneas de SQLite entre equipos. Los archivos auxiliares `atlas.sqlite-wal` y `atlas.sqlite-shm` pueden aparecer mientras el servidor está activo. Para trasladar una base existente, usa una copia consistente de SQLite o copia los archivos con el servicio detenido.

### Servidor alojado

Ejecuta el servicio Node.js en un alojamiento con HTTPS que admita `npm ci` y `npm start`, o construye la imagen con el `Dockerfile` incluido. El frontend y la API se sirven en el mismo dominio. Conecta un PostgreSQL administrado para que horarios, reportes e historial se conserven al reemplazar el servidor. Configura GET `/api/health` como comprobación de salud y activa los respaldos de la base en el alojamiento.

| Variable | Uso |
| --- | --- |
| `HOST` | `0.0.0.0` en un servicio alojado; por defecto escucha en `127.0.0.1`. |
| `PORT` | Puerto que asigna el alojamiento; por defecto, `3000`. |
| `ATLAS_DB` | Ruta de SQLite en el volumen persistente. Por defecto, `data/atlas.sqlite`. |
| `ATLAS_DEMO` | Usa `0` para iniciar una base nueva vacía. No borra ejemplos de una base existente. |
| `DATABASE_URL` | Cadena de conexión de PostgreSQL, con las opciones TLS que indique el proveedor. Tiene prioridad sobre `ATLAS_DB`. |
| `ATLAS_PUBLIC_URL` | Origen público HTTPS, por ejemplo `https://atlas.example`. Habilita la cookie segura y valida el origen de las escrituras. |
| `ATLAS_ADMIN_PASSWORD` | Contraseña de administración. Configúrala como secreto del alojamiento. |
| `ATLAS_SESSION_SECRET` | Secreto aleatorio de al menos 32 caracteres, compartido entre instancias del mismo despliegue. |

Para trasladar SQLite a PostgreSQL, detén las escrituras locales, respalda SQLite y configura `ATLAS_DB` con esa copia y `DATABASE_URL` con una base vacía. Ejecuta `npm run migrar:nube` **antes** de arrancar el servicio alojado. La migración conserva horarios, reportes e historial y rechaza un destino con datos. Si partes de una base vacía, el servidor carga los horarios transcritos en el primer arranque, salvo que configures `ATLAS_DEMO=0`.

## Fuentes y verificación

- Planos interiores: fotografías de los letreros de señalización aportadas al proyecto. La geometría y los códigos viven en `public/plans.js`.
- [Fachada de Informática](https://commons.wikimedia.org/wiki/File:Edificio_de_la_Carrera_de_Inform%C3%A1tica_de_la_UMSA.jpg) y [vista lateral](https://commons.wikimedia.org/wiki/File:Edificio_de_la_Carrera_de_Inform%C3%A1tica_de_La_Umsa.jpg), Lajlectora, Wikimedia Commons, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). La foto `public/fachada.jpg` conserva el archivo original.
- [Plano de ubicación del Monoblock Central](https://www.umsa.bo/documents/20142/13456684/PLANO%2BDE%2BUBICACION-COLOR%2BF01_compressed.pdf/eec4fe0e-ea57-f142-3d44-abc53363c2a3), UMSA.
- No se incorporaron horarios oficiales vigentes. El horario semanal es editable desde la aplicación.

`npm test` verifica validación, cruces, cambios simultáneos, persistencia tras reiniciar e historial.

## Horarios incorporados desde fotografías (período 2/2026)

Esta entrega incluye `data/atlas.sqlite` con horarios transcritos de las fotografías de los ambientes:
`SS-A1`, `SS-A2`, `SS-A3`, `SS-A4`, `PB-A1`, `P1-A1`, `P1-A2`, `P1-A3`,
`P3-L1`, `P3-L2`, `P3-L3`, `P4-A1`, `P4-A3`, `P4-A4`, `P5-A3`, `P5-A5`, `P5-L1`.
No se han inventado horarios para P2, P6 ni otras aulas sin fotografía.

**Arranque recomendado (Windows):** descomprime el ZIP, abre CMD dentro de la carpeta,
usa `npm ci` y luego `npm start`. Visita http://localhost:3000.
La base ya tiene los horarios; **no necesitas importarlos nuevamente**.
Si la base se elimina accidentalmente, con el servidor detenido ejecuta `npm run importar:horarios`
para volver a crearlos. El importador es idempotente y rechaza conflictos con horarios no demostrativos.
Para importar a una base local previa usa el comando con `ATLAS_DB` apuntando a esa base, siempre
con el servidor detenido y después de hacer copia de seguridad. No mezcles archivos SQLite
sin detener el servicio.

**Registro y precisión:** las entradas fuente están en `scripts/horarios-2026-2.txt`.
Cada línea corresponde a un bloque de dos horas. Las materias compartidas entre varias
menciones se conservan como **una única reserva del aula** con todas las siglas en el
campo descriptivo; la primera sigla va en `code`. Cuando una fotografía no muestra
el nombre de un auxiliar se registra `No indicado (auxiliar)`. Algunas celdas
fotografiadas tienen reflejos y pueden necesitar cotejo presencial: **revisa los registros
antes de publicarlos como definitivos**. Las materias sin nombre inequívoco en el catálogo
figuran como `Asignatura SIGLA`, sin inventar su nombre.

**No confundir períodos:** las fotografías de `P4-L1` y `P5-A2` dicen
**PERÍODO 1/2026**. Su transcripción se guardó en
`scripts/horarios-anteriores-2026-1.txt` como referencia histórica, pero **no** se
cargó en la base del período 2/2026. El modelo actual no tiene selector de período
académico. Los horarios fotografiados están disponibles para revisión o modificación
mediante la interfaz del proyecto.


### Horarios 2/2026 precargados al primer arranque

Al ejecutar `npm start` con una **base de datos nueva y vacía** y la configuración predeterminada, Atlas importa automáticamente los horarios fotografiados del período **2/2026** desde `scripts/horarios-2026-2.txt`. No es necesario ejecutar `npm run importar:horarios` en una instalación nueva. El proceso es transaccional: si falla, no deja una carga parcial.

**Los datos existentes no se sustituyen ni se duplican** al reiniciar. Si una base antigua ya tiene horarios de demostración o registros propios, el arranque los conserva tal como están. Para incorporar el dataset a una base anterior, respáldala, detén el servidor y ejecuta `npm run importar:horarios`; el importador rechaza conflictos con registros reales en lugar de sobrescribirlos. Los registros del período 1/2026 se conservan en `scripts/horarios-anteriores-2026-1.txt` y no se cargan automáticamente.

La variable `ATLAS_DEMO=0` deshabilita la precarga en una base nueva, útil para instalaciones que necesitan empezar totalmente vacías.

Estos horarios fueron transcritos de fotografías y requieren revisión antes de considerarlos información oficial definitiva.
