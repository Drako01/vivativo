# Auditoría de experiencia de usuario

Revisión de la interfaz de Vivativo contra las diez heurísticas de Nielsen, hecha sobre el código y sobre el panel dibujado en un navegador con colores de VS Code. No reemplaza una prueba con usuarios.

Gravedad: **alta** impide o confunde una tarea; **media** la hace lenta o poco clara; **baja** es de pulido.

## Hallazgos

| #   | Heurística                      | Problema encontrado                                                                                                 | Gravedad | Estado      |
| --- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------- | ----------- |
| 1   | 3. Control y libertad           | Con una acción en curso, el panel bloqueaba todos los botones, incluido el de detener.                              | Alta     | Corregido   |
| 2   | 8. Diseño minimalista           | Treinta acciones idénticas, todas como botón principal, sin jerarquía. El panel medía el doble de la pantalla.      | Alta     | Corregido   |
| 3   | 5. Prevención de errores        | Todas las acciones parecían disponibles aunque faltara la configuración, un emulador o algo en marcha.              | Alta     | Corregido   |
| 4   | 1. Visibilidad del estado       | Los servicios quedaban al final, como una línea de texto, sin distinguir un fallo.                                  | Alta     | Corregido   |
| 5   | 10. Ayuda y documentación       | Nada indicaba por dónde empezar.                                                                                    | Alta     | Corregido   |
| 6   | 2. Lenguaje del usuario         | Nombres internos y jerga: «Orquestación del workspace», «Ciclo de vida Android», «Listar AVD instalados».           | Alta     | Corregido   |
| 7   | 6. Reconocer en vez de recordar | Ninguna acción explicaba qué hacía ni se reconocía de un vistazo.                                                   | Media    | Corregido   |
| 8   | 7. Flexibilidad                 | No se podía elegir el idioma sin cambiar el de VS Code.                                                             | Alta     | Corregido   |
| 9   | 2. y 8. Lenguaje y minimalismo  | El análisis, el plan de ejecución y parte de Android se muestran como bloques de JSON en el panel de salida.        | Alta     | Corregido   |
| 10  | 4. Consistencia                 | Varios mensajes de error y avisos nombran botones con otro texto, y los comandos de VS Code usan nombres distintos. | Alta     | Corregido   |
| 11  | 6. Reconocer en vez de recordar | Varias listas de selección se abren sin título ni explicación de qué se está eligiendo.                             | Media    | Corregido   |
| 12  | 7. Flexibilidad y eficiencia    | Enviar «Atrás» al emulador pide elegir en una lista y además confirmar.                                             | Media    | Se mantiene |
| 13  | 1. Visibilidad del estado       | Al terminar algunas acciones no hay un aviso con el paso siguiente.                                                 | Media    | Corregido   |
| 14  | 3. Control y libertad           | Abrir la sección lateral de Vivativo cierra la barra lateral sola.                                                  | Media    | Corregido   |
| 15  | 4. Consistencia                 | La vista en vivo, la vista web y las capturas no comparten el estilo del panel.                                     | Media    | Corregido   |
| 16  | 9. Reconocer y recuperarse      | Los errores ya explican causa y solución, pero no ofrecen un botón que lleve a resolverlos.                         | Media    | Corregido   |

El punto 12 se mantiene a propósito: toda acción sobre un dispositivo pide aprobación, y esa regla pesa más que ahorrar un paso. Para navegar con un solo clic están los botones Atrás, Inicio y Recientes de la pantalla en vivo, que se aprueba una vez al abrirla.

## Principios del rediseño

1. **Un solo paso recomendado.** La tarjeta superior muestra qué conviene hacer ahora y es el único lugar con un botón principal. El recorrido de tres etapas (configurar, iniciar, en marcha) muestra dónde está el proyecto.
2. **Organizar por objetivo.** Las pestañas son Proyecto, Android, Bases de datos y Ayuda. En Android, los grupos siguen el orden de trabajo: emulador, app, pantalla y mensajes.
3. **Nombrar el resultado.** Cada acción dice qué se obtiene y lleva una frase corta y un ícono propio.
4. **Explicar lo que falta.** Una acción que no se puede usar indica por qué. Si ningún elemento de un grupo se puede usar, el grupo muestra solo ese motivo.
5. **Detener siempre disponible.** Ninguna otra acción en curso lo bloquea.
6. **El tema manda.** Fondos y textos vienen del tema de VS Code; los colores de la marca se usan para estado y decoración. El estado nunca se comunica solo con color.
7. **Movimiento discreto.** Las animaciones indican actividad y se desactivan si el sistema pide menos movimiento.

Las reglas de disponibilidad viven en `packages/extension/src/control-panel-model.ts`, separadas del dibujo, y tienen sus propias pruebas. Los comandos siguen validando por su cuenta.

## Qué se comprobó y qué falta

Comprobado en un navegador, con colores que imitan los temas oscuro y claro de VS Code, a 1100 y 390 píxeles de ancho: sin errores de la página, sin desplazamiento horizontal, contraste de texto de al menos 4,5:1 (sin contar el degradado decorativo de la tarjeta superior), cambio de pestaña con las flechas y botón de detener disponible durante otra acción. Los controles deshabilitados quedan fuera de esa medición. En VS Code 1.99.0 se comprueba que el panel abre y cambia de idioma.

Dentro de VS Code 1.99.0, con el tema oscuro moderno, se recorrieron con un proyecto de ejemplo el panel, el plan de ejecución, el arranque, la vista web y la pantalla en vivo con un emulador temporal.

Falta verlo dentro de VS Code con el tema claro y el de alto contraste, recorrerlo con lector de pantalla y probarlo con personas.

## Fuera del diseño

Reunir las herramientas en un panel no agrega funciones que Vivativo no tiene. Por ejemplo, la inspección de bases de datos muestra la estructura, no los registros. Las funciones nuevas se deciden aparte.
