package com.isaias.misueldo

import android.app.KeyguardManager
import android.os.Build
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.fragment.app.FragmentActivity
import android.app.AlertDialog
import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import android.util.Log
import android.util.Base64
import java.io.ByteArrayOutputStream
import android.net.Uri
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.view.WindowManager
import android.widget.Toast
import java.io.File

class MainActivity : FragmentActivity() {
    private var pendingFileChooser: ValueCallback<Array<Uri>>? = null
    @Volatile private var selectedDocumentUri: Uri? = null
    private var financeWebView: WebView? = null
    private var reportPrintWebView: WebView? = null
    @Volatile private var pendingBackupFile: File? = null
    @Volatile private var pendingCsvFile: File? = null
    private var pendingBackupFilename: String = "PrimordiasFinanc-respaldo.json"
    private var pendingVoiceResult: String? = null
    private var pendingVoiceError: String? = null
    private var voiceDeliveryAttempts = 0
    private var voiceDeliveryInFlight = false
    private var workspaceOpened = false
    private var deviceCredentialPrompt: BiometricPrompt? = null

    companion object {
        private const val FILE_CHOOSER_REQUEST_CODE = 4102
        private const val VOICE_REQUEST_CODE = 4103
        private const val BACKUP_CREATE_REQUEST_CODE = 4104
        private const val CSV_CREATE_REQUEST_CODE = 4106
        private const val DEVICE_CREDENTIAL_REQUEST_CODE = 4105
        private const val STATE_PENDING_BACKUP_FILE = "pending_backup_file"
        private const val STATE_PENDING_CSV_FILE = "pending_csv_file"
        private const val STATE_PENDING_BACKUP_FILENAME = "pending_backup_filename"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pendingBackupFile = savedInstanceState?.getString(STATE_PENDING_BACKUP_FILE)?.let(::File)?.takeIf { it.isFile }
        pendingCsvFile = savedInstanceState?.getString(STATE_PENDING_CSV_FILE)?.let(::File)?.takeIf { it.isFile }
        pendingBackupFilename = savedInstanceState?.getString(STATE_PENDING_BACKUP_FILENAME)
            ?: "PrimordiasFinanc-respaldo.json"
        cleanupStaleExportFiles()
        // Oculta información financiera en capturas y vistas previas de aplicaciones recientes.
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        // La información financiera no se carga hasta validar la identidad con
        // la biometría o el bloqueo de pantalla que el usuario ya configuró.
        authenticateBeforeOpening()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString(STATE_PENDING_BACKUP_FILE, pendingBackupFile?.takeIf { it.isFile }?.absolutePath)
        outState.putString(STATE_PENDING_CSV_FILE, pendingCsvFile?.takeIf { it.isFile }?.absolutePath)
        outState.putString(STATE_PENDING_BACKUP_FILENAME, pendingBackupFilename)
        super.onSaveInstanceState(outState)
    }

