# Atlas: del edificio al horario

## Intención y enfoque elegido
La persona entra al edificio 3D y elige piso, ambiente y día para consultar horarios. El usuario eligió la recomendación presentada en el chat. Se descarta una portada con foto porque añade un paso; se conserva el explorador existente como base.

## Diseño
- El edificio ocupa el espacio principal desde la primera visita. Una lista lateral presenta los ocho niveles, sus nombres y ambientes reales.
- Cada nivel visible del modelo y cada fila del directorio abre su plano. El subsuelo también se ofrece en el directorio.
- En el plano, seleccionar un ambiente muestra sus horarios. Un control persistente permite volver al edificio. El buscador permite llegar directamente a un aula.
- Interfaz neutra, superficies blancas y gris piedra, tipografía Segoe UI existente. Los colores de fachada y ambientes pertenecen al modelo y sus datos. Se adopta Achromatic ledger de Taste; el edificio es el elemento propio del producto.
- Movimiento breve al cambiar vista, sin animación continua; respetar movimiento reducido. En móvil se apilan modelo y directorio, con controles táctiles y navegación por teclado.

## Alcance y límites
Se conservan Three.js, Node.js, SQLite, datos, edición y control de versiones. Sin dependencias nuevas ni integración de nube. Modelo esquemático, horarios de ejemplo identificados. Si WebGL falla, abrir plano 2D y mantener navegables todos los niveles.

## Validación
Verificar inicio en edificio, navegación por los ocho pisos, selección de aula y horario, vuelta al edificio, búsqueda, modo 2D, ausencia de WebGL y móvil. Ejecutar pruebas existentes y revisar capturas en 1440, 768 y 390 píxeles.
