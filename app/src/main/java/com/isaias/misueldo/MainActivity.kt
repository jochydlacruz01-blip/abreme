package com.isaias.misueldo

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import android.util.Log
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
import android.widget.Toast

class MainActivity : Activity() {
    private var pendingFileChooser: ValueCallback<Array<Uri>>? = null
    private var financeWebView: WebView? = null
    private var reportPrintWebView: WebView? = null
    private var pendingBackupContent: String? = null
    private var pendingBackupFilename: String = "PrimordiasFinanc-respaldo.json"
    private var pendingVoiceResult: String? = null
    private var pendingVoiceError: String? = null
    private var voiceDeliveryAttempts = 0
    private var voiceDeliveryInFlight = false

    companion object {
        private const val FILE_CHOOSER_REQUEST_CODE = 4102
        private const val VOICE_REQUEST_CODE = 4103
        private const val BACKUP_CREATE_REQUEST_CODE = 4104
    }

    @Suppress("DEPRECATION")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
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
                view: WebView?,
                request: android.webkit.WebResourceRequest?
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
                view: WebView?,
                url: String?,
                message: String?,
                result: JsResult?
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
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (filePathCallback == null) return false
                pendingFileChooser?.onReceiveValue(null)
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
                i.systemWindowInsetLeft,
                i.systemWindowInsetTop,
                i.systemWindowInsetRight,
                i.systemWindowInsetBottom
            )
            i
        }
        setContentView(root)
        web.loadUrl("file:///android_asset/index.html")
    }

    @Deprecated("Deprecated in Android API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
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
        if (requestCode == BACKUP_CREATE_REQUEST_CODE) {
            val content = pendingBackupContent
            pendingBackupContent = null
            val uri = if (resultCode == RESULT_OK) data?.data else null
            if (uri == null || content == null) {
                Toast.makeText(this, "No se guardó la copia. Puedes intentarlo de nuevo.", Toast.LENGTH_LONG).show()
                return
            }
            try {
                contentResolver.openOutputStream(uri, "w")?.use { output ->
                    output.write(content.toByteArray(Charsets.UTF_8))
                    output.flush()
                } ?: throw IllegalStateException("No se pudo abrir el archivo seleccionado.")
                Toast.makeText(this, "Copia de seguridad guardada correctamente.", Toast.LENGTH_LONG).show()
            } catch (error: Exception) {
                Log.e("PrimordiasFinancBackup", "No se pudo guardar la copia", error)
                Toast.makeText(this, "No se pudo guardar la copia. Elige otra ubicación.", Toast.LENGTH_LONG).show()
            }
            return
        }
        if (requestCode == FILE_CHOOSER_REQUEST_CODE) {
            val callback = pendingFileChooser
            pendingFileChooser = null
            val results = if (resultCode == RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            } else null
            callback?.onReceiveValue(results)
            return
        }
        super.onActivityResult(requestCode, resultCode, data)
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
                        pendingBackupContent = null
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
        fun reconocerVoz() {
            // Iniciar directamente: evitamos el diálogo informativo intermedio.
            // Android seguirá mostrando la interfaz propia del servicio de voz.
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
            if (contenido.isBlank() || contenido.length > 10 * 1024 * 1024) {
                runOnUiThread { Toast.makeText(this@MainActivity, "La copia está vacía o supera el tamaño permitido.", Toast.LENGTH_LONG).show() }
                return
            }
            runOnUiThread {
                try {
                    pendingBackupContent = contenido
                    pendingBackupFilename = nombre.take(80).replace(Regex("[^A-Za-z0-9._-]"), "-")
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "application/json"
                        putExtra(Intent.EXTRA_TITLE, pendingBackupFilename)
                    }
                    startActivityForResult(intent, BACKUP_CREATE_REQUEST_CODE)
                } catch (error: Exception) {
                    pendingBackupContent = null
                    Log.e("PrimordiasFinancBackup", "No se pudo abrir el selector de ubicación", error)
                    Toast.makeText(this@MainActivity, "No se pudo abrir el selector para guardar la copia.", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun compartir(texto: String) {
            val envio = Intent(Intent.ACTION_SEND)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_TEXT, texto)
            startActivity(Intent.createChooser(envio, "Compartir"))
        }
    }
}
