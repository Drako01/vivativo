# Guía de pruebas antes de publicar

Para la persona titular del proyecto. Reúne lo que las pruebas automáticas **no** cubren. Marcá cada punto y, si algo falla, anotá el código de error que muestra Vivativo y adjuntá el informe de **Preparar informe** después de revisarlo.

## 0. Preparación

- [ ] Instalar el VSIX. Se descarga como artefacto `vivativo-vsix` de la última ejecución de CI en Windows, y se instala con `code --install-extension vivativo-0.1.0.vsix`.
- [ ] Usar primero un proyecto de prueba o una copia, no uno con datos importantes.
- [ ] Descargar el servidor `scrcpy-server-v5.0.1` de la [publicación oficial](https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1) para la vista en vivo.

## 1. Panel e idioma

- [ ] El icono de la barra de actividades abre el panel en el centro.
- [ ] Con el selector de idioma del panel, los botones, diálogos y mensajes cambian entre español e inglés.
- [ ] La tarjeta superior recomienda el paso correcto antes de configurar, antes de iniciar, en marcha y cuando un servicio falla.
- [ ] **Detener** sigue disponible mientras otra acción está en curso.
- [ ] **Abrir en otra ventana** lo mueve a otra ventana y se puede volver.
- [ ] Se puede recorrer con el teclado y se ve bien con tema claro, oscuro y de alto contraste.
- [ ] En una carpeta sin confianza, los botones de ejecución quedan deshabilitados.

## 2. Proyecto y servicios

- [ ] **Analizar proyecto** reconoce tu proyecto.
- [ ] **Crear configuración** propone algo razonable. Guardalo como `vivativo.yaml`.
- [ ] **Iniciar proyecto** muestra el plan, pide aprobación y arranca en el orden correcto.
- [ ] Cambiar un script después de aprobar hace que se pida aprobación de nuevo.
- [ ] Con un puerto ocupado, avisa y **no** cierra el programa que lo usa.
- [ ] **Detener** cierra todo lo que abrió Vivativo y nada más.
- [ ] **Ver registros** muestra las líneas ordenadas.
- [ ] **Ver la web** funciona dentro de VS Code y en el navegador.
- [ ] Recarga inteligente: reinicia solo lo que corresponde; pausar y reanudar un servicio funciona.

## 3. Bases de datos

- [ ] **Contraseñas de bases** guarda, reemplaza y borra.
- [ ] El diálogo de inicio indica a qué bases se enviará cada credencial.
- [ ] Con una contraseña incorrecta, falla con un mensaje claro.
- [ ] Docker Compose: inicia, detiene solo lo propio y conserva los datos.
- [ ] Con una imagen faltante, **Descargar imagen de Docker** muestra el nombre antes de descargar.
- [ ] Una migración pide su propia confirmación; si la cancelás, no corre.
- [ ] **Ver estructura** lista tablas sin mostrar datos.

## 4. Android

- [ ] **Revisar mi computadora** da resultados correctos para tu equipo.
- [ ] **Crear emulador** crea el emulador y no toca los existentes.
- [ ] **Encender emulador** en modo administrado y externo, con perfil estándar y liviano.
- [ ] Al detener el workspace se cierra solo el emulador administrado.
- [ ] **Compilar app** compila un proyecto real, como Rumbelia. Es lo menos probado.
- [ ] **Instalar y abrir app** instala y abre; la app conserva sus datos.
- [ ] **Activar actualización automática** (Android): un cambio recompila y reinstala. Con un error de compilación, queda la versión anterior.
- [ ] Registros: captura y registro en vivo.
- [ ] **Guardar captura** y verla en la galería.

## 5. Vista en vivo

- [ ] Solo lectura e interactiva, en calidad estándar y liviana.
- [ ] Toque, arrastre, rueda y botones Atrás, Inicio y Recientes.
- [ ] Teclado en tu distribución: tildes, ñ y `@` con AltGr.
- [ ] Rotar el emulador.
- [ ] Cerrar la pestaña, también durante una rotación, sin errores de limpieza.
- [ ] Sesión de 30 minutos.
- [ ] **Abrir en scrcpy** con tu cliente scrcpy instalado. Nunca se probó con uno real.

## 6. Pilotos

Seguí [docs/pilots](pilots/README.md) con Rumbelia primero; después RedEvent, ArmoTuSitio y Virelua. Virelua debe usar un emulador distinto del de Rumbelia, y ninguno debe afectar los servicios del otro.

## 7. Decisiones y tareas tuyas

- [ ] **SQL Server:** si aceptás la licencia de Microsoft, ejecutá `VIVATIVO_ACCEPT_MSSQL_EULA=Y pnpm test:databases`.
- [ ] **Sitio:** subir el contenido de `landing/` (incluido `.htaccess`) a `vivativo.armotusitio.com.ar`, con certificado HTTPS. Comprobar que `http://` redirige, que una página inexistente muestra el error 404 y que las páginas cargan con estilos.
- [ ] **Textos legales:** pedir que los revise una persona profesional del derecho.
- [ ] **Contacto:** decidir si querés publicar un correo de contacto en el sitio.
- [ ] **GitHub:** activar el reporte privado de vulnerabilidades en la configuración de seguridad del repositorio; hoy está desactivado.
- [ ] **Revisión de seguridad independiente** antes de publicar (ver el [modelo de amenazas](security/threat-model.md)).
- [x] **Publicación:** la versión 0.1.0 se subió a las dos tiendas el 2026-11-29. Las siguientes se publican al integrar el PR que cambia la versión; ver la [guía de publicación](RELEASE.md).
