package com.isaias.misueldo

import android.app.Activity
import android.app.AlertDialog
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

    companion object {
        private const val FILE_CHOOSER_REQUEST_CODE = 4102
        private const val VOICE_REQUEST_CODE = 4103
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
            val results = if (resultCode == RESULT_OK) data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) else null
            val spoken = results?.firstOrNull()?.trim()?.takeIf { it.isNotEmpty() }
            Log.i("PrimordiasFinancVoice", "Recognizer returned resultCode=" + resultCode + ", hasData=" + (data != null) + ", resultCount=" + (results?.size ?: 0) + ", hasText=" + (spoken != null))
            Toast.makeText(this, if (spoken != null) "Voz reconocida; preparando vista previa…" else "Android terminó el reconocimiento sin texto.", Toast.LENGTH_LONG).show()
            val web = financeWebView
            if (web == null) { Log.e("PrimordiasFinancVoice", "WebView unavailable when voice result returned"); return }
            val message = if (spoken != null) {
                val payload = org.json.JSONObject.quote(spoken)
                "(function(){try{var ui=window.PrimordiasFinancVoiceUI;if(ui&&typeof ui.onResult==='function'){ui.onResult($payload);return 'delivered';}var s=document.getElementById('finance-voice-status');if(s)s.textContent='Android reconoció: '+$payload+'. La pantalla de registro todavía no está lista; vuelve a intentarlo.';return 'ui-not-ready';}catch(e){var s=document.getElementById('finance-voice-status');if(s)s.textContent='Error al mostrar la transcripción: '+String(e&&e.message||e);return 'ui-error';}})()"
            } else {
                val reason = if (resultCode == RESULT_OK) "Android no devolvió palabras reconocidas. Inténtalo de nuevo." else "Android canceló el reconocimiento (código " + resultCode + "). No se guardó ningún movimiento."
                val safeReason = org.json.JSONObject.quote(reason)
                "(function(){try{var ui=window.PrimordiasFinancVoiceUI;if(ui&&typeof ui.onError==='function'){ui.onError($safeReason);return 'delivered';}var s=document.getElementById('finance-voice-status');if(s)s.textContent=$safeReason;return 'ui-not-ready';}catch(e){return 'ui-error';}})()"
            }
            web.evaluateJavascript(message) { value ->
                Log.i("PrimordiasFinancVoice", "WebView voice callback result=" + value)
                if (value == null || value.contains("ui-not-ready") || value.contains("ui-error")) {
                    runOnUiThread { Toast.makeText(this, "La voz llegó a Android, pero PrimordiasFinanc no pudo mostrar el borrador. Se registró el diagnóstico.", Toast.LENGTH_LONG).show() }
                }
            }
            return
        }
        if (requestCode == FILE_CHOOSER_REQUEST_CODE) {
            val callback = pendingFileChooser
            pendingFileChooser = null
            val results = if (resultCode == RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            } else {
                null
            }
            callback?.onReceiveValue(results)
            return
        }
        super.onActivityResult(requestCode, resultCode, data)
    }

    override fun onDestroy() {
        pendingFileChooser?.onReceiveValue(null)
        pendingFileChooser = null
        financeWebView?.apply {
            stopLoading()
            removeJavascriptInterface("Android")
            destroy()
        }
        financeWebView = null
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
        }
    }

    inner class Puente {
        @JavascriptInterface
        fun reconocerVoz() {
            runOnUiThread {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Usar reconocimiento de voz")
                    .setMessage("Android abrirá su servicio de reconocimiento para convertir tu voz en texto. Ese servicio puede procesar el audio fuera del teléfono según sus propias condiciones. PrimordiasFinanc no guardará nada: podrás revisar y confirmar el movimiento antes de registrarlo.")
                    .setPositiveButton("Continuar") { _, _ -> startVoiceRecognition() }
                    .setNegativeButton("Ahora no", null)
                    .show()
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
