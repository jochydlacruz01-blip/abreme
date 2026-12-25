# PrimordiasFinanc

**Controla tu dinero. Construye tu futuro.**

Aplicación Android de finanzas personales para organizar ingresos, gastos, cuentas, presupuestos, deudas, metas y movimientos en distintas monedas.

## Datos y privacidad

El espacio financiero se guarda localmente en el dispositivo. Cuando la persona toca el botón de voz, Android abre el servicio de reconocimiento disponible en el dispositivo. Ese servicio puede procesar el audio fuera del teléfono según las condiciones de su proveedor. La aplicación prepara un borrador y no registra ningún movimiento hasta que la persona lo revisa y confirma.

## Pruebas

Con Node.js 24:

```bash
node --test test/*.test.js
```

## Compilación de prueba

El workflow **PrimordiasFinanc Android CI** ejecuta las pruebas JavaScript, genera un APK Debug y valida la compilación de un AAB Release sin firma.

En GitHub, abre **Actions → PrimordiasFinanc Android CI** y descarga el artefacto **PrimordiasFinanc-debug-apk**.

**Importante:** el APK Debug es únicamente para pruebas y no está listo para publicarse en Google Play. El AAB generado por CI no está firmado. Antes de actualizar una instalación de prueba, conserva un respaldo de tus datos financieros.
