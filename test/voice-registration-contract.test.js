const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..','app','src','main');
const html=fs.readFileSync(path.join(root,'assets','index.html'),'utf8');
const ui=fs.readFileSync(path.join(root,'assets','engines','finance-ui.js'),'utf8');
const native=fs.readFileSync(path.join(root,'java','com','isaias','misueldo','MainActivity.kt'),'utf8');
test('el registro por voz tiene acceso visible y una vista previa antes de guardar',()=>{
 assert.match(html,/id="finance-voice-start"/);assert.match(html,/id="finance-voice-preview"/);assert.match(html,/engines\/voice-command\.js/);
 assert.match(ui,/Revisa y corrige los datos/);assert.match(ui,/Confirmar y guardar/);assert.match(ui,/No se guardará hasta que pulses/);
});
test('el borrador exige cuenta compatible, categoría y confirmación explícita',()=>{
 assert.match(ui,/account\.currency!==draft\.currency/);assert.match(ui,/if\(!accountId\)/);assert.match(ui,/if\(!category\)/);assert.match(ui,/cents\(amount,account\.currency\)/);assert.match(ui,/form\.requestSubmit\(\)/);
 assert.match(ui,/finance-voice-cancel/);assert.match(ui,/Registro cancelado\. No se guardó ningún movimiento/);
});
test('Android solicita consentimiento informado antes de iniciar el reconocimiento nativo',()=>{
 assert.match(native,/setTitle\("Antes de usar el registro por voz"\)/);
 assert.match(native,/Según el proveedor, el audio podría procesarse fuera de este teléfono/);
 assert.match(native,/nada se guarda hasta que revises y confirmes el movimiento/);
 assert.match(native,/setPositiveButton\("Continuar"\) \{ _, _ -> startVoiceRecognition\(\) \}/);
 assert.match(native,/setNegativeButton\("Cancelar"\)/);
 assert.match(native,/RecognizerIntent\.ACTION_RECOGNIZE_SPEECH/);
 assert.match(native,/VOICE_REQUEST_CODE/);
 assert.match(native,/window\.PrimordiasFinancVoiceUI/);
 assert.match(ui,/window\.PrimordiasFinancVoiceUI=window\.MiSueldoVoiceUI/);
});

test('Android conserva y entrega una transcripción cuando WebView y su interfaz JavaScript están listas',()=>{
 assert.match(native,/private var pendingVoiceResult: String\? = null/);
 assert.match(native,/override fun onPageFinished/);
 assert.match(native,/deliverPendingVoiceResult\(\)/);
 assert.match(native,/web\.postDelayed\(\{ deliverPendingVoiceResult\(\) \}, 150L\)/);
 assert.match(native,/voiceDeliveryAttempts <= 20/);
 assert.match(native,/voiceDeliveryInFlight/);
 assert.match(native,/pendingVoiceResult = null/);
 assert.match(native,/ui\.onResult\(\$payload\)/);
});

test('la interfaz de voz se registra antes de inicializar los manejadores financieros',()=>{
 const voiceInit=ui.indexOf('window.PrimordiasFinancVoiceUI=window.MiSueldoVoiceUI');
 const firstFinanceBinding=ui.indexOf("$('finance-getting-started').addEventListener");
 assert.ok(voiceInit>=0,'la interfaz pública debe existir');
 assert.ok(firstFinanceBinding>voiceInit,'el puente de voz debe quedar listo antes de los manejadores posteriores');
});

test('la transcripción siempre queda visible aunque el intérprete no pueda crear un borrador',()=>{
 assert.match(ui,/Texto reconocido:/);
 assert.match(ui,/Escuché lo siguiente/);
 assert.match(ui,/window\.MiSueldoVoiceCommand\|\|typeof window\.MiSueldoVoiceCommand\.parse/);
 assert.match(ui,/return 'accepted'/);
 assert.match(ui,/return 'failed'/);
});
test('Android solo consume la transcripción cuando la interfaz confirma que la procesó',()=>{
 assert.match(native,/outcome===\x27accepted\x27\?\x27delivered\x27:\x27ui-processing-error\x27/);
 assert.ok(native.includes('value == "\\"delivered\\""'),"Kotlin debe comparar el resultado JSON serializado con delivered");
 assert.match(native,/Recognizer returned resultCode=/);
});

test('el panel separa cada moneda y mantiene visibles los importes de ingresos y gastos',()=>{
 assert.match(html,/#finance-dashboard-kpis\.finance-kpis\{display:block!important/);
 assert.ok(html.includes('.finance-currency-group>.finance-kpis'));
 assert.match(html,/overflow-wrap:anywhere/);
 assert.match(html,/white-space:normal;overflow:visible;text-overflow:clip/);
 assert.match(html,/color-scheme:dark/);
 assert.ok(html.includes('linear-gradient(155deg,#071522'));
});
test('la vista previa de voz presenta un resumen ordenado y campos editables',()=>{
 assert.match(ui,/voice-draft-summary/);
 assert.match(ui,/voice-draft-amount/);
 assert.match(ui,/voice-draft-transcript/);
 assert.match(ui,/voice-draft-fields/);
 assert.match(ui,/voice-draft-safety/);
 assert.match(ui,/voice-draft-actions/);
 assert.match(ui,/Moneda principal/);
});

test('los depósitos a ahorro por voz se confirman como transferencias internas entre dos cuentas',()=>{
 assert.match(ui,/draft\.type==='transfer'/);
 assert.match(ui,/data-finance-action="transfer"/);
 assert.match(ui,/finance-voice-from/);
 assert.match(ui,/finance-voice-to/);
 assert.match(ui,/transferencia interna: no contará como ingreso ni como gasto/i);
 assert.match(ui,/fromAccountId===toAccountId/);
 assert.match(ui,/from\.currency!==draft\.currency\|\|to\.currency!==draft\.currency/);
 assert.match(ui,/form\.requestSubmit\(\)/);
});
