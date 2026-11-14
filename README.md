☕ Café Imperio
Un cozy pixel-art café management tycoon donde automatizar no significa dejar de tomar decisiones.

Café Imperio es un videojuego de gestión de cafeterías para navegador. Empiezas atendiendo pedidos personalmente y, conforme crece el negocio, contratas baristas, mejoras equipos, amplías el menú y abres nuevas sucursales. La clave no es generar dinero con clics infinitos: es equilibrar demanda, calidad, reputación, capacidad de atención y rentabilidad.
Estado: v0.8.4 — Barista Balance + despliegue estable privado, disponible como aplicación modular TypeScript + Vite. El HTML monolítico se conserva como referencia ejecutable en `legacy/`.

🎮 Filosofía de diseño

- Idle, pero con decisiones: los empleados pueden operar el negocio, aunque salarios, alquiler, publicidad, precios y satisfacción siguen requiriendo atención.
- La habilidad importa: preparar bebidas manualmente debe ser entretenido y recompensar la precisión, sin ser obligatorio para cada venta.
- No hay una estrategia dominante permanente: contratar más empleados no siempre es la mejor inversión; también importan máquinas, marketing y gestión de filas.
- Dificultad justa: las bebidas avanzadas exigen más habilidad, pero compensan el tiempo invertido. Un error no debería arruinar una partida.
- Estética cozy: pixel art cálido, personajes animados, cafeterías con personalidad y una interfaz cómoda para escritorio y móvil.
- Progresión sostenible: llegar a la última sucursal no debería equivaler a terminar todo lo interesante del juego.
  ✅ Qué incluye la v0.8.4
  Gestión del negocio
- Cinco sucursales: Esquina Aurora, Paseo Central, Jardín Botánico, Distrito Creativo y Skyline Reserve.
- Clientes con pedidos y paciencia: las esperas excesivas pueden provocar abandonos y afectar la reputación.
- Empleados: contratación, entrenamiento, atributos de habilidad/velocidad, salarios y despido con confirmación.
- Economía: ingresos por ventas, ingredientes, nómina, alquiler, precios ajustables y resultados netos.
- Informe financiero: el HUD muestra saldo de caja en tiempo real y el resultado operativo del último periodo completo de 30 segundos.
- Mejoras: máquina de espresso, publicidad y decoración.
- Reputación y boca a boca: el marketing y la buena atención pueden generar crecimiento gradual de la demanda.
- Preferencias de clientes: algunos sugieren bebidas aún bloqueadas, incentivando ampliar el menú sin generar pedidos imposibles.
- Eventos temporales, misiones, progreso fuera de línea y cafetería animada en Canvas 2D.
  Preparación manual: The Barista Update
  Bebida Mecánica principal
  ☕ Espresso Una fase de aguja: extracción
  🥛 Latte Dos fases de aguja: extracción + texturizado de leche
  🍂 Cappuccino 3 vertidos sencillos + extracción + texturizado
  🍫 Mocha 3 vertidos con menor margen + chocolate + texturizado
  🧊 Cold Brew 4 capas en la configuración actual + infusión + dilución
  🍵 Matcha Latte Vertidos más exigentes + batido + equilibrio final

En bebidas avanzadas eliges la botella, mantienes presionado para verter y sueltas cerca de la marca objetivo. La estabilidad, el tiempo y el error influyen en la calidad. También existen personalizaciones como doble espresso o sin espuma, rachas de preparación y maestría por receta. El primer Cappuccino ofrece una introducción más indulgente. Las primeras tres entregas manuales funcionan como tutorial.

La v0.8.2 registra las últimas diez calificaciones por bebida para facilitar pruebas de balance.

El informe financiero es exclusivamente runtime: no se serializa en los slots. Cada movimiento se clasifica una vez como operación (ventas, ingredientes, salarios, renta o marketing), inversión, gasto extraordinario o bonificación. Las compras de mejoras/sucursales y las recompensas no inflan el resultado operativo; el panel las muestra aparte dentro del movimiento total de caja. Las pausas, pestañas en segundo plano y cambios de sucursal no crean tiempo simulado ni reinician el periodo activo.

Limitaciones conocidas: al cargar o iniciar una partida el informe vuelve al marcador neutral y empieza a acumular un nuevo periodo; no reconstruye informes históricos desde un guardado anterior. El progreso fuera de línea, las misiones y el fondo de emergencia se clasifican como bonificaciones no operativas, por lo que afectan al saldo y al movimiento de caja, pero no al resultado operativo.
🕹️ Controles de escritorio
Control Acción
N Atender el siguiente pedido disponible
1–6 Elegir una botella durante un vertido
Espacio (mantener) Verter ingrediente
Espacio (soltar) Terminar el vertido
Espacio (pulsar) Detener la aguja en el acabado
Q Usar preparación rápida cuando esté desbloqueada
F Ampliar o minimizar el taller en escritorio
Esc Minimizar el taller o cancelar el pedido desde la vista normal

También hay controles con mouse y pantalla táctil. El juego debe impedir que Espacio desplace la página mientras controla un pedido, incluidos los eventos repetidos al mantener la tecla.
🚀 Ejecutar el proyecto modular

Requisitos: Node.js LTS recomendado y npm.

```bash
npm install
npm run dev
```

Después abre la URL que muestre Vite. También están disponibles:

```bash
npm run build       # build de producción
npm run typecheck   # TypeScript estricto
npm test            # pruebas unitarias Vitest
npm run test:e2e    # regresión Playwright
```

### 🧪 Barista Lab (solo desarrollo)