    private fun authenticateBeforeOpening() {
        if (workspaceOpened || isFinishing) return
        val manager = BiometricManager.from(this)
        when (manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)) {
            BiometricManager.BIOMETRIC_SUCCESS -> showBiometricPrompt()
            else -> authenticateWithPhoneCredential()
        }
    }

    private fun showBiometricPrompt() {
        val executor = java.util.concurrent.Executor { command -> runOnUiThread(command) }
        val prompt = BiometricPrompt(this, executor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                super.onAuthenticationSucceeded(result)
                openFinancialWorkspace()
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                super.onAuthenticationError(errorCode, errString)
                if (errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON) {
                    authenticateWithPhoneCredential()
                } else {
                    showAuthenticationRetry("No se pudo confirmar tu identidad. Usa la seguridad de tu teléfono para entrar.")
                }
            }
        })
        val promptInfo = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Desbloquear PrimordiasFinanc")
            .setSubtitle("Confirma tu identidad con el teléfono")
            .setNegativeButtonText("Usar PIN, patrón o contraseña")
            .build()
        prompt.authenticate(promptInfo)
    }

    private fun authenticateWithPhoneCredential() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val manager = BiometricManager.from(this)
            if (manager.canAuthenticate(BiometricManager.Authenticators.DEVICE_CREDENTIAL) != BiometricManager.BIOMETRIC_SUCCESS) {
                requirePhoneScreenLock()
                return
            }
            val executor = java.util.concurrent.Executor { command -> runOnUiThread(command) }
            deviceCredentialPrompt = BiometricPrompt(this, executor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    super.onAuthenticationSucceeded(result)
                    openFinancialWorkspace()
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    super.onAuthenticationError(errorCode, errString)
                    showAuthenticationRetry("No se desbloqueó la aplicación. Inténtalo de nuevo.")
                }
            })
            val promptInfo = BiometricPrompt.PromptInfo.Builder()
                .setTitle("Desbloquear PrimordiasFinanc")
                .setSubtitle("Usa el PIN, patrón o contraseña de tu teléfono")
                .setAllowedAuthenticators(BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                .build()
            deviceCredentialPrompt?.authenticate(promptInfo)
            return
        }

        @Suppress("DEPRECATION")
        val keyguard = getSystemService(KEYGUARD_SERVICE) as KeyguardManager
        if (!keyguard.isKeyguardSecure) {
            requirePhoneScreenLock()
            return
        }
        @Suppress("DEPRECATION")
        val intent = keyguard.createConfirmDeviceCredentialIntent(
            "Desbloquear PrimordiasFinanc",
            "Confirma el PIN, patrón o contraseña de tu teléfono"
        )
        if (intent == null) {
            requirePhoneScreenLock()
            return
        }
        try {
            startActivityForResult(intent, DEVICE_CREDENTIAL_REQUEST_CODE)
        } catch (_: Exception) {
            requirePhoneScreenLock()
        }
    }

    private fun requirePhoneScreenLock() {
        AlertDialog.Builder(this)
            .setTitle("Activa el bloqueo de tu teléfono")
            .setMessage("PrimordiasFinanc utiliza la seguridad que ya tiene tu teléfono. Configura un PIN, patrón o contraseña (y, si quieres, huella o reconocimiento facial) en los ajustes de seguridad para proteger tus finanzas.")
            .setCancelable(false)
            .setPositiveButton("Abrir ajustes") { _, _ ->
                try {
                    startActivity(Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS))
                } catch (_: Exception) {
                    finish()
                }
            }
            .setNegativeButton("Salir") { _, _ -> finish() }
            .show()
    }

    private fun showAuthenticationRetry(message: String) {
        if (isFinishing || workspaceOpened) return
        AlertDialog.Builder(this)
            .setTitle("Aplicación protegida")
            .setMessage(message)
            .setCancelable(false)
            .setPositiveButton("Intentar de nuevo") { _, _ -> authenticateBeforeOpening() }
            .setNegativeButton("Salir") { _, _ -> finish() }
            .show()
    }

    private fun openFinancialWorkspace() {
        if (workspaceOpened || isFinishing) return
        workspaceOpened = true
        val web = WebView(this)
        financeWebView = web
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.safeBrowsingEnabled = true
        web.settings.allowFileAccessFromFileURLs = false
        web.settings.allowUniversalAccessFromFileURLs = false
        web.settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                deliverPendingVoiceResult()
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?, request: android.webkit.WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return true
                return uri.scheme != "file" || !uri.path.orEmpty().startsWith("/android_asset/")
            }

            @Suppress("DEPRECATION")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                val uri = Uri.parse(url ?: return true)
                return uri.scheme != "file" || !uri.path.orEmpty().startsWith("/android_asset/")
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onJsConfirm(
                view: WebView?, url: String?, message: String?, result: JsResult?
            ): Boolean {
                AlertDialog.Builder(this@MainActivity)
                    .setMessage(message.orEmpty())
                    .setPositiveButton(android.R.string.ok) { _, _ -> result?.confirm() }
                    .setNegativeButton(android.R.string.cancel) { _, _ -> result?.cancel() }
                    .setOnCancelListener { result?.cancel() }
                    .show()
                return true
            }

            override fun onShowFileChooser(
                webView: WebView?, filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (filePathCallback == null) return false
                pendingFileChooser?.onReceiveValue(null)
                selectedDocumentUri = null
                pendingFileChooser = filePathCallback
                val chooser = try {
                    fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                } catch (_: Exception) {
                    pendingFileChooser?.onReceiveValue(null)
                    pendingFileChooser = null
                    return false
                }
                return try {
                    startActivityForResult(chooser, FILE_CHOOSER_REQUEST_CODE)
                    true
                } catch (_: ActivityNotFoundException) {
                    pendingFileChooser?.onReceiveValue(null)
                    pendingFileChooser = null
                    false
                }
            }
        }
        web.addJavascriptInterface(Puente(), "Android")
        val root = FrameLayout(this)
        root.addView(web)
        root.setOnApplyWindowInsetsListener { v, i ->
            v.setPadding(
                i.systemWindowInsetLeft, i.systemWindowInsetTop,
                i.systemWindowInsetRight, i.systemWindowInsetBottom
            )
            i
        }
        setContentView(root)
        web.loadUrl("file:///android_asset/index.html")
    }

    @Deprecated("Deprecated in Android API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == DEVICE_CREDENTIAL_REQUEST_CODE) {
            if (resultCode == RESULT_OK) openFinancialWorkspace()
            else showAuthenticationRetry("No se desbloqueó la aplicación. Inténtalo de nuevo.")
            return
        }
        if (requestCode == VOICE_REQUEST_CODE) {
            val results = if (resultCode == RESULT_OK) {
                data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            } else null
            val spoken = results?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() }
            Log.i("PrimordiasFinancVoice", "Recognizer returned resultCode=$resultCode, hasText=${spoken != null}, alternatives=${results?.size ?: 0}")
            pendingVoiceResult = spoken
            pendingVoiceError = if (spoken == null) {
                if (resultCode == RESULT_OK) {
                    "Android no devolvió palabras reconocidas. Inténtalo de nuevo."
                } else {
                    "Android canceló el reconocimiento. No se guardó ningún movimiento."
                }
            } else null
            voiceDeliveryAttempts = 0
            deliverPendingVoiceResult()
            return
        }
        if (requestCode == CSV_CREATE_REQUEST_CODE) {
            val source = pendingCsvFile
            pendingCsvFile = null
            val uri = if (resultCode == RESULT_OK) data?.data else null
            if (uri == null || source == null || !source.isFile) {
                source?.delete()
                Toast.makeText(this, "No se guardó el archivo CSV. Puedes intentarlo de nuevo.", Toast.LENGTH_LONG).show()
                return
            }
            try {
                val csvBytes = source.readBytes()
                if (csvBytes.isEmpty() || csvBytes.size > 10 * 1024 * 1024) {
                    throw IllegalStateException("El archivo CSV está vacío o supera el tamaño permitido.")
                }
                writeAndVerifyDocument(uri, csvBytes)
                Toast.makeText(this, "Archivo CSV guardado y verificado correctamente.", Toast.LENGTH_LONG).show()
            } catch (error: Exception) {
                Log.e("PrimordiasFinancCSV", "No se pudo guardar o verificar el archivo CSV", error)
                Toast.makeText(this, "No se pudo verificar el archivo CSV. Elige otra ubicación e inténtalo de nuevo.", Toast.LENGTH_LONG).show()
            } finally {
                source.delete()
            }
            return
        }
        if (requestCode == BACKUP_CREATE_REQUEST_CODE) {
            val source = pendingBackupFile
            pendingBackupFile = null
            val uri = if (resultCode == RESULT_OK) data?.data else null
            if (uri == null || source == null || !source.isFile) {
                source?.delete()
                Toast.makeText(this, "No se guardó la copia. Puedes intentarlo de nuevo.", Toast.LENGTH_LONG).show()
                return
            }
            try {
                val backupBytes = source.readBytes()
                if (backupBytes.isEmpty() || backupBytes.size > 10 * 1024 * 1024) {
                    throw IllegalStateException("La copia está vacía o supera el tamaño permitido.")
                }
                writeAndVerifyDocument(uri, backupBytes)
                Toast.makeText(this, "Copia de seguridad guardada y verificada correctamente.", Toast.LENGTH_LONG).show()
            } catch (error: Exception) {
                Log.e("PrimordiasFinancBackup", "No se pudo guardar o verificar la copia", error)
                Toast.makeText(this, "No se pudo verificar la copia. Elige otra ubicación e inténtalo de nuevo.", Toast.LENGTH_LONG).show()
            } finally {
                source.delete()
            }
            return
        }
        if (requestCode == FILE_CHOOSER_REQUEST_CODE) {
            val callback = pendingFileChooser
            pendingFileChooser = null
            val results = if (resultCode == RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            } else null
            selectedDocumentUri = results?.firstOrNull()
            callback?.onReceiveValue(results)
            return
        }
        super.onActivityResult(requestCode, resultCode, data)
    }

    private fun cleanupStaleExportFiles() {
        val active = setOfNotNull(pendingBackupFile?.absolutePath, pendingCsvFile?.absolutePath)
        val cutoff = System.currentTimeMillis() - 24L * 60L * 60L * 1000L
        noBackupFilesDir.listFiles()?.forEach { file ->
            val isExport = file.name.startsWith("primordiasfinanc-backup-") ||
                file.name.startsWith("primordiasfinanc-csv-")
            if (isExport && file.absolutePath !in active && file.lastModified() < cutoff) file.delete()
        }
    }

    private fun writeAndVerifyDocument(uri: Uri, expectedBytes: ByteArray) {
        if (expectedBytes.isEmpty() || expectedBytes.size > 10 * 1024 * 1024) {
            throw IllegalStateException("El archivo está vacío o supera el tamaño permitido.")
        }
        contentResolver.openOutputStream(uri, "w")?.use { output ->
            output.write(expectedBytes)
            output.flush()
        } ?: throw IllegalStateException("No se pudo abrir el archivo seleccionado.")
        val storedBytes = contentResolver.openInputStream(uri)?.use { input ->
            val output = ByteArrayOutputStream(minOf(expectedBytes.size, 8192))
            val buffer = ByteArray(8192)
            var total = 0
            while (true) {
                val count = input.read(buffer)
                if (count < 0) break
                total += count
                if (total > expectedBytes.size) {
                    throw IllegalStateException("El archivo guardado supera el tamaño del contenido original.")
                }
                output.write(buffer, 0, count)
            }
            output.toByteArray()
        } ?: throw IllegalStateException("No se pudo volver a leer el archivo guardado.")
        if (!expectedBytes.contentEquals(storedBytes)) {
            throw IllegalStateException("El contenido leído no coincide con el archivo original.")
        }
    }

    /**
     * Android puede devolver la transcripción mientras WebView está recargando o
     * antes de que finance-ui.js publique su interfaz. Se conserva el resultado
     * hasta recibir confirmación de entrega, sin guardar ni repetir movimientos.
     */
    private fun deliverPendingVoiceResult() {
        val spoken = pendingVoiceResult
        val error = pendingVoiceError
        if (spoken == null && error == null) return
        if (voiceDeliveryInFlight) return
        val web = financeWebView ?: return
        voiceDeliveryInFlight = true
        web.post {
            val payload = org.json.JSONObject.quote(spoken ?: "")
            val errorPayload = org.json.JSONObject.quote(error ?: "")
            val script = if (spoken != null) {
                "(function(){var ui=window.PrimordiasFinancVoiceUI;" +
                    "if(!ui||typeof ui.onResult!=='function')return 'ui-not-ready';" +
                    "var outcome=ui.onResult($payload);" +
                    "return outcome==='accepted'?'delivered':'ui-processing-error';})()"
            } else {
                "(function(){var ui=window.PrimordiasFinancVoiceUI;" +
                    "if(!ui||typeof ui.onError!=='function')return 'ui-not-ready';" +
                    "ui.onError($errorPayload);return 'delivered';})()"
            }
            web.evaluateJavascript(script) { value ->
                voiceDeliveryInFlight = false
                if (value == "\"delivered\"") {
                    // Limpiar solo el mismo resultado que se acaba de entregar.
                    if (pendingVoiceResult == spoken && pendingVoiceError == error) {
                        pendingVoiceResult = null
                        pendingVoiceError = null
                        voiceDeliveryAttempts = 0
                    }
                } else if (pendingVoiceResult == spoken && pendingVoiceError == error) {
                    voiceDeliveryAttempts++
                    if (voiceDeliveryAttempts <= 20) {
                        web.postDelayed({ deliverPendingVoiceResult() }, 150L)
                    } else {
                        Log.e("PrimordiasFinancVoice", "La interfaz de voz no estuvo disponible tras varios intentos; el resultado permanece pendiente.")
                        Toast.makeText(this, "No se pudo abrir la vista previa. Vuelve a la pantalla financiera e inténtalo otra vez.", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        pendingFileChooser?.onReceiveValue(null)
        pendingFileChooser = null
        reportPrintWebView?.apply { stopLoading(); destroy() }
        reportPrintWebView = null
        financeWebView?.apply {
            stopLoading()
            removeJavascriptInterface("Android")
            destroy()
        }
        financeWebView = null
        if (isFinishing && !isChangingConfigurations) {
            pendingBackupFile?.delete()
            pendingCsvFile?.delete()
        }
        pendingBackupFile = null
        pendingCsvFile = null
        pendingVoiceResult = null
        pendingVoiceError = null
        voiceDeliveryInFlight = false
        super.onDestroy()
    }

    private fun startVoiceRecognition() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Di el ingreso o gasto que quieres preparar")
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        try {
            startActivityForResult(intent, VOICE_REQUEST_CODE)
        } catch (_: ActivityNotFoundException) {
            financeWebView?.evaluateJavascript("window.PrimordiasFinancVoiceUI && window.PrimordiasFinancVoiceUI.onError('No hay un servicio de reconocimiento de voz disponible en este dispositivo.')", null)
        } catch (error: Exception) {
            Log.e("PrimordiasFinancVoice", "No se pudo iniciar el reconocimiento de voz", error)
            financeWebView?.evaluateJavascript("window.PrimordiasFinancVoiceUI && window.PrimordiasFinancVoiceUI.onError('Android no pudo iniciar el reconocimiento de voz. Revisa el servicio de voz del dispositivo.')", null)
        }
    }

    inner class Puente {
        @JavascriptInterface
        fun leerArchivoSeleccionado(): String {
            val uri = selectedDocumentUri ?: return "ERROR:No se recibió la ubicación del archivo seleccionado."
            return try {
                val output = ByteArrayOutputStream()
                val input = contentResolver.openInputStream(uri)
                    ?: throw IllegalStateException("Android no pudo abrir el documento seleccionado.")
                input.use { stream ->
                    val buffer = ByteArray(8192)
                    var total = 0
                    while (true) {
                        val count = stream.read(buffer)
                        if (count < 0) break
                        total += count
                        if (total > 10 * 1024 * 1024) {
                            throw IllegalStateException("El archivo supera el tamaño permitido de 10 MB.")
                        }
                        output.write(buffer, 0, count)
                    }
                }
                val bytes = output.toByteArray()
                if (bytes.isEmpty()) throw IllegalStateException("Android abrió el documento, pero no encontró contenido.")
                "OK:" + Base64.encodeToString(bytes, Base64.NO_WRAP)
            } catch (error: Exception) {
                Log.e("PrimordiasFinancBackup", "No se pudo leer el documento SAF seleccionado", error)
                "ERROR:" + (error.message ?: "No se pudo leer el documento seleccionado.")
            }
        }

        @JavascriptInterface
        fun reconocerVoz() {
            // Abrir directamente el reconocimiento del sistema, sin un aviso
            // intermedio propio de la aplicación cada vez que se usa la función.
            runOnUiThread { startVoiceRecognition() }
        }

        @JavascriptInterface
        fun exportarPdf(html: String, nombre: String) {
            if (html.length > 1_000_000 || !html.trimStart().startsWith("<!doctype html", ignoreCase = true)) {
                runOnUiThread { Toast.makeText(this@MainActivity, "El reporte no es válido para exportar.", Toast.LENGTH_LONG).show() }
                return
            }
            runOnUiThread {
                try {
                    reportPrintWebView?.apply { stopLoading(); destroy() }
                    val printWeb = WebView(this@MainActivity)
                    reportPrintWebView = printWeb
                    printWeb.settings.javaScriptEnabled = false
                    printWeb.settings.domStorageEnabled = false
                    printWeb.settings.allowFileAccess = false
                    printWeb.webViewClient = object : WebViewClient() {
                        override fun onPageFinished(view: WebView?, url: String?) {
                            super.onPageFinished(view, url)
                            try {
                                val safeTitle = nombre.take(80).replace(Regex("[^A-Za-z0-9._-]"), "-")
                                val adapter = printWeb.createPrintDocumentAdapter(safeTitle)
                                val attributes = PrintAttributes.Builder()
                                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                    .setResolution(PrintAttributes.Resolution("primordiasfinanc", "PDF", 300, 300))
                                    .setMinMargins(PrintAttributes.Margins(250, 300, 250, 300))
                                    .build()
                                val manager = getSystemService(Context.PRINT_SERVICE) as PrintManager
                                manager.print(safeTitle, adapter, attributes)
                            } catch (error: Exception) {
                                Log.e("PrimordiasFinancPDF", "No se pudo iniciar la impresión del reporte", error)
                                Toast.makeText(this@MainActivity, "No se pudo abrir la opción de guardar el PDF.", Toast.LENGTH_LONG).show()
                            }
                        }
                    }
                    printWeb.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
                } catch (error: Exception) {
                    Log.e("PrimordiasFinancPDF", "Error al preparar el reporte PDF", error)
                    Toast.makeText(this@MainActivity, "No se pudo preparar el reporte PDF.", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun guardarRespaldo(contenido: String, nombre: String) {
            // El límite se aplica a bytes UTF-8 reales, no a caracteres UTF-16.
            // Así se evita aceptar respaldos que superen 10 MiB por usar texto multibyte.
            if (contenido.isBlank() || contenido.toByteArray(Charsets.UTF_8).size > 10 * 1024 * 1024) {
                runOnUiThread { Toast.makeText(this@MainActivity, "La copia está vacía o supera el tamaño permitido.", Toast.LENGTH_LONG).show() }
                return
            }
            try {
                val bytes = contenido.toByteArray(Charsets.UTF_8)
                val temporary = File.createTempFile("primordiasfinanc-backup-", ".json", noBackupFilesDir)
                temporary.writeBytes(bytes)
                pendingBackupFile?.delete()
                pendingBackupFile = temporary
                runOnUiThread {
                    try {
                        pendingBackupFilename = nombre.take(80).replace(Regex("[^A-Za-z0-9._-]"), "-")
                        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "application/json"
                            putExtra(Intent.EXTRA_TITLE, pendingBackupFilename)
                        }
                        startActivityForResult(intent, BACKUP_CREATE_REQUEST_CODE)
                    } catch (error: Exception) {
                        pendingBackupFile?.delete()
                        pendingBackupFile = null
                        Log.e("PrimordiasFinancBackup", "No se pudo abrir el selector de ubicación", error)
                        Toast.makeText(this@MainActivity, "No se pudo abrir el selector para guardar la copia.", Toast.LENGTH_LONG).show()
                    }
                }
            } catch (error: Exception) {
                Log.e("PrimordiasFinancBackup", "No se pudo preparar el archivo temporal", error)
                runOnUiThread { Toast.makeText(this@MainActivity, "No se pudo preparar la copia de seguridad.", Toast.LENGTH_LONG).show() }
            }
        }

        @JavascriptInterface
        fun guardarCsv(contenido: String, nombre: String) {
            val csvBytes = contenido.toByteArray(Charsets.UTF_8)
            if (contenido.isBlank() || csvBytes.size > 10 * 1024 * 1024) {
                runOnUiThread { Toast.makeText(this@MainActivity, "El archivo CSV está vacío o supera el tamaño permitido.", Toast.LENGTH_LONG).show() }
                return
            }
            try {
                val temporary = File.createTempFile("primordiasfinanc-csv-", ".csv", noBackupFilesDir)
                temporary.writeBytes(csvBytes)
                pendingCsvFile?.delete()
                pendingCsvFile = temporary
                runOnUiThread {
                    try {
                        val safeName = nombre.take(80).replace(Regex("[^A-Za-z0-9._-]"), "-")
                        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "text/csv"
                            putExtra(Intent.EXTRA_TITLE, safeName)
                        }
                        startActivityForResult(intent, CSV_CREATE_REQUEST_CODE)
                    } catch (error: Exception) {
                        pendingCsvFile?.delete()
                        pendingCsvFile = null
                        Log.e("PrimordiasFinancCSV", "No se pudo abrir el selector para guardar CSV", error)
                        Toast.makeText(this@MainActivity, "No se pudo abrir el selector para guardar el archivo CSV.", Toast.LENGTH_LONG).show()
                    }
                }
            } catch (error: Exception) {
                Log.e("PrimordiasFinancCSV", "No se pudo preparar el archivo CSV temporal", error)
                runOnUiThread { Toast.makeText(this@MainActivity, "No se pudo preparar el archivo CSV.", Toast.LENGTH_LONG).show() }
            }
        }

        @JavascriptInterface
        fun compartir(texto: String) {
            if (texto.isBlank() || texto.length > 10 * 1024 * 1024 ||
                texto.toByteArray(Charsets.UTF_8).size > 10 * 1024 * 1024
            ) {
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "El contenido está vacío o supera el tamaño permitido para compartir.", Toast.LENGTH_LONG).show()
                }
                return
            }
            // Los métodos de JavascriptInterface se ejecutan fuera del hilo UI.
            // La apertura del selector de Android debe realizarse en el hilo principal.
            runOnUiThread {
                try {
                    val envio = Intent(Intent.ACTION_SEND)
                        .setType("text/plain")
                        .putExtra(Intent.EXTRA_TEXT, texto)
                    startActivity(Intent.createChooser(envio, "Compartir"))
                } catch (error: Exception) {
                    Log.e("PrimordiasFinancShare", "No se pudo abrir el selector para compartir", error)
                    Toast.makeText(this@MainActivity, "No se pudo abrir la opción para compartir.", Toast.LENGTH_LONG).show()
                }
            }
        }
    }
}
