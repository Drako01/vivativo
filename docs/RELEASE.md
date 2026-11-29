# Cómo publicar Vivativo

Publicar requiere la autorización expresa de la persona titular. El flujo [`publish.yml`](../.github/workflows/publish.yml) **solo se ejecuta a mano**: integrar cambios, crear etiquetas o esperar no publica nada.

## Qué hace el flujo

1. Exige que se lance desde `main`, con el texto `PUBLISH_VIVATIVO` y una versión preparada.
2. Prueba las bases de datos en Linux y revisa vulnerabilidades de las dependencias.
3. En Windows repite los controles, arma **un único VSIX**, lo instala en un VS Code limpio y registra su huella SHA-256 y su procedencia. Se arma en Windows porque incluye el supervisor de procesos de Windows, que solo se compila allí.
4. Publica ese mismo archivo en Visual Studio Marketplace y en Open VSX con identidades temporales (OIDC). No hay claves guardadas.
5. Crea la versión en GitHub solo si todas las tiendas pedidas respondieron bien.

La prueba con emulador real (`pnpm test:android`) no corre en este flujo: hay que ejecutarla antes en una computadora con el SDK de Android.

## Preparación, una sola vez

### Editor

La extensión se publica como `armotusitio.vivativo`, con el mismo editor que las demás extensiones del titular. El identificador **no se puede cambiar después de publicar**.

### GitHub

Los entornos son propios de cada repositorio: los de otros proyectos no se heredan. En **Settings → Environments** del repositorio `vivativo` crear `marketplace` y `open-vsx`, y limitar en cada uno las ramas de despliegue a `main`.

Opcionalmente se puede agregar un revisor obligatorio, para que cada publicación espere una aprobación. Sin revisor, cualquier persona con permiso de escritura puede lanzar el flujo escribiendo la confirmación.

### Visual Studio Marketplace

1. En la [página de administración](https://marketplace.visualstudio.com/manage), con el editor `armotusitio`, comprobar que el nombre de la extensión está disponible.
2. Configurar la publicación de confianza (Trusted Publishing) para el propietario `Drako01`, el repositorio `vivativo`, el flujo `publish.yml` y el entorno `marketplace`.

Si la tienda exige que la extensión ya exista para configurar esa confianza, la primera versión se sube desde la página de administración con el VSIX verificado.

### Open VSX

1. El espacio de nombres `armotusitio` ya existe y está verificado.
2. Configurar un publicador de confianza para el propietario `Drako01`, el repositorio `vivativo`, el flujo `publish.yml` y el entorno `open-vsx`.

Las pantallas de ambas tiendas cambian: ante una diferencia, manda su documentación vigente.

## La versión 0.1.0

El repositorio ya está preparado: versión `0.1.0` marcada como preliminar, sin `"private": true`, con su sección en `CHANGELOG.md` y el README de la tienda con capturas. Para publicarla:

1. Completar la [guía de pruebas](VALIDACION_DEL_TITULAR.md).
2. Elegir una de estas dos vías:
   - **Con el flujo (recomendada):** en GitHub, **Actions → publish → Run workflow**, sobre `main`, con `PUBLISH_VIVATIVO`, la versión `0.1.0` y `both`. Requiere la publicación de confianza configurada en las tiendas.
   - **A mano:** subir el VSIX verificado desde la [página de administración del Marketplace](https://marketplace.visualstudio.com/manage/publishers/armotusitio). Para sumar después Open VSX con el flujo, usar `open-vsx` en `registries`.
3. Comprobar la ficha en las tiendas e instalar desde cada una.
4. **Después** de que aparezca, actualizar el sitio, que todavía dice que no está publicada.

## En cada versión siguiente

1. Completar la guía de pruebas y ejecutar `pnpm test:android`.
2. En un PR: poner la versión nueva en `packages/extension/package.json`, agregar su sección `## x.y.z — AAAA-MM-DD` en `CHANGELOG.md` y actualizar capturas, README y sitio si cambió la interfaz.
3. Integrar el PR. **Integrar no publica nada.**
4. Lanzar el flujo como arriba, con la versión nueva, y comprobar las tiendas.

## Si algo falla

- **Quedó publicada en una sola tienda:** volver a lanzar el flujo con la otra en `registries`. Antes de hacerlo, tener presente que el flujo arma el paquete otra vez; si necesitás exactamente el mismo archivo, subí a mano el VSIX guardado como artefacto `release` de la primera ejecución.
- **Open VSX la muestra como inactiva:** el flujo lo informa como aviso. Suele deberse a un espacio de nombres sin verificar o a una revisión automática.
- **La versión tiene un error:** una versión publicada no se puede reemplazar. Se corrige con un número nuevo. No uses la opción de eliminar la extensión sin entender que puede ser irreversible.
