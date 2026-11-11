# Atlas Informática · UMSA

Visor 3D de la Carrera de Informática de la Universidad Mayor de San Andrés. Incluye la fachada y ocho planos navegables: subsuelo, planta baja y pisos 1 a 6. La geometría se dibujó a partir de las referencias y no representa medidas certificadas.

## Arranque local

Requiere Node.js 22.13 o posterior.

```sh
npm ci
npm start
```

Abre [localhost:3000](http://127.0.0.1:3000). El edificio 3D ocupa la pantalla: selecciona una franja de la fachada o un piso de la barra lateral para abrir su plano. El subsuelo también está en la barra. Selecciona un aula para consultar horarios; «Ambientes» abre la lista del piso. Cierra el panel con su botón o con Escape para volver al modelo. Usa «Edificio» para regresar a la fachada, o el buscador para llegar directamente a un aula. La barra de pisos, el plano 2D y la lista de ambientes se pueden manejar con teclado. Si WebGL no está disponible, se abre el plano 2D.

Cada aula y laboratorio tiene un horario semanal. También se pueden agendar el auditorio y la sala audiovisual. Selecciona un día para ver sus bloques. **Agregar horario** abre el formulario de materia, docente, día y horas, con sigla y paralelo opcionales. Selecciona un bloque para editarlo o eliminarlo. Las franjas no pueden solaparse dentro del mismo ambiente.

El formulario permite filtrar materias por las siete menciones y buscarlas por nombre o sigla. Seleccionar una completa materia y sigla; también se pueden escribir otras actividades. El catálogo incluye asignaturas comunes, materias por semestre, electivas específicas y programas de técnico superior, transcritos de los siete planes aportados (resolución HCU 533/2022). El catálogo no asigna aulas ni horarios. Las siglas y nombres están en `public/curriculum-a.js`, `public/curriculum-b.js` y `public/courses.js`.

Los datos que aparecen al iniciar son ejemplos y están marcados. Editar uno lo convierte en un registro comunitario; reemplázalo con información confirmada. Un día sin registros solo indica que todavía no se cargaron horarios.

## Publicación posterior

### Datos en OneDrive en este PC

`npm start` carga la configuración local de `.env`. En este PC, `ATLAS_DB` apunta a `C:/Users/edwin/OneDrive/nube/atlas.sqlite`: allí se guardan los horarios y su historial. El código y las dependencias permanecen en la carpeta del proyecto. OneDrive se encarga de subir los archivos mientras su aplicación esté activa.

Para configurar otro PC, copia `.env.example` a `.env`, ajusta `ATLAS_DB` y ejecuta `npm start`. `.env` no se incluye en Git. Las variables del entorno tienen prioridad sobre `.env`; sin configuración se conserva `data/atlas.sqlite`.

Usa esta base desde una sola instancia en un PC. Antes de abrirla en otro equipo o restaurarla, detén el servidor y espera a que OneDrive termine de sincronizar; la sincronización de archivos no coordina escrituras simultáneas de SQLite entre equipos. Los archivos auxiliares `atlas.sqlite-wal` y `atlas.sqlite-shm` pueden aparecer mientras el servidor está activo. Para trasladar una base existente, usa una copia consistente de SQLite o copia los archivos con el servicio detenido.

### Servidor alojado

Ejecuta el mismo servicio Node.js en un servidor con HTTPS y disco persistente. El frontend y la API se sirven en el mismo dominio; un alojamiento de solo archivos estáticos no guardará los cambios compartidos.

| Variable | Uso |
| --- | --- |
| `HOST` | `0.0.0.0` en un servicio alojado; por defecto escucha en `127.0.0.1`. |
| `PORT` | Puerto que asigna el alojamiento; por defecto, `3000`. |
| `ATLAS_DB` | Ruta de SQLite en el volumen persistente. Por defecto, `data/atlas.sqlite`. |
| `ATLAS_DEMO` | Usa `0` para iniciar una base nueva vacía. No borra ejemplos de una base existente. |

Para migrar datos, respalda la base mediante SQLite o copia su archivo con el servicio detenido. Arranca una instancia del servicio con acceso al volumen. Si hay proxy inverso, conserva la cabecera `Host` pública. Todas las personas con acceso al sitio pueden editar horarios sin cuenta; la base registra altas, cambios y bajas en la tabla `changes`. Los formularios desactualizados se rechazan para no sobrescribir cambios recientes.

## Fuentes y verificación

- Planos interiores: fotografías de los letreros de señalización aportadas al proyecto. La geometría y los códigos viven en `public/plans.js`.
- [Fachada de Informática](https://commons.wikimedia.org/wiki/File:Edificio_de_la_Carrera_de_Inform%C3%A1tica_de_la_UMSA.jpg) y [vista lateral](https://commons.wikimedia.org/wiki/File:Edificio_de_la_Carrera_de_Inform%C3%A1tica_de_La_Umsa.jpg), Lajlectora, Wikimedia Commons, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). La foto `public/fachada.jpg` conserva el archivo original.
- [Plano de ubicación del Monoblock Central](https://www.umsa.bo/documents/20142/13456684/PLANO%2BDE%2BUBICACION-COLOR%2BF01_compressed.pdf/eec4fe0e-ea57-f142-3d44-abc53363c2a3), UMSA.
- No se incorporaron horarios oficiales vigentes. El horario semanal es editable desde la aplicación.

`npm test` verifica validación, cruces, cambios simultáneos, persistencia tras reiniciar e historial.
