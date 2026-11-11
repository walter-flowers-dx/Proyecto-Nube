# Building Explorer Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Abrir el atlas en el edificio y navegar hasta los horarios.
**Architecture:** Reutilizar estado y renderizado en app.js; añadir selección de niveles al modelo existente. Mantener API y persistencia.
**Tech Stack:** JavaScript, CSS, Three.js, Node.js, SQLite.
**Spec:** ../specs/2026-11-11-building-explorer-design.md

## Global Constraints
Sin dependencias nuevas. Conservar datos y edición. Respetar movimiento reducido, teclado y móvil. Modelo esquemático y ejemplos identificados.

## Review Focus
Inicio sin ambiente elegido; subsuelo accesible; retorno sin solicitudes obsoletas; WebGL no disponible; pantalla de 390px sin desbordamiento.

### Task 1: Navegación edificio, piso y horario
- [x] Añadir comprobación real en navegador que falle si el inicio no muestra edificio, directorio y acceso a horarios.
- [x] Modificar public/app.js, public/index.html y public/viewer.js: estado inicial building, directorio generado de floors, selección en fachada, volver al edificio y fallback 2D.
- [x] Ejecutar la comprobación; verificar búsqueda, horarios y retorno.

### Task 2: Interfaz y verificación
- [x] Rediseñar public/style.css con la dirección Taste, escenario protagonista y directorio lateral; móvil apilado.
- [x] Verificar movimiento reducido y navegación por teclado.
- [x] Ejecutar npm test y node --check para los módulos modificados.
- [x] Ejecutar inspector Taste en 1440/768/390, revisar capturas y corregir hallazgos.

## Ledger
- El enfoque y recorrido fueron elegidos por el usuario en el chat. Se ejecuta sobre el checkout actual, conservando la app en localhost:3000.
- Se mantiene Segoe UI (Taste --keep type); el modelo es la firma visual, no se añaden tarjetas de métricas ni datos ficticios.
- RED: prueba de navegador falló con inicio en piso; GREEN: recorrido, raycast con clic real, ocho niveles, búsqueda, editor, móvil y fallback pasaron en Edge mediante CDP.
- Revisión independiente detectó pérdida de foco al eliminar botones del directorio. Se reprodujo con teclado, se corrigió trasladando foco al encabezado del inspector y se verificó con una aserción. Revisión final sin hallazgos importantes.
- npm test: 1 prueba de integración aprobada; node --check de ambos módulos y git diff --check aprobados.
- Inspector Taste: 0 FAIL; se corrigió margen móvil a 16px. Se conserva WARN tiny-text: 11–12px únicamente para descripciones secundarias, metadatos y controles compactos; nombres de pisos a 14px. Lint: los kicker de los diálogos existentes dan contexto del ambiente/fuentes; text-shadow conserva legibilidad de etiquetas sobre geometría 3D.
- Capturas locales en .taste-skill/ (ignorado): edificio/plano en escritorio y móvil, y auditoría en 1440/768/390. No se cambió API, esquema de datos ni horarios.