Con el servidor de Vite activo, abre `http://localhost:5173/lab/barista`. Barista Lab reutiliza `BaristaMinigame` y permite probar cualquier bebida, incluso recetas bloqueadas, con personalizaciones, ajustes temporales de dificultad, intentos manuales, simulaciones headless y replay determinista.

- Los intentos manuales conservan las últimas diez pruebas por receta con grado, calidad, precisión, duración y payout simulado.
- Las simulaciones se muestran en un bloque separado y se identifican como datos de agentes automatizados; no representan dificultad humana.
- Cada intento guarda semilla, configuración inicial, timestamps, frames relevantes y acciones ordenadas para reproducirlo.
- Las bebidas de dos fases guardan la precisión de cada parada de aguja por separado; la calidad final promedia esas contribuciones para conservar el balance de producción.
- Los resultados se pueden exportar como JSON o CSV.
- El laboratorio no crea `Game`, `SaveManager` ni acceso a `localStorage`: no modifica slots, reputación, economía ni estadísticas de una partida.

La entrada del laboratorio solo se importa cuando `import.meta.env.DEV` es verdadero. El build de producción genera únicamente la entrada normal de la cafetería y no incluye el bundle del laboratorio.

### 🚀 Despliegue estable privado

El flujo de release está documentado en [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). `npm run release:build` valida TypeScript, Vitest, Playwright y el build de producción; genera un artefacto versionado con el commit Git y rechaza mapas de fuente, rutas de desarrollo y archivos del repositorio. `npm run deploy:stable` usa SSH/rsync, conserva releases anteriores y activa `current` mediante un cambio atómico de symlink. La publicación HTTPS se realiza mediante Tailscale Serve; el servidor HTTP local escucha únicamente en `127.0.0.1`.

La versión monolítica original sigue disponible en `cafe_imperio_barista_balance_v082.html` y en `legacy/cafe_imperio_barista_balance_v082.html`.

💾 Partidas y compatibilidad

- Hay tres slots locales independientes, guardados mediante localStorage.
- Cada slot puede exportarse a JSON e importarse desde la pantalla de partidas.
- El archivo exportado utiliza format: "cafe-imperio-save", schemaVersion: 1 y un objeto state.
- La v0.8.2 emplea las claves cafe_imperio_slot_v082_1, \_2 y \_3.
- El juego intenta copiar partidas previas compatibles al detectar sus claves, sin borrar los originales.
- El almacenamiento automático depende del navegador y del origen (dominio, puerto o ruta de archivo). Para trasladar una partida, el método recomendado es exportar/importar JSON.
  Regla de desarrollo: no introducir cambios que invaliden las partidas anteriores sin implementar una migración. Validar los archivos importados, evitar sobrescrituras accidentales y mantener pruebas con respaldos reales anonimizados.
🏗️ Arquitectura modular implementada

La aplicación usa TypeScript estricto, Vite, Canvas 2D y CSS sin framework de UI ni motor de juego. Las responsabilidades están documentadas en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). El HTML original se conserva sin cambios para comparar visual y funcionalmente.

- `src/core/`: estado tipado, orquestación del juego, eventos y game loop.
- `src/data/`: sucursales, recetas y constantes de balance extraídas del prototipo.
- `src/systems/`: economía, clientes, personal, reputación, eventos y progresión.
- `src/barista/`: recetas, vertidos, aguja, grading, combos y maestría.
- `src/rendering/`: escena Canvas, personajes, animación y taza pixel art.
- `src/ui/`: interfaz DOM, taller, controles y selección de slots.
- `src/persistence/`: validación, normalización, migración y serialización de partidas.
- `src/lab/`: entorno de pruebas aislado para el motor barista, simulaciones, métricas, exportación y replay determinista; nunca se conecta a `Game` o `SaveManager`.
- `tests/`: pruebas unitarias deterministas y pruebas de navegador.

El criterio de aceptación de la migración es que una partida v0.8.2 pueda importarse, jugarse, guardarse, exportarse y volver a cargarse sin perder empleados, sucursales, reputación, recetas ni maestría.
   🗺️ Próximos hitos

- v0.9 — Signature Drinks: tickets VIP escasos y opcionales, con recompensas por habilidad; una bebida distintiva por sucursal.
- v1.0 — Regular Customers: clientes habituales, diálogo ligero y preferencias.
- v1.1 — Branch Identity: reglas más diferenciadas por sucursal, recursos compartidos y resumen de la cadena.
- v1.2 — Cozy Interactions: movimiento e interacciones dentro del local cuando la operación esté bajo control.
- Futuras versiones: misiones renovables, especialidades de empleados, decisiones de mejoras y contenido de endgame.
  Balance basado en datos
  Antes de modificar drásticamente costos o tiempos de progresión, crear un simulador reproducible con semillas aleatorias configurables. Medir tiempo de apertura de sucursales, beneficio neto, abandono de clientes, capacidad de atención y rendimiento de las distintas estrategias. Las metas de progresión deben basarse en pruebas, no solo en estimaciones de fórmulas.
  🤝 Cómo contribuir
  Por ahora es un proyecto en desarrollo. Para cualquier cambio:

1. Explica qué experiencia del jugador mejora y qué sistemas afecta.
2. Realiza cambios pequeños y verificables; evita mezclar refactorizaciones con rebalanceos.
3. Comprueba teclado, mouse, móvil y compatibilidad de guardados.
4. Documenta las nuevas mecánicas y sus parámetros antes de cambiar la dificultad.
   Licencia: pendiente de definir. Hasta añadir una licencia explícita, este repositorio no concede automáticamente permisos de reutilización o distribución del código.
