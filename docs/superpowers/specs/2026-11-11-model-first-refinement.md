# Refinamiento: el modelo como interfaz

El usuario pide centrar la página en el modelo, simplificar navegación y vista de pisos, usando Taste y Emil Kowalski. Esta iteración sustituye el directorio permanente del diseño anterior por navegación compacta.

Se conserva la dirección Taste Achromatic ledger existente: controles neutros y colores en el modelo real. El escenario llena el espacio disponible. Elegir piso no abre horarios automáticamente; seleccionar aula sí. El botón Ambientes permite consultar la lista con teclado. El panel puede cerrarse y funciona como hoja inferior en móvil.

| Antes | Después | Motivo |
| --- | --- | --- |
| Introducción, directorio y notas ocupan espacio permanente | Modelo a pantalla completa y una barra de pisos | La geometría es el contenido principal |
| Elegir piso abre el horario del primer aula | Plano sin panel hasta elegir aula o Ambientes | Evitar decisiones anticipadas |
| Cámara con transición de 420ms en toda interacción | 240ms para puntero, instantánea con teclado o movimiento reducido | Respuesta rápida según Emil |
| Controles sin respuesta de pulsación | Compresión sutil de 120ms para puntero | Confirmar la acción sin distraer |

## Verificación
Prueba CDP local: escenario superior al 80% de altura en escritorio, inicio sin panel, ocho pisos, apertura/cierre de ambientes, horario, búsqueda, retorno de foco, móvil sin desplazamiento y fallback 2D sin WebGL. Revisar capturas a 1440, 768 y 390px, ejecutar npm test y comprobar sintaxis de los módulos.

Resultados: prueba CDP aprobada, incluyendo Escape y retorno al edificio por teclado; npm test aprobado. Inspector Taste: 0 FAIL y 0 WARN. Se revisaron capturas de edificio y horario en escritorio y móvil, más la vista de tableta. La revisión independiente detectó que el botón Edificio perdía foco al ocultarse; se reprodujo con una prueba fallida y se corrigió devolviendo foco al piso actual. Sin cambios en base de datos ni horarios.
