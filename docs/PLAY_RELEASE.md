# Preparación de publicación de PrimordiasFinanc en Google Play

## Configuración técnica ya preparada

- Application ID: `com.isaias.misueldo`.
- Android mínimo: API 26.
- `compileSdk` y `targetSdk`: API 36 (Android 16).
- Android Gradle Plugin: 8.9.1.
- Kotlin Gradle Plugin: 2.2.10.
- Gradle de CI: 8.11.1.
- JDK: 17.
- CI ensambla el APK de depuración y valida la generación de un AAB de release sin firma. Ese AAB de CI no es publicable.

Google Play exige API 36 o superior para nuevas aplicaciones y actualizaciones desde el 31 de agosto de 2026. La configuración de API 36 se hizo para cumplir ese requisito.

## Firma de subida: configuración pendiente del propietario

La firma de subida se configura únicamente mediante secretos de GitHub Actions. No se debe guardar el archivo de claves, contraseñas ni certificados privados en el repositorio ni en el código fuente.

1. Genera localmente una clave PKCS12 para subida con JDK 17:

   ```powershell
   keytool -genkeypair -v -keystore .\misueldo-upload.p12 -storetype PKCS12 -keyalg RSA -keysize 3072 -validity 10000 -alias misueldo-upload
   ```

2. Convierte el archivo a Base64 en PowerShell:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes(".\misueldo-upload.p12"))
   ```

3. En GitHub, abre **Settings → Secrets and variables → Actions** y crea estos secretos del repositorio:

   - `MISUELDO_UPLOAD_KEYSTORE_BASE64`: resultado Base64 del archivo PKCS12.
   - `MISUELDO_UPLOAD_STORE_PASSWORD`: contraseña del almacén.
   - `MISUELDO_UPLOAD_KEY_ALIAS`: `misueldo-upload` (o el alias que hayas elegido).
   - `MISUELDO_UPLOAD_KEY_PASSWORD`: contraseña de la clave.

4. Conserva una copia segura y externa del archivo PKCS12 y de sus contraseñas. No las compartas en chats ni las subas al repositorio.

5. Cuando los secretos estén configurados, ejecuta manualmente **PrimordiasFinanc Signed Release AAB** sobre la rama `feature/misueldo-complete-finance` y activa la confirmación `confirm_signed_build`.

El workflow verifica la firma y publica el AAB como artefacto descargable de GitHub Actions. No lo envía automáticamente a Google Play.

## Google Play App Signing

En Play Console, al crear la aplicación, completa la inscripción en Play App Signing. La clave PKCS12 configurada aquí es la **upload key**; Google Play debe administrar la **app signing key** usada para firmar los APK que se distribuyen a los usuarios.

## Verificaciones aún necesarias antes de publicar

- Confirmar la firma del AAB real y revisar su identidad de paquete y versionado.
- Revisar que las verificaciones de Bundletool, alineación ZIP de 16 KB y alineación ELF terminen correctamente en Actions.
- Instalar el APK universal generado desde el AAB y probar los flujos principales en dispositivos/emuladores; completar pruebas físicas en teléfonos y tabletas compatibles.
- Completar privacidad, política de privacidad alojada públicamente, formulario Data safety, declaración de funciones financieras, clasificación de contenido y ficha de tienda.
- Incorporar icono de launcher/adaptativo y recursos gráficos finales.
- Confirmar `versionCode`: conservar `1` si será la primera subida a Play Console; incrementarlo únicamente para cada actualización posterior.

La CI ahora valida el AAB con Bundletool, genera un APK universal desde el paquete y comprueba su alineación ZIP de 16 KB; también inspecciona la alineación ELF de las bibliotecas nativas incluidas. El workflow de publicación valida además el AAB firmado con Bundletool. Estas verificaciones automatizadas no sustituyen la instalación y prueba en dispositivos reales.
