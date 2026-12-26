const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const root=path.join(__dirname,'..','app','src','main','assets');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const ui=fs.readFileSync(path.join(root,'engines','finance-ui.js'),'utf8');
const workspace=fs.readFileSync(path.join(root,'engines','finance-workspace.js'),'utf8');
const mainActivity=fs.readFileSync(path.join(__dirname,'..','app','src','main','java','com','isaias','misueldo','MainActivity.kt'),'utf8');

test('budget removal uses a native select and status does not overlay content', () => {
  assert.match(html, /id="finance-budget-remove-category"[^>]*required/);
  assert.doesNotMatch(html, /name="category" list="finance-expense-categories"[^>]*placeholder="Categoría de gasto"/);
  assert.ok(html.includes('#finance-status{position:static;bottom:auto;z-index:auto;'));
  assert.ok(ui.includes('function populateBudgetRemovalCategories(state)'));
  assert.ok(ui.includes('populateBudgetRemovalCategories(s)'));
});

test('la pantalla inicial permite restaurar un respaldo sin activar ni crear datos primero',()=>{
 assert.match(html,/id="finance-onboarding-restore"/);
 assert.match(html,/id="finance-onboarding-backup-file" type="file"/);
 assert.match(ui,/finance-onboarding-backup-file.*?\.click\(\)/s);
 assert.match(ui,/const input=e\.currentTarget,file=input\.files\?\.\[0\]/);
 assert.match(ui,/if\(restoreBackup\(raw\)\)\{refresh\(\)/);
 const start=ui.indexOf("$('finance-onboarding-backup-file').addEventListener('change'");
 const end=ui.indexOf("$('finance-activate').addEventListener",start);
 assert.ok(start>=0&&end>start);
 const handler=ui.slice(start,end);
 assert.match(handler,/const raw=await readSelectedFile\(file\)/);
 assert.match(handler,/typeof raw!=='string'\|\|!raw\.trim\(\)/);
 assert.doesNotMatch(handler,/file\.size===0/,'Android SAF puede reportar size=0 aunque el archivo tenga contenido');
 assert.match(handler,/restoreBackup\(raw\)/);
 assert.doesNotMatch(handler,/localStorage\.getItem\('db'\)/);
 assert.doesNotMatch(handler,/removeItem\('db'\)/);
 assert.match(ui,/finally\{input\.value='';\}/);
 assert.match(ui,/function restoreBackup\(raw\)/);
});
const actions=[...new Set([...html.matchAll(/data-finance-action="([^"]+)"/g)].map(m=>m[1]))];
const cases=[...ui.matchAll(/case '([^']+)':/g)].map(m=>m[1]);
const apiMatch=workspace.match(/const api=\{([^}]+)\}/);
const api=apiMatch?apiMatch[1].split(',').map(x=>x.trim()):[];
const calls=[...new Set([...ui.matchAll(/W\.([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]))];
test('cada formulario financiero tiene manejador y cada llamada existe en el workspace',()=>{
 assert.ok(apiMatch,'El workspace debe exponer su API');
 assert.deepEqual(actions.filter(action=>!cases.includes(action)),[]);
 assert.deepEqual(calls.filter(method=>!api.includes(method)),[]);
});
test('restaurar una copia detecta datos existentes y solicita reemplazo explícito y seguro',()=>{
 assert.match(ui,/function restoreBackup\(raw\)/);
 assert.match(ui,/const current=localStorage\.getItem\(KEY\)/);
 assert.match(ui,/W\.replaceBackup\(localStorage,raw,current\)/);
 assert.match(ui,/W\.restore\(localStorage,raw\)/);
 assert.match(ui,/Restauración cancelada\. Tus datos actuales siguen intactos/);
 assert.match(ui,/restoreBackup\(raw\)/);
 assert.doesNotMatch(ui,/W\.restore\(localStorage,raw\);status\('Copia restaurada/);
});

test('la interfaz permite cero intereses y conciliación o ajuste con saldo cero',()=>{
 assert.match(ui,/const cents=\(v,currency,allowZero=false\)/);assert.match(ui,/C\.toMinorUnits\(v,code\)/);
 assert.match(ui,/cents\(f\('interestAmount'\)\|\|'0',currency,true\)/);
 assert.match(ui,/cents\(f\('target'\),accountCurrency\(accountId\),true\)/);
 assert.match(ui,/cents\(f\('reported'\),currency,true\)/);
});
test('la interfaz conserva los flujos de respaldo, recuperación y conciliación histórica',()=>{
 for(const action of ['reconcile','backup','restore','replace','exchange','reverse'])assert.ok(actions.includes(action),action);
 assert.match(ui,/W\.recordReconciliation\(/);
 assert.match(ui,/W\.replaceBackup\(/);
 assert.ok(api.includes('reportByCategory'),'El workspace debe exponer el desglose del reporte');
 assert.match(ui,/W\.reportByCategory\(/);
});

test('los ingresos y gastos ofrecen catálogos separados y admiten categorías personalizadas',()=>{
 const expense=html.match(/<datalist id="finance-expense-categories">([\s\S]*?)<\/datalist>/);
 const income=html.match(/<datalist id="finance-income-categories">([\s\S]*?)<\/datalist>/);
 assert.ok(expense,'Debe existir el catálogo de gastos');
 assert.ok(income,'Debe existir el catálogo de ingresos');
 for(const group of ['Alimentación','Vivienda','Educación','Salud','Personal','Familia','Vehículo','Finanzas','Impuestos y trámites','Trabajo','Extraordinarios'])assert.ok(expense[1].includes(group),'Falta grupo '+group);
 for(const group of ['Sueldo','Bonificaciones','Comisiones','Trabajo independiente','Ventas','Alquileres cobrados','Intereses ganados','Dividendos','Pensión','Reembolsos recibidos'])assert.ok(income[1].includes(group),'Falta ingreso '+group);
 const categoryFields=[...html.matchAll(/<(?:input|select) name="category"([^>]*)>/g)].map(m=>m[1]);
 assert.ok(categoryFields.length>=4,'Los movimientos, presupuestos, recurrencias y eliminación deben tener categoría');
 assert.ok(categoryFields.every(attrs=>attrs.includes('id="finance-budget-remove-category"')||attrs.includes('list="finance-expense-categories"')||attrs.includes('list="finance-income-categories"')||attrs.includes('data-category-field')),'Los campos deben ofrecer sugerencias o ser el selector nativo de eliminación de presupuesto');
 assert.match(ui,/function setupCategorySuggestions/);
 assert.match(ui,/type\.value==='income'\?'finance-income-categories':'finance-expense-categories'/);
 assert.match(html,/categoría personalizada/i);
});

test('el resumen visible usa indicadores calculados desde el libro financiero y mantiene monedas separadas',()=>{
 for(const id of ['finance-dashboard-month','finance-dashboard-kpis','finance-totals','finance-accounts'])assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/Resumen financiero/);
 assert.match(html,/Saldo neto de cuentas por moneda/);
 assert.match(ui,/W\.reportByCategory\(localStorage,dashboardMonth,currency\)/);
 assert.match(ui,/Object\.entries\(v\.totals\)/);
 assert.match(ui,/finance-dashboard-month'\)\.addEventListener\('change',refresh\)/);
 assert.match(ui,/finance-account-card/);
 assert.match(ui,/const status=W\.creditCardStatus\(localStorage,a\.id\)/,'El resumen obtiene deuda y disponible desde el estado calculado de la tarjeta');
 assert.match(ui,/Deuda '\+money\(status\.owed,a\.currency\)/,'Las tarjetas deben mostrar la deuda como importe adeudado positivo');
 assert.match(html,/Ingresos del periodo|finance-dashboard-kpis/);
});

test('la entrada de migración se oculta cuando el espacio financiero ya está activado',()=>{
 assert.match(html,/id="finance-onboarding"/);
 assert.match(html,/Comenzar con PrimordiasFinanc/);
 assert.match(ui,/finance-onboarding'\)\.hidden=false/);
 assert.match(ui,/finance-onboarding'\)\.hidden=true/);
});

test('la configuración inicial ofrece monedas ISO y precisión según unidades menores',()=>{
 assert.match(html,/finance-onboarding-currency/);
 assert.match(html,/finance-onboarding-currency-search/);
 assert.match(html,/finance-primary-currency-form/);
 assert.match(html,/engines\/currency-catalog\.js/);
 assert.match(ui,/C\.toMinorUnits\(v,code\)/);
 assert.match(ui,/C\.format\(n,currency\|\|primaryCurrency\(\)\)/);
 assert.match(ui,/MiSueldoStorageAdapter\.previewLegacyMigration\(legacy,\{currency:selectedCurrency/);
 assert.match(ui,/savePrimaryCurrency\(selectedCurrency\)/);assert.ok(api.includes('setPrimaryCurrency'),'La preferencia monetaria debe persistirse en el workspace');
});

test('los motores y la interfaz cargan con sintaxis JavaScript válida',()=>{
 assert.doesNotThrow(()=>new vm.Script(ui,{filename:'finance-ui.js'}));
 assert.doesNotThrow(()=>new vm.Script(fs.readFileSync(path.join(root,'engines','currency-catalog.js'),'utf8'),{filename:'currency-catalog.js'}));
});
test('la conversión usa una tasa humana entre unidades principales y escala decimales ISO',()=>{
 assert.match(ui,/const exchangeRateRatio=\(value,fromCurrency,toCurrency\)=>/);
 assert.match(ui,/C\.digits\(toCurrency\)/);
 assert.match(ui,/C\.digits\(fromCurrency\)/);
 assert.match(ui,/rateNumerator:rate\.rateNumerator,rateDenominator:rate\.rateDenominator/);
 assert.match(html,/name="rate"[^>]*placeholder="Ej\. 0\.92"/);
 assert.match(html,/Escribe la tasa que te ofrece tu banco o casa de cambio/);
 assert.doesNotMatch(html,/name="numerator"|name="denominator"/);
 const start=ui.indexOf('const exchangeRateRatio='),end=ui.indexOf(';\nconst percentBps',start)+1;
 assert.ok(start>=0&&end>start,'Debe existir el conversor de tasa');
 const helper=ui.slice(start,end),context={C:{valid:code=>['JPY','USD'].includes(code),digits:code=>code==='JPY'?0:2}};
 vm.runInNewContext(helper+';globalThis.result=exchangeRateRatio("0.0067","JPY","USD")',context);
 assert.deepEqual(JSON.parse(JSON.stringify(context.result)),{rateNumerator:'67',rateDenominator:'100'});
 const context2={C:{valid:code=>['JPY','USD'].includes(code),digits:code=>code==='JPY'?0:2}};
 vm.runInNewContext(helper+';globalThis.result=exchangeRateRatio("150","USD","JPY")',context2);
 assert.deepEqual(JSON.parse(JSON.stringify(context2.result)),{rateNumerator:'3',rateDenominator:'2'});
});

test('la interfaz registra deuda inicial de tarjetas y presenta su estado de cuenta',()=>{
 assert.match(ui,/openingDebt=opening/);
 assert.match(html,/deuda inicial de tarjeta/i);
 assert.match(html,/name="creditLimit"/);
 assert.match(html,/name="statementClosingDay"/);
 assert.match(html,/name="paymentDueDay"/);
 assert.match(ui,/W\.creditCardStatement\(localStorage,a\.id,statementMonth\|\|month\(\)\)/);
});
test('la interfaz audita cambios de presupuesto y permite consultar meses anteriores',()=>{
 assert.match(html,/id="finance-budget-month"/);
 assert.match(ui,/finance-budget-month'\)\.addEventListener\('change',refresh\)/);
 assert.match(ui,/W\.setBudget\(localStorage,[\s\S]*?'audit-'\+id,date\(form\)\)/);
 assert.match(workspace,/function setBudget\(storage,budget,auditId,date\)/);
 assert.doesNotMatch(html,/Fecha del cambio de presupuesto/);
 assert.match(ui,/date\(form\)\);break;\}\s*case 'recurrence'/);
 assert.match(ui,/Cuentas: '\+\(snap\.accounts\|\|\[\]\)\.length/);
});


test('la interfaz explica privacidad local, reconocimiento de voz, respaldos y eliminación de datos',()=>{
 assert.match(html,/Privacidad y protección de tus datos/);
 assert.match(html,/no ofrece sincronización automática en la nube/);
 assert.match(html,/servicio de reconocimiento de voz disponible en tu dispositivo/);
 assert.match(html,/debes revisarlo y confirmarlo antes de guardarlo/);
 assert.match(html,/Borrar datos/);
 assert.match(html,/no elimina archivos de respaldo/);
});
test('Android impide capturas y vistas previas de pantallas financieras',()=>{
 assert.match(mainActivity,/WindowManager\.LayoutParams\.FLAG_SECURE/);
 assert.match(mainActivity,/setFlags\(WindowManager\.LayoutParams\.FLAG_SECURE, WindowManager\.LayoutParams\.FLAG_SECURE\)/);
 assert.match(fs.readFileSync(path.join(__dirname,'..','app','src','main','AndroidManifest.xml'),'utf8'),/android:allowBackup="false"/);
});
test('los valores dinámicos insertados en HTML se escapan antes de renderizarse',()=>{
 assert.match(ui,/esc\(a\.currency\)/);
 assert.match(ui,/esc\(r\.type\)/);
 assert.match(ui,/esc\(recurrenceLabel\(r\)\)/);
 assert.match(ui,/esc\(d\.installments\)/);
 assert.match(ui,/esc\(b\.currency\|\|primaryCurrency\(\)\)/);
 assert.match(ui,/esc\(a\.name\)/);
 assert.match(ui,/esc\(d\.name\)/);
 assert.match(ui,/esc\(g\.name\)/);
 assert.match(ui,/const esc=s=>String\(s\?\?''\)\.replace/);
});


test('la interfaz heredada escapa IDs de movimientos y fijos en atributos HTML',()=>{
 const legacy=fs.readFileSync(path.join(root,'app.js'),'utf8');
 assert.match(legacy,/data-qf=\"'\+esc\(f\.id\)\+'/);
 assert.match(legacy,/data-ed=\"'\+esc\(m\.id\)\+'/);
 assert.match(legacy,/data-bo=\"'\+esc\(m\.id\)\+'/);
});


test('la interfaz heredada escapa categorías, fechas y días antes de insertarlos en HTML',()=>{
 const legacy=fs.readFileSync(path.join(root,'app.js'),'utf8');
 assert.match(legacy,/fila\(esc\(f\.cat\)\+' \(día '\+esc\(f\.dia\)/);
 assert.match(legacy,/fila\(esc\(m\.fecha\.slice\(8\)\)\+' · '\+esc\(m\.cat\)/);
});


test('las pestañas vinculan paneles accesibles y mantienen navegación móvil',()=>{
 assert.match(ui,/pane\.setAttribute\('aria-labelledby','finance-tab-'\+g\.id\)/);
 assert.match(ui,/pane\.setAttribute\('role','tabpanel'\)/);
 assert.match(ui,/selectedTab\.scrollIntoView/);
 assert.match(ui,/prefers-reduced-motion: reduce/);
 assert.match(ui,/\['ArrowLeft','ArrowRight','Home','End'\]/);
});
test('los formularios de cada módulo se adaptan a una o dos columnas',()=>{
 assert.match(html,/\.finance-pane form\[data-finance-action\]\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
 assert.match(html,/@media\(min-width:760px\)\{\.finance-pane form\[data-finance-action\]\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(html,/\.finance-pane\{padding:clamp\(12px,2vw,22px\);border:1px solid/);
});

test('resumen financiero usa etiquetas compactas y tarjetas adaptadas a móvil',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app/src/main/assets/index.html'),'utf8');
 const ui=require('node:fs').readFileSync(require('node:path').join(__dirname,'../app/src/main/assets/engines/finance-ui.js'),'utf8');
 assert.match(html,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(html,/\.finance-kpi:last-child\{grid-column:1\/-1\}/);
 assert.match(ui,/Balance neto/);
 assert.match(ui,/<span>Efectivo<\/span>/);
 assert.match(ui,/<span>Bancos y ahorros<\/span>/);
 assert.match(ui,/<span>Gastos del mes<\/span>/);
});

test('después de comenzar, la pantalla guía al usuario a crear una cuenta y luego su primer movimiento',()=>{
 assert.match(html,/id="finance-getting-started"/);
 assert.match(html,/Crear mi primera cuenta/);
 assert.match(ui,/function renderGettingStarted\(state\)/);
 assert.match(ui,/¡Vamos paso a paso!/);
 assert.match(ui,/¡Perfecto! Ya tienes tu cuenta\./);
 assert.match(ui,/Registrar mi primer movimiento/);
 assert.match(ui,/function openFirstStep\(target\)/);
 assert.match(ui,/form\[data-finance-action="account"\]/);
 assert.match(ui,/form\[data-finance-action="transaction"\]/);
 assert.match(ui,/renderGettingStarted\(s\)/);
 assert.match(ui,/finance-getting-started'\)\.addEventListener\('click'/);
});

test('el primer uso muestra solo la siguiente acción y oculta la navegación hasta registrar un movimiento',()=>{
 assert.match(ui,/if\(nav\)nav\.hidden=accounts\.length===0/);
 assert.match(ui,/const nav=\$\('finance-nav'\);if\(nav\)nav\.hidden=false/);
 assert.match(ui,/dashboard\.hidden=accounts\.length===0/);
 assert.match(ui,/if\(firstRunBefore&&action==='account'\)openFirstStep\('transaction'\)/);
 assert.match(ui,/firstRunBefore&&action==='transaction'/);
 assert.match(ui,/pane\.id='finance-pane-'\+g\.id/);
 assert.match(ui,/el===summary\|\|el===guide/);
 assert.match(ui,/panel\.insertBefore\(nav,guide\.nextSibling\)/);
 assert.match(ui,/data-start-target/);
 assert.match(html,/#finance-nav\[hidden\],\.finance-dashboard\[hidden\]\{display:none!important\}/);
});
test('el formulario inicial de cuenta muestra solo los datos necesarios y reserva los campos de tarjeta',()=>{
 assert.match(html,/class="finance-simple-form"/);
 assert.match(html,/data-credit-card-fields hidden/);
 assert.match(html,/¿Dónde está tu dinero\?/);
 assert.match(html,/name="kind" required><option value="" selected disabled>Selecciona el tipo de cuenta/);
 assert.match(html,/Si pagas tus gastos por transferencia, selecciona Cuenta bancaria/);
 assert.match(ui,/Selecciona dónde guardas tu dinero/);
 assert.match(ui,/function syncAccountKind\(\)/);
 assert.match(ui,/field\.required=card/);
 assert.match(ui,/fields\.hidden=!card/);
 assert.match(html,/Guardar mi cuenta/);
});
test('el formulario de ingreso y gasto utiliza instrucciones claras y campos etiquetados',()=>{
 assert.match(html,/¿Qué quieres registrar\?/);
 assert.match(html,/Recibí dinero/);
 assert.match(html,/Gasté dinero/);
 assert.match(html,/data-transaction-account-label>¿De qué cuenta salió el dinero\?/);
 assert.match(ui,/type\.value==='expense'\?'¿De qué cuenta salió el dinero\?'\:'¿A qué cuenta llegó el dinero\?'/);
 assert.match(ui,/Selecciona una cuenta/);
 assert.match(html,/¿Cuánto dinero\?/);
 assert.match(html,/Guardar movimiento/);
});
test('la activación evita una confirmación extra cuando no existen datos anteriores',()=>{
 assert.match(ui,/hasLegacyData=Number\(summary\.transactions\|\|0\)\+Number\(summary\.recurrences\|\|0\)\+Number\(summary\.preservedBudgets\|\|0\)>0/);
 assert.match(ui,/if\(hasLegacyData&&!confirm/);
});

test('la pantalla de inicio ofrece accesos directos a las tareas cotidianas',()=>{
 assert.match(html,/data-quick-action="income"/);
 assert.match(html,/data-quick-action="expense"/);
 assert.match(html,/data-quick-action="account"/);
 assert.match(ui,/function openQuickAction\(target\)/);
 assert.match(ui,/type\.value=target/);
 assert.match(ui,/finance-quick-actions'\)\.addEventListener\('click'/);
});

test('el dashboard incluye evolución mensual y distribución de gastos por moneda',()=>{
 assert.match(html,/id="finance-dashboard-insights"/);
 assert.ok(ui.includes('function renderDashboardInsights(state,selectedMonth)'));
 assert.match(ui,/Evolución de ingresos y gastos/);
 assert.match(ui,/Gastos por categoría/);
 assert.ok(ui.includes('W.reportByCategory(localStorage,key,currency)'));
 assert.match(ui,/expenseCategories/);
});

test('la navegación separa movimientos de solo lectura, registro manual y reportes',()=>{
 const groups=[...ui.matchAll(/\{id:'([^']+)',label:'([^']+)'\}/g)].map(m=>m[2]);
 assert.deepEqual(groups,['Inicio','Movimientos','Registrar','Organizar','Reportes']);
 assert.match(ui,/h.startsWith\('historial de movimientos'\)\)return 'movements'/);
 assert.match(ui,/return 'manual'/);
 assert.match(ui,/\['backup','restore','replace'\]/);
 assert.match(ui,/panes\.management\.appendChild\(el\)/);
 assert.match(ui,/\['report','month-close','month-reopen','csv'\]/);
 assert.match(ui,/el\.id==='finance-voice-card'\)\{panes\.overview\.appendChild\(el\);return;\}/);
 assert.match(ui,/dataset\.openHomeVoice='true'/);
 assert.match(ui,/Abrir registro por voz en Inicio/);
 assert.match(ui,/panes\.reports\.appendChild\(el\)/);
});
test('los accesos de ingreso y gasto abren el módulo Registro manual',()=>{
 assert.match(ui,/\{tab:'manual',selector:'form\[data-finance-action="transaction"\]'/);
 assert.match(ui,/data-finance-tab="manual"/);
 assert.match(ui,/finance-transactions/);
});

test('el registro por voz está disponible directamente en Inicio y desde Registro manual',()=>{
 assert.match(ui,/if\(el\.id==='finance-voice-card'\)\{panes\.overview\.appendChild\(el\);return;\}/);
 assert.match(html,/id="finance-voice-card"/);
 assert.match(html,/id="finance-voice-start"/);
 assert.match(ui,/dataset\.openHomeVoice='true'/);
 assert.match(ui,/activate\('overview'\)/);
 assert.match(ui,/voice\.scrollIntoView/);
});

test('los avisos de éxito desaparecen solos y los errores o revisiones permanecen',()=>{
 assert.match(ui,/let statusTimer=null/);
 assert.match(ui,/setTimeout\(\(\)=>\{/);
 assert.match(ui,/statusTimer=setTimeout[\s\S]*?5000/);
 assert.match(ui,/if\(!bad&&!warning\)/);
 assert.match(ui,/el\.dataset\.statusKind==='success'/);
 assert.match(ui,/el\.setAttribute\('aria-live',bad\?'assertive':'polite'\)/);
 assert.match(ui,/status\([^;]*false,!x\.result\.matches\)/);
 assert.match(ui,/status\(result\.requiresReview\?[\s\S]*?false,result\.requiresReview\)/);
});
test('la barra de estado usa estilos distintos para éxito, error y advertencia',()=>{
 assert.match(html,/#finance-status\.ok\{/);
 assert.match(html,/#finance-status\.mal\{/);
 assert.match(html,/#finance-status\.warn\{/);
 assert.match(html,/#finance-status:empty\{display:none\}/);
});

test('el reporte mensual es legible, adaptable y explica sus límites con transparencia',()=>{
 assert.match(ui,/function renderMonthlyReport\(x\)/);
 assert.match(ui,/Ingresos registrados/);
 assert.match(ui,/Gastos registrados/);
 assert.match(ui,/Superávit del periodo/);
 assert.match(ui,/Déficit del periodo/);
 assert.match(ui,/Las transferencias entre tus propias cuentas no se consideran ingresos ni gastos/);
 assert.match(ui,/Los ajustes de saldo no se presentan como ingresos o gastos/);
 assert.match(ui,/no una recomendación financiera/);
 assert.match(ui,/aria-label="Resumen del periodo"/);
 assert.match(html,/\.finance-report-summary\{display:grid/);
 assert.match(html,/\.finance-report-breakdown\{display:grid/);
 assert.match(html,/overflow-wrap:anywhere/);
 assert.match(html,/@media\(max-width:360px\)/);
});


test('el reporte mensual usa el saldo real devuelto por W.balances para cada cuenta',()=>{
 const start=ui.indexOf('function reportExtras(monthKey,currency){');
 const end=ui.indexOf('\n}',start);
 assert.ok(start>=0&&end>start,'reportExtras debe estar definido');
 const block=ui.slice(start,end);
 assert.ok(block.includes('const state=W.getState(localStorage),balances=W.balances(localStorage)'));
 assert.ok(block.includes('balance:balances.balances[a.id]??0'));
 assert.ok(!block.includes('balance:balances[a.id]??0'));
});

test('el reporte mensual ofrece exportación real a PDF mediante el puente Android',()=>{
 assert.match(ui,/data-export-finance-pdf/);
 assert.match(ui,/function exportMonthlyReportPdf\(\)/);
 assert.match(ui,/Android\.exportarPdf\(html,title\)/);
 assert.match(ui,/Guardar como PDF/);
 assert.match(ui,/finance-report-actions/);
 assert.match(mainActivity,/fun exportarPdf\(html: String, nombre: String\)/);
 assert.match(mainActivity,/PrintManager/);
 assert.match(mainActivity,/PrintAttributes\.MediaSize\.ISO_A4/);
});

test('la navegación separa Gestión y el centro de reportes muestra instrucciones y PDF',()=>{
 assert.match(ui,/id:'management',label:'Organizar'/);
 assert.match(ui,/return 'management'/);
 assert.match(html,/Centro de reportes/);
 assert.match(html,/Aún no has generado un reporte/);
 assert.match(html,/guardarlo como PDF/);
 assert.match(html,/finance-report-controls/);
 assert.match(html,/finance-report-guide/);
});

test('el mes actual se propone automáticamente al abrir el centro de reportes',()=>{
 assert.match(ui,/reportMonth\.value=month\(\)/);
});

test('la restauración lee archivos con FileReader compatible con WebView y reporta cancelaciones',()=>{
 assert.match(ui,/function readSelectedFile\(file\)/);
 assert.match(ui,/new FileReader\(\)/);
 assert.match(ui,/reader\.readAsText\(file,'UTF-8'\)/);
 assert.match(ui,/if\(typeof file\.text==='function'\)/);
 assert.match(ui,/await readSelectedFile\(file\)/);
 assert.match(ui,/No se seleccionó ningún respaldo/);
});

test('el respaldo conserva las colecciones financieras y monedas en una ida y vuelta completa',()=>{
 const sandbox={console};vm.createContext(sandbox);
 for(const file of ['engines/currency-catalog.js','engines/finance-engine.js','engines/storage-adapter.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),sandbox,{filename:file});
 const E=sandbox.MiSueldoFinance,A=sandbox.MiSueldoStorageAdapter,state=E.createState();
 state.settings.primaryCurrency='DOP';
 state.accounts=[{id:'cash-dop',name:'Efectivo',currency:'DOP',openingBalance:10000,createdAt:'2026-01-01',kind:'cash'},{id:'bank-usd',name:'Banco USD',currency:'USD',openingBalance:5000,createdAt:'2026-01-01',kind:'bank'}];
 state.transactions=[{id:'income-1',type:'income',date:'2026-01-02',accountId:'cash-dop',amount:2500,category:'Ventas'}];
 state.debts=[{id:'debt-1',name:'Préstamo',createdAt:'2026-01-01',currency:'DOP',principal:8000,paid:0}];
 state.goals=[{id:'goal-1',name:'Reserva',createdAt:'2026-01-01',currency:'USD',target:10000,saved:2000}];
 state.budgets=[{id:'budget-1',category:'Alimentos',month:'2026-01',currency:'DOP',limit:3000}];
 state.recurrences=[{id:'recurrence-1',type:'expense',startDate:'2026-01-03',day:3,accountId:'cash-dop',category:'Transporte',amount:500}];
 E.validateState(state);E.accountBalances(state);
 const raw=A.exportStorageBackup({app:'MiSueldo',storageSchema:1,data:state,legacyPreserved:{pres:{}}});
 const restored=A.importStorageBackup(raw);
 assert.equal(JSON.stringify(restored.data),JSON.stringify(state));
 assert.deepEqual(Array.from(restored.data.accounts,x=>x.currency),['DOP','USD']);
 assert.equal(restored.data.transactions[0].amount,2500);
 assert.equal(restored.data.debts[0].principal,8000);
 assert.equal(restored.data.goals[0].saved,2000);
 assert.equal(restored.data.budgets[0].limit,3000);
 assert.equal(restored.data.recurrences[0].amount,500);
});

test('la restauración y el reemplazo escriben el respaldo validado en el almacenamiento real',()=>{
 const sandbox={console};
 vm.createContext(sandbox);
 for(const file of ['engines/currency-catalog.js','engines/finance-engine.js','engines/storage-adapter.js']){
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),sandbox,{filename:file});
 }
 const adapter=sandbox.MiSueldoStorageAdapter,engine=sandbox.MiSueldoFinance;
 const makeBackup=currency=>{const state=engine.createState();state.settings.primaryCurrency=currency;return adapter.exportStorageBackup({app:'MiSueldo',storageSchema:1,data:state,legacyPreserved:{pres:{}}});};
 const store=()=>{const values=new Map();return {getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};};
 const storage=store(),usd=makeBackup('USD'),eur=makeBackup('EUR');
 const restored=adapter.restoreStorageBackup(storage,usd);
 assert.equal(restored.restored,true);
 assert.equal(adapter.importStorageBackup(storage.getItem(adapter.STORAGE_KEY)).data.settings.primaryCurrency,'USD');
 const replaced=adapter.replaceStorageBackup(storage,eur,storage.getItem(adapter.STORAGE_KEY));
 assert.equal(replaced.replaced,true);
 assert.equal(adapter.importStorageBackup(storage.getItem(adapter.STORAGE_KEY)).data.settings.primaryCurrency,'EUR');
 assert.throws(()=>adapter.restoreStorageBackup(storage,usd),/Ya existen datos financieros/);
});

test('las copias de seguridad se explican con tres acciones claras y conservan recuperación avanzada',()=>{
 assert.match(html,/Copias de seguridad/);
 assert.match(html,/Guardar copia de seguridad/);
 assert.match(html,/Elegir copia para recuperar/);
 assert.match(html,/Reemplazar con una copia/);
 assert.match(html,/finance-backup-file/);
 assert.match(html,/Opciones avanzadas/);
 assert.match(ui,/W\.exportBackup\(localStorage\)/);
 assert.match(ui,/W\.restore\(localStorage,raw\)/);
 assert.match(ui,/W\.replaceBackup\(localStorage,raw,localStorage\.getItem\(KEY\)\)/);
 assert.match(ui,/backupFile\.addEventListener\('change'/);
 assert.match(mainActivity,/fun guardarRespaldo\(contenido: String, nombre: String\)/);
 assert.match(mainActivity,/Intent\.ACTION_CREATE_DOCUMENT/);
 assert.match(mainActivity,/contentResolver\.openOutputStream\(uri, "w"\)/);
});

test('las copias de seguridad se encuentran en Gestión y no se mezclan con los informes',()=>{assert.match(ui,/h\.includes\('copias de seguridad'\)\)return 'management'/);assert.match(ui,/if\(\['backup','restore','replace'\]\.includes\(action\)\)\{\s*panes\.management\.appendChild\(el\)/);});

test('reapertura mensual permite elegir un cierre por periodo y moneda sin introducir identificadores',()=>{assert.match(html,/<select name="closeId" required><option value="">Selecciona un cierre mensual<\/option><\/select>/);assert.match(ui,/monthlyCloseHistory\(localStorage\).*?reopenSelect/);assert.match(ui,/closeRows\.filter\(c=>c\.status==='closed'\)/);assert.match(ui,/reopenSelect\.disabled=eligible\.length===0/);});

test('la conciliación bancaria guía al usuario y traduce los resultados a lenguaje sencillo',()=>{
 assert.match(html,/Revisar movimientos del banco/);
 assert.match(html,/¿Qué cuenta quieres revisar\?/);
 assert.match(html,/Fecha final del extracto/);
 assert.match(html,/Archivo del banco \(CSV\)/);
 assert.match(html,/no cambiaremos tu saldo ni agregaremos movimientos por nuestra cuenta/);
 assert.match(html,/Revisar extracto/);
 assert.match(ui,/function bankStatusLabel\(value\)/);
 assert.match(ui,/Coincidencia exacta/);
 assert.match(ui,/Coincidencia posible · revisar/);
 assert.match(ui,/Sin movimiento registrado/);
 assert.match(ui,/statementDate\.value=today\(\)/);
 assert.match(ui,/No se modificaron movimientos ni saldos/);
});

test('los subtotales del reporte conservan precisión BigInt sin convertir sumas a Number',()=>{
 assert.match(ui,/const moneyBigInt=\(minor,currency\)=>/);
 assert.match(ui,/formatter\.formatToParts\(value<0n\?-whole:whole\)/);
 assert.match(ui,/moneyBigInt\(total,x\.currency\)/);
 assert.doesNotMatch(ui,/money\(Number\(total\),x\.currency\)/);
});

test('el registro de deudas separa los datos necesarios del calendario opcional',()=>{
 assert.match(html,/¿A quién o qué debes\?/);
 assert.match(html,/¿Cuánto debes actualmente\?/);
 assert.match(html,/<summary>Agregar calendario de pagos \(opcional\)<\/summary>/);
 assert.match(html,/puedes dejar esta parte sin completar/);
 assert.match(html,/Guardar deuda/);
 assert.match(ui,/if\(rate\|\|count\|\|first\)/);
 assert.match(ui,/Completa interés anual, número de cuotas y primer vencimiento, o deja los tres vacíos/);
});


test('la conciliación acepta encabezados CSV habituales en español sin adivinar importes ni monedas',()=>{
 assert.match(ui,/date:\['date','fecha','fechamovimiento','fechavalor'\]/);
 assert.match(ui,/amount:\['amount','importe','monto','valor'\]/);
 assert.match(ui,/direction:\['direction','direccion','tipo','movimiento','tipodemovimiento','tipodetransaccion'\]/);
 assert.match(ui,/debito:'debit',cargo:'debit',retiro:'debit',egreso:'debit'/);
 assert.match(ui,/credito:'credit',abono:'credit',deposito:'credit',ingreso:'credit'/);
 assert.match(ui,/El archivo debe incluir Fecha, Importe y Tipo de movimiento/);
 assert.match(ui,/La moneda del archivo no coincide con la cuenta bancaria seleccionada/);
 assert.match(ui,/matches.length>1/);
});


test('el importador bancario normaliza decimales internacionales y rechaza separadores ambiguos',()=>{
 assert.match(ui,/normalizeBankAmount\(get\('amount'\),currency\)/);
 const start=ui.indexOf('function normalizeBankAmount('),end=ui.indexOf('function parseBankCsv',start),sandbox={C:{digits:code=>code==='KWD'?3:2}};
 vm.runInNewContext(ui.slice(start,end)+'globalThis.normalizeBankAmount=normalizeBankAmount;',sandbox);
 assert.equal(sandbox.normalizeBankAmount('1.234,56','DOP'),'1234.56');
 assert.equal(sandbox.normalizeBankAmount('1,234.56','USD'),'1234.56');
 assert.equal(sandbox.normalizeBankAmount('1234,56','DOP'),'1234.56');
 assert.throws(()=>sandbox.normalizeBankAmount('1,234','USD'),/ambiguo/);
 assert.equal(sandbox.normalizeBankAmount('1,234','KWD'),'1.234');
});
test('el importador bancario reconoce BOM y delimitadores CSV internacionales',()=>{
 assert.match(ui,/replace\(\/\^\\uFEFF\//);
 assert.match(ui,/counts=\{',':0,';':0,'\\t':0\}/);
 assert.match(ui,/ch===delimiter/);
 assert.match(ui,/ch==='\\n'/);
 assert.match(ui,/cell\.replace\(\/\\r\$\//);
 const start=ui.indexOf('function parseCsv('),end=ui.indexOf('\nfunction parseBankCsv',start),sandbox={};
 vm.runInNewContext(ui.slice(start,end)+'\nglobalThis.parseCsv=parseCsv;',sandbox);
 assert.deepEqual(JSON.parse(JSON.stringify(sandbox.parseCsv('\uFEFFFecha;Importe;Tipo;Descripción\r\n2026-01-01;"1.234,56";débito;"Pago; internet"'))),[['Fecha','Importe','Tipo','Descripción'],['2026-01-01','1.234,56','débito','Pago; internet']]);
 assert.deepEqual(JSON.parse(JSON.stringify(sandbox.parseCsv('Fecha\tImporte\tTipo\n2026-01-01\t100.00\tcredit'))),[['Fecha','Importe','Tipo'],['2026-01-01','100.00','credit']]);
});
test('los presupuestos explican su propósito y mantienen la eliminación como acción avanzada',()=>{
 assert.match(html,/Define cuánto quieres gastar al mes en cada categoría/);
 assert.match(html,/¿En qué quieres controlar tus gastos\?/);
 assert.match(html,/¿Cuánto quieres gastar como máximo\?/);
 assert.match(html,/Si no eliges un mes, se utilizará el mes actual/);
 assert.match(html,/<details><summary>Quitar un presupuesto<\/summary>/);
 assert.match(html,/no borra tus movimientos ni gastos anteriores/);
 assert.match(ui,/W\.setBudget\(localStorage/);
 assert.match(ui,/W\.removeBudget\(localStorage/);
});


test('los movimientos recurrentes explican su programación y protegen el historial al quitarlos',()=>{
 assert.match(html,/Programa ingresos o gastos que se repiten/);
 assert.match(html,/¿Qué movimiento se repite\?/);
 assert.match(html,/¿Es un ingreso o un gasto\?/);
 assert.match(html,/¿En qué cuenta se registra\?/);
 assert.match(html,/Día del mes \(solo para frecuencia mensual\)/);
 assert.match(html,/value="monthly"[\s\S]*?value="daily"[\s\S]*?value="weekly"[\s\S]*?value="biweekly"[\s\S]*?value="custom"/);
 assert.match(html,/<summary>Administrar movimientos programados<\/summary>/);
 assert.match(html,/Los movimientos ya generados no se duplican/);
 assert.match(html,/no elimina los movimientos que ya se registraron/);
 assert.match(ui,/W\.addRecurrence\(localStorage/);
 assert.match(ui,/W\.generateRecurring\(localStorage/);
 assert.match(ui,/W\.removeRecurrence\(localStorage/);
});


test('el cambio de moneda explica cuentas, importes y tasa sin inventar conversiones',()=>{
 assert.match(html,/<h2>Cambiar dinero entre monedas<\/h2>/);
 assert.match(html,/¿De qué cuenta sale el dinero\?/);
 assert.match(html,/¿A qué cuenta llegará\?/);
 assert.match(html,/¿Cuánto dinero vas a cambiar\?/);
 assert.match(html,/¿Cuánto recibirás\?/);
 assert.match(html,/Tasa de cambio \(cuánto recibes por cada 1 unidad\)/);
 assert.match(html,/No se calcula ni se inventa una tasa automáticamente/);
 assert.match(ui,/exchangeRateRatio\(f\('rate'\),fromCurrency,toCurrency\)/);
});

test('las metas de ahorro presentan la creación como objetivo y mantienen aportes y retiros avanzados',()=>{
 assert.match(html,/¿Para qué quieres ahorrar\?/);
 assert.match(html,/¿Cuánto quieres reunir\?/);
 assert.match(html,/<summary>Administrar metas y registrar aportes o retiros<\/summary>/);
 assert.match(html,/¿De qué cuenta saldrá el dinero\?/);
 assert.match(html,/¿A qué cuenta irá el dinero\?/);
 assert.match(ui,/W\.createGoal\(localStorage/);
 assert.match(ui,/W\.contribute\(localStorage/);
 assert.match(ui,/W\.withdrawGoal\(localStorage/);
});

test('el cierre mensual explica el bloqueo y mantiene la reapertura auditada como acción avanzada',()=>{
 assert.match(html,/Al cerrar un mes, sus movimientos quedan protegidos/);
 assert.match(html,/¿Qué mes deseas cerrar\?/);
 assert.match(html,/<summary>Reabrir un mes cerrado<\/summary>/);
 assert.match(html,/¿Por qué necesitas reabrirlo\?/);
 assert.match(ui,/W\.prepareMonthlyClose\(localStorage/);
 assert.match(ui,/W\.closeMonth\(localStorage/);
 assert.match(ui,/W\.reopenMonth\(localStorage/);
});


test('las transferencias y comparaciones de saldo explican su efecto sin convertirlas en ingresos o gastos',()=>{
 assert.match(html,/<h2>Mover dinero entre tus cuentas<\/h2>/);
 assert.match(html,/¿De qué cuenta sale\?/);
 assert.match(html,/¿A qué cuenta llega\?/);
 assert.match(html,/No se registra como ingreso ni como gasto/);
 assert.match(html,/<summary>Corregir un saldo contado o verificado<\/summary>/);
 assert.match(html,/<summary>Comparar con el saldo del banco<\/summary>/);
 assert.match(html,/no agrega ni elimina movimientos/);
 assert.match(ui,/W\.postTransaction\(localStorage,\{id,type:'transfer'/);
 assert.match(ui,/W\.adjustBalance\(localStorage/);
 assert.match(ui,/W\.recordReconciliation\(localStorage/);
});

test('el pago de deuda distingue el capital de los intereses y conserva el registro como opción avanzada',()=>{
 assert.match(html,/<summary>Registrar un pago de deuda<\/summary>/);
 assert.match(html,/¿Cuánto pagaste al capital\?/);
 assert.match(html,/¿Cuánto pagaste de intereses\?/);
 assert.match(html,/solo los intereses se registran como gasto/);
 assert.match(ui,/W\.payDebt\(localStorage/);
});


test('las acciones de mantenimiento y exportación quedan agrupadas sin perder funciones',()=>{
 assert.match(html,/<summary>Cambiar el nombre de una cuenta<\/summary>/);
 assert.match(html,/No modifica su saldo ni los movimientos anteriores/);
 assert.match(html,/<summary>Exportar movimientos a una hoja de cálculo \(CSV\)<\/summary>/);
 assert.match(html,/Exportar archivo CSV/);
 assert.match(html,/<summary>Corregir un movimiento registrado por error<\/summary>/);
 assert.match(html,/movimiento compensatorio/);
 assert.match(html,/<summary>Corregir el importe pendiente de una deuda<\/summary>/);
 assert.match(ui,/W\.renameAccount\(localStorage/);
 assert.match(ui,/W\.reverse\(localStorage/);
 assert.match(ui,/W\.updateDebt\(localStorage/);
});

 
test('Android guarda la exportación CSV como archivo y no como texto compartido',()=>{
 assert.match(ui,/Android\.guardarCsv\(csv,'PrimordiasFinanc-movimientos-/);
 assert.match(ui,/type:'text\/csv;charset=utf-8'/);
 assert.match(mainActivity,/@Volatile private var pendingCsvFile: File\? = null/);
 assert.match(mainActivity,/STATE_PENDING_CSV_FILE/);
 assert.match(mainActivity,/File\.createTempFile\("primordiasfinanc-csv-/);
 assert.match(mainActivity,/writeAndVerifyDocument\(uri, csvBytes\)/);
 assert.match(mainActivity,/private const val CSV_CREATE_REQUEST_CODE = 4106/);
 assert.match(mainActivity,/fun guardarCsv\(contenido: String, nombre: String\)/);
 assert.match(mainActivity,/Intent\.ACTION_CREATE_DOCUMENT/);
 assert.match(mainActivity,/type = "text\/csv"/);
 assert.match(mainActivity,/requestCode == CSV_CREATE_REQUEST_CODE/);
 assert.match(mainActivity,/PrimordiasFinancCSV/);
});

test('Android abre directamente el reconocimiento de voz sin mostrar un aviso intermedio propio',()=>{
 assert.doesNotMatch(mainActivity,/Antes de usar el registro por voz/);
 assert.match(mainActivity,/fun reconocerVoz\(\)\s*\{[\s\S]*?runOnUiThread\s*\{\s*startVoiceRecognition\(\)\s*\}/);
});

test('la sección de presupuestos se organiza en Organizar aunque el título use singular',()=>{
 assert.match(ui,/h\.includes\('presupuesto'\)\|\|/);
 assert.match(ui,/\(panes\[current\|\|'manual'\]\)\.appendChild\(el\)/);
});


test('la corrección de saldos, conciliación bancaria y cambio de moneda se agrupan en Organizar',()=>{
 assert.match(ui,/h\.includes\('saldo de una cuenta'\)/);
 assert.match(ui,/h\.includes\('movimientos del banco'\)/);
 assert.match(ui,/h\.includes\('cambiar dinero entre monedas'\)/);
 assert.match(ui,/h\.includes\('saldo de una cuenta'\)\|\|h\.includes\('movimientos del banco'\)\|\|/);
});


test('las cifras largas del resumen no se recortan ni se sustituyen por puntos suspensivos',()=>{
 assert.match(html,/\.finance-kpi strong\{white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere/);
 assert.match(html,/\.finance-kpi strong\{[^}]*line-height:1\.3/);
});


test('el borrador de voz conserva contraste legible y superficies azul noche sin tarjetas blancas',()=>{
 assert.match(html,/\.finance-voice-card #finance-voice-preview \.voice-draft-transcript\{\s*background:#102b40!important;color:#d6e7ef!important/);
 assert.match(html,/\.finance-voice-card #finance-voice-preview \.voice-draft-transcript b\{color:#f0ca7b!important\}/);
 assert.match(html,/\.finance-voice-card #finance-voice-preview \.voice-draft-fields input,[\s\S]*?background:#0b2031!important;color:#edf7fb!important/);
 assert.match(html,/\.finance-voice-card #finance-voice-preview \.voice-draft-fields input\[readonly\][\s\S]*?background:#17384d!important/);
});


test('los estilos de la interfaz permanecen dentro de style y no se imprimen después del HTML',()=>{
 const styleClose=html.lastIndexOf('</style>');
 const htmlClose=html.lastIndexOf('</html>');
 assert.ok(styleClose>=0&&htmlClose>styleClose,'El documento debe cerrar la hoja de estilos antes de cerrar html');
 assert.ok(html.indexOf('Registro por voz: mantener el borrador legible')<styleClose,'Los ajustes visuales deben estar dentro de style');
 assert.doesNotMatch(html.slice(htmlClose+7),/\.finance-voice-card|background:#0b2031/);
});


test('la navegación del espacio financiero conserva el tema final tras la cascada y el foco accesible',()=>{
 assert.ok(html.lastIndexOf('#finance-nav{background:#0b2031')>html.lastIndexOf('#finance-nav{background:#eef4f9'),'El tema azul noche debe prevalecer sobre la regla anterior');
 assert.ok(html.lastIndexOf('#finance-nav button[aria-selected="true"]{background:linear-gradient(120deg,#087f91')>html.lastIndexOf('#finance-nav button[aria-selected="true"]{background:linear-gradient(135deg,#087f9b'),'La pestaña activa debe conservar el gradiente cian final');
 assert.match(html,/#finance-nav button:focus-visible\{[^}]*outline:3px solid #e0b45e/);
});

test('el rediseño unifica la pantalla inicial y el espacio financiero con superficies azul noche, cian y dorado',()=>{
 assert.match(html,/#finance-onboarding\{[\s\S]*?background:linear-gradient\(155deg,#0c2235,#0a1c2c 72%\)/);
 assert.match(html,/\.finance-dashboard\{[\s\S]*?background:linear-gradient\(155deg,#102b40,#0b2031\)!important/);
 assert.match(html,/\.finance-pane\{[\s\S]*?background:linear-gradient\(155deg,#0d2436f5,#0a1d2df5\)!important/);
 assert.match(html,/--ps-cyan:#27c4d0/);
 assert.match(html,/--ps-gold:#e5b85e/);
});


test('el reporte mensual muestra pagos y saldos de deudas, y CSV conserva el desglose financiero',()=>{
 assert.match(ui,/Pagos de deudas/);
 assert.match(ui,/payment\.principalAmount/);
 assert.match(ui,/payment\.interestAmount/);
 assert.match(ui,/Deudas pendientes al cierre del mes/);
 assert.match(ui,/debt\.remaining/);
 assert.match(ui,/Cuenta_origen/);
 assert.match(ui,/Capital_unidades_menores/);
 assert.match(ui,/Importe_destino_unidades_menores/);
 assert.match(ui,/debt_created/);
 assert.match(ui,/debt_balance/);
 assert.match(ui,/Saldo pendiente al cierre/);
});
test('el reporte mensual muestra los pagos de tarjetas por separado y también en el PDF',()=>{
 assert.match(ui,/Pagos de tarjetas de crédito/);
 assert.match(ui,/x\.cardPayments\|\|\[\]/);
 assert.match(ui,/payment\.cardName/);
 assert.match(ui,/payment\.sourceName/);
 assert.match(ui,/finance-monthly-report/);
});

test('el formulario conecta frecuencias recurrentes con el motor y conserva reglas mensuales heredadas',()=>{
 assert.match(html,/name="frequency"[\s\S]*?value="monthly"[\s\S]*?value="daily"[\s\S]*?value="weekly"[\s\S]*?value="biweekly"[\s\S]*?value="custom"/);
 assert.match(html,/name="interval"/);
 assert.match(html,/name="unit"/);
 assert.match(ui,/frequency=f\('frequency'\)\|\|'monthly'/);
 assert.match(ui,/rule\.unit=f\('unit'\)\|\|'day'/);
 assert.match(ui,/rule\.interval=interval\?Number\(interval\):1/);
 assert.match(ui,/W\.addRecurrence\(localStorage,rule,'audit-'\+id,date\(form\)\)/);
 assert.match(ui,/const recurrenceLabel=r=>/);
 assert.match(ui,/Cada 14 días/);
 assert.match(ui,/desde '\+esc\(r\.startDate\)/);
});
test('el importador CSV limita tamaño y filas antes de analizar extractos grandes',()=>{
 assert.match(ui,/file\.size>10\*1024\*1024/);
 assert.match(ui,/rows\.length>5001/);
});


test('el respaldo conserva auditoría, cierres mensuales y presupuestos heredados sin alterar sus datos',()=>{
 const sandbox={console};vm.createContext(sandbox);
 for(const file of ['engines/currency-catalog.js','engines/finance-engine.js','engines/storage-adapter.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),sandbox,{filename:file});
 const E=sandbox.MiSueldoFinance,A=sandbox.MiSueldoStorageAdapter,state=E.createState();
 state.settings.primaryCurrency='DOP';
 state.accounts=[{id:'cash',name:'Efectivo',currency:'DOP',openingBalance:125000,createdAt:'2026-01-01',kind:'cash'}];
 state.budgets=[{id:'budget-food',category:'Alimentación',month:'2026-11',currency:'DOP',limit:25000}];
 state.audit=[{id:'audit-budget-existing',action:'budget.updated',entityId:'budget:budget-food',budgetCategory:'Alimentación',budgetMonth:'2026-11',budgetCurrency:'DOP',amount:25000,previousLimit:20000,date:'2026-10-15'}];
 const closed=E.closeMonth(state,'2026-11','DOP','close-nov-2026','2026-12-01');
 const reopened=E.reopenMonth(closed,'close-nov-2026','Corrección documentada','audit-reopen-nov','2026-12-02');
 const legacyPreserved={pres:{Alimentación:18000,Transporte:7000}};
 const raw=A.exportStorageBackup({app:'MiSueldo',storageSchema:1,migratedFrom:'legacy-db-v1',data:reopened,legacyPreserved});
 const restored=A.importStorageBackup(raw);
 assert.deepEqual(JSON.parse(JSON.stringify(restored.data)),JSON.parse(JSON.stringify(reopened)));
 assert.deepEqual(JSON.parse(JSON.stringify(restored.legacyPreserved)),legacyPreserved);
 assert.equal(restored.data.monthlyClosures[0].snapshot.month,'2026-11');
 assert.equal(restored.data.monthlyClosures[0].snapshot.currency,'DOP');
 assert.equal(restored.data.monthlyClosures[0].status,'reopened');
 assert.equal(restored.data.monthlyClosures[0].reopenReason,'Corrección documentada');
 assert.ok(restored.data.audit.some(x=>x.id==='audit-budget-existing'));
 assert.ok(restored.data.audit.some(x=>x.id==='audit-reopen-nov'));
});

test('un respaldo corrupto se rechaza sin modificar los datos actuales',()=>{
 const sandbox={console};vm.createContext(sandbox);
 for(const file of ['engines/currency-catalog.js','engines/finance-engine.js','engines/storage-adapter.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),sandbox,{filename:file});
 const A=sandbox.MiSueldoStorageAdapter,E=sandbox.MiSueldoFinance,values=new Map();
 const storage={getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
 const state=E.createState();state.settings.primaryCurrency='USD';
 const original=A.exportStorageBackup({app:'MiSueldo',storageSchema:1,data:state,legacyPreserved:{pres:{}}});
 storage.setItem(A.STORAGE_KEY,original);
 const before=storage.getItem(A.STORAGE_KEY);
 assert.throws(()=>A.replaceStorageBackup(storage,'{"app":"MiSueldo","storageSchema":1,"data":{} }',before),/Versión de datos no compatible/);
 assert.equal(storage.getItem(A.STORAGE_KEY),before);
 assert.throws(()=>A.importStorageBackup('{respaldo roto'),/Respaldo ilegible/);
 assert.equal(storage.getItem(A.STORAGE_KEY),before);
});

test('disponible y total de gastos permanecen visibles al cambiar de sección',()=>{
 assert.match(ui,/persistent\.id='finance-persistent-summary'/);
 assert.match(ui,/finance-persistent-values/);
 assert.match(ui,/Disponible/);
 assert.match(ui,/Total de gastos/);
 assert.match(ui,/kind!=='credit_card'/);
 assert.match(html,/\.finance-persistent-summary\{position:sticky/);
});

test('efectivo bancos y gastos del mes mantienen etiquetas y cifras en una línea',()=>{
 assert.match(ui,/const fitDashboardKpis=\(\)=>document\.querySelectorAll\('\.finance-dashboard \.finance-kpi'\)/);
 assert.match(ui,/label\.style\.whiteSpace='nowrap'/);
 assert.match(ui,/while\(value\.scrollWidth>value\.clientWidth&&size>9\)/);
 assert.match(html,/finance-dashboard \.finance-kpis/);
 assert.match(html,/finance-dashboard \.finance-kpi>span\{[^}]*white-space:nowrap!important/s);
 assert.match(html,/finance-dashboard \.finance-kpi>strong\{[^}]*white-space:nowrap!important/s);
});
test('cuentas llamadas Efectivo o Caja con sufijo se clasifican como efectivo y el retiro se confirma',()=>{
 assert.match(ui,/const isCashAccount=a=>a\.kind==='cash'\|\|\(a\.kind!=='bank'&&a\.kind!=='savings'&&a\.kind!=='credit_card'&&\/\^\(efectivo\|caja\)\(\?:\\s\|\$\)\/i\.test/);
 assert.match(ui,/message=isCashAccount\(from\)&&!isCashAccount\(to\)/);
 assert.match(ui,/!isCashAccount\(from\)&&isCashAccount\(to\)/);
});
test('los saldos largos reducen su tamaño para permanecer completos en una sola línea',()=>{
 assert.match(ui,/const fitLiquidityAmounts=\(\)=>liquidityHost\.querySelectorAll\('\.finance-liquidity-amount'\)/);
 assert.match(ui,/while\(el\.scrollWidth>el\.clientWidth&&size>9\)/);
 assert.match(ui,/window\.addEventListener\('resize',fitLiquidityAmounts\)/);
 assert.match(html,/#finance-liquidity-accounts>\.finance-account-card \.finance-liquidity-amount\{[^}]*white-space:nowrap!important/s);
 assert.match(html,/#finance-liquidity-accounts>\.finance-account-card \.finance-liquidity-amount\{[^}]*overflow:visible!important/s);
});

