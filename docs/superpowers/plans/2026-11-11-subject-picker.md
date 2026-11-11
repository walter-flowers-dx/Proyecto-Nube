# Selector de materias por mención

**Objetivo:** buscar y seleccionar asignaturas de los siete planes aportados al agregar o editar horarios.
**Diseño:** filtro de mención y búsqueda por nombre/sigla en el campo Materia. Resultados agrupados por semestre, electivas y técnico superior. Seleccionar completa nombre y sigla; se conserva ingreso manual para actividades fuera del catálogo.
**Datos:** transcripción de las imágenes de planes HCU 533/2022 proporcionadas por el usuario; no se afirman como planes vigentes. Los primeros tres semestres se comparten con las variantes de cada plan. No inventar siglas para Electiva I/II/etc sin materia concreta. Sin cambios al esquema de SQLite ni al contrato de la API.

## Implementación
- [x] Transcribir materias específicas en curriculum-a.js y curriculum-b.js; integrar comunes y variantes en courses.js.
- [x] Verificar siete menciones, ausencia de duplicados por sigla en cada plan y búsqueda sin tildes/guiones.
- [x] Integrar filtro, resultados y selección con teclado al formulario existente; conservar edición de registros previos y actividades manuales.
- [x] Probar autocompletado, filtros, navegación con teclado, cierre con Escape, campos existentes y móvil. Ejecutar npm test y revisar capturas.

## Decisiones
El catálogo sirve para seleccionar materias; no crea horarios a partir de los planes. Las menciones organizan la búsqueda, mientras los horarios continúan guardando nombre y sigla como antes.

## Verificación
326 entradas distintas en búsqueda general; 441 asignaciones a las siete menciones contando materias compartidas. Se conserva TRA-373 de Computación, TIE-262/TIE-261 del plan de Software y TIoT del plan Industrial tal como aparecen. Se omiten casilleros genéricos Electiva I/II/etc sin asignatura concreta. Pruebas de catálogo y API aprobadas; pruebas CDP de selector en 1440 y 390px con búsqueda, selección, teclado, Escape y actividades manuales. No se escribieron horarios para estas comprobaciones.

La prueba adicional de guardado creó Criptografía I (SEG-246) en SQLite en memoria, consultó la API y reabrió el editor: nombre, sigla, docente y filtro de mención correctos. Revisión independiente del selector e integración sin hallazgos. Ninguna prueba modificó la base del usuario.
