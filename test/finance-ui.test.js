const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const ui=fs.readFileSync('app/src/main/assets/engines/finance-ui.js','utf8');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
test('el controlador financiero de interfaz tiene sintaxis JavaScript válida',()=>{assert.doesNotThrow(()=>new vm.Script(ui));});
test('el resumen ofrece una lectura mensual motivadora basada en cifras reales y separada por moneda',()=>{
 assert.match(ui,/const pulse=currentReport\.income===0&&currentReport\.expense===0/);
 assert.match(ui,/Tu lectura del mes/);
 assert.match(ui,/currentReport\.income===0&&currentReport\.expense===0/);
 assert.match(ui,/Aún no hay movimientos en /);
 assert.match(ui,/Tu categoría con mayor gasto positivo/);
 assert.match(ui,/money\(Math\.abs\(currentReport\.net\),currency\)/);
 assert.match(ui,/currencies\.map\(currency=>/);
 assert.match(ui,/W\.reportByCategory\(localStorage,selectedMonth,currency\)/);
 assert.doesNotMatch(ui,/Tu balance neto está a favor por [0-9]/);
});
test('crear una cuenta desde el resumen abre su panel dentro de Inicio',()=>{
 assert.match(ui,/isAccount\?\{tab:'overview',selector:'form\[data-finance-action="account"\]'/);
 assert.match(ui,/form\.closest\('details\.finance-account-management'\);if\(management\)management\.open=true/);
 assert.match(html,/<details class="finance-account-management">/);
 assert.doesNotMatch(html,/<h2>Cuentas<\/h2>/);
});
test('el nombre de usuario se puede configurar desde Preferencias después de restaurar una copia antigua',()=>{
 assert.match(html,/<form id="finance-user-display-name-settings-form"/);
 assert.match(html,/<input id="finance-user-display-name-settings"[^>]*required/);
 assert.match(ui,/\$\('finance-user-display-name-settings-form'\)\.addEventListener\('submit'/);
 assert.match(ui,/saveReportUserName\(\$\('finance-user-display-name-settings'\)\.value\)/);
 assert.match(ui,/const settingsNameField=\$\('finance-user-display-name-settings'\);if\(settingsNameField\)settingsNameField\.value=reportUserName\(\)/);
 assert.match(ui,/function saveReportUserName\(value\)[\s\S]*?localStorage\.setItem\(PREF_KEY,JSON\.stringify\(p\)\)/);
});
test('el reporte PDF incluye el nombre del usuario, metas, presupuestos, cuentas y movimientos programados',()=>{
 assert.match(html,/id="finance-user-display-name-form"/);
 assert.match(ui,/function saveReportUserName\(value\)/);
 assert.match(ui,/finance-report-owner/);
 assert.match(ui,/Metas de ahorro/);
 assert.match(ui,/Presupuestos del mes/);
 assert.match(ui,/Cuentas y saldos actuales/);
 assert.match(ui,/Movimientos programados/);
 assert.match(ui,/x\.extras=reportExtras\(m,currency\)/);
});
test('la pantalla conserva el modo heredado y carga el espacio financiero después de sus servicios',()=>{
 assert.match(html,/id="finance-activate"/);
 assert.match(html,/data-finance-action="transaction"/);
 assert.match(html,/data-finance-action="transfer"/);
 assert.match(html,/id="finance-audit"/);
 assert.match(html,/id="finance-transactions"/);
 assert.match(html,/data-finance-action="adjust"/);
 assert.match(html,/data-finance-action="reconcile"/);
 assert.match(html,/data-finance-action="exchange"/);
 assert.match(html,/data-finance-action="debt-pay"/);
 assert.match(html,/data-finance-action="goal-add"/);
 assert.match(html,/data-finance-action="recurrence-run"/);
 assert.match(html,/data-finance-action="replace"/);
 assert.match(html,/data-finance-action="rename-account"/);
 assert.match(html,/data-finance-action="debt-update"/);
 assert.match(html,/data-finance-action="goal-update"/);
 assert.match(html,/data-finance-action="budget-remove"/);
 assert.match(html,/data-finance-action="recurrence-remove"/);
 assert.match(html,/data-finance-action="reverse"/);
 assert.ok(html.indexOf('engines/finance-workspace.js')<html.indexOf('engines/finance-ui.js'));
 assert.match(html,/id="guardar"/);
});


test('el CSV neutraliza fórmulas de hojas de cálculo y conserva comillas',()=>{
 const source=ui.split(/\r?\n/).find(line=>line.startsWith('function csvCell'));
 assert.ok(source,'Debe existir un serializador seguro de celdas CSV');
 const csvCell=vm.runInNewContext('('+source+')');
 assert.equal(csvCell('=HYPERLINK("https://evil.example")'), '"\'=HYPERLINK(""https://evil.example"")"');
 assert.equal(csvCell('  +SUM(A1:A2)'), '"\'  +SUM(A1:A2)"');
 assert.equal(csvCell('Cuenta "A"'), '"Cuenta ""A"""');
 assert.equal(csvCell('2026-04-01'), '"2026-04-01"');
});

test('el botón de copiar respaldo solo confirma éxito si el portapapeles lo acepta',()=>{
 assert.match(ui,/const copied=document\.execCommand\('copy'\);if\(copied\)status\('Copia copiada/);
 assert.match(ui,/No se pudo copiar automáticamente\. Selecciona el texto y cópialo manualmente/);
});

test('los selectores de acciones sensibles exigen elegir deuda, meta, movimiento o cuenta bancaria',()=>{
 assert.match(ui,/Selecciona una cuenta bancaria/);
 assert.match(ui,/Selecciona una deuda/);
 assert.match(ui,/Selecciona una meta/);
 assert.match(ui,/Selecciona un movimiento programado/);
 assert.match(ui,/Selecciona un movimiento/);
 assert.match(ui,/No hay movimientos para corregir/);
});

test('la identidad visual usa superficies nocturnas y mantiene adaptación móvil',()=>{
 assert.match(html,/--ps-bg:#071827/);
 assert.match(html,/--ps-surface:#0d2436/);
 assert.ok(html.includes(':root{color-scheme:dark}'));
 assert.ok(html.includes('webkit-calendar-picker-indicator'));
 assert.match(html,/@media\(max-width:620px\)/);
 assert.match(html,/finance-kpi strong\{white-space:normal/);
});

test('el resumen agrupa más de dos cuentas bancarias y mantiene los totales separados por moneda',()=>{
 const start=ui.indexOf('function renderAccountOverview(accounts,balances,statementMonth){');
 const end=ui.indexOf('function populateBudgetRemovalCategories',start);
 assert.ok(start>=0&&end>start,'Debe existir el renderizador de cuentas');
 const source=ui.slice(start,end);
 const context={esc:value=>String(value),money:(value,currency)=>value+' '+currency,moneyBigInt:(value,currency)=>value.toString()+' '+currency,isCashAccount:a=>a.kind==='cash'||(a.kind!=='bank'&&a.kind!=='savings'&&a.kind!=='credit_card'&&/^(efectivo|caja)(?:\s|$)/i.test(String(a.name||'').trim())),isBankBalanceAccount:a=>a.kind==='bank'||a.kind==='savings',localStorage:{},month:()=> '2026-12',W:{creditCardStatus:()=>({owed:5000,available:15000,creditLimit:20000,utilizationBps:2500}),creditCardStatement:()=>({paymentDueDate:'2026-12-30'})}};
 const render=vm.runInNewContext('('+source.replace(/^function renderAccountOverview/,'function')+')',context);
 const html=render([
  {id:'b1',kind:'bank',name:'Banco Uno',currency:'DOP'},
  {id:'b2',kind:'bank',name:'Banco Dos',currency:'DOP'},
  {id:'b3',kind:'bank',name:'Banco Tres',currency:'USD'},
  {id:'sav',kind:'savings',name:'Ahorros',currency:'DOP'},
  {id:'cash',kind:'cash',name:'Efectivo',currency:'DOP'}
 ],{b1:10000,b2:25000,b3:7000,sav:4000,cash:5000});
 assert.match(html,/<details class="finance-bank-group">/);
 assert.match(html,/DOP · 39000 DOP/);
 assert.match(html,/Bancos y ahorros/);
 assert.match(html,/Cuenta de ahorros/);
 assert.match(html,/USD · 7000 USD/);
 assert.match(html,/Ver cuentas/);
 assert.match(html,/Banco Tres/);
 assert.match(html,/Efectivo/);
 assert.doesNotMatch(html,/DOP · 42000/);
});
test('el total Bancos incluye cuentas bancarias y de ahorros, separado por moneda',()=>{
 assert.match(ui,/const isBankBalanceAccount=a=>a\.kind==='bank'\|\|a\.kind==='savings'/);
 assert.match(ui,/s\.accounts\.filter\(a=>isBankBalanceAccount\(a\)&&a\.currency===currency\)/);
});
test('las tarjetas de crédito aparecen dentro del resumen de cuentas con deuda, disponible y vencimiento',()=>{
 const start=ui.indexOf('function renderAccountOverview(accounts,balances,statementMonth){');
 const end=ui.indexOf('function populateBudgetRemovalCategories',start);
 assert.ok(start>=0&&end>start,'Debe existir el renderizador de cuentas');
 const source=ui.slice(start,end);
 const context={esc:value=>String(value),money:(value,currency)=>value+' '+currency,moneyBigInt:(value,currency)=>value.toString()+' '+currency,isBankBalanceAccount:a=>a.kind==='bank'||a.kind==='savings',localStorage:{},month:()=> '2026-12',W:{creditCardStatus:()=>({owed:5000,available:15000,creditLimit:20000,utilizationBps:2500}),creditCardStatement:()=>({paymentDueDate:'2026-12-30'})}};
 const render=vm.runInNewContext('('+source.replace(/^function renderAccountOverview/,'function')+')',context);
 const html=render([{id:'card',kind:'credit_card',name:'Visa principal',currency:'USD'}],{card:-5000},'2026-12');
 assert.match(html,/Visa principal/);
 assert.match(html,/Deuda 5000 USD/);
 assert.match(html,/Disponible 15000 USD/);
 assert.match(html,/Vence 2026-12-30/);
});
test('con una o dos cuentas bancarias se muestran directamente sin desplegable',()=>{
 const start=ui.indexOf('function renderAccountOverview(accounts,balances,statementMonth){');
 const end=ui.indexOf('function populateBudgetRemovalCategories',start);
 const source=ui.slice(start,end);
 const context={esc:value=>String(value),money:(value,currency)=>value+' '+currency,moneyBigInt:(value,currency)=>value.toString()+' '+currency,isCashAccount:a=>a.kind==='cash'||(a.kind!=='bank'&&a.kind!=='savings'&&a.kind!=='credit_card'&&/^(efectivo|caja)(?:\s|$)/i.test(String(a.name||'').trim())),isBankBalanceAccount:a=>a.kind==='bank'||a.kind==='savings',};
 const render=vm.runInNewContext('('+source.replace(/^function renderAccountOverview/,'function')+')',context);
 const html=render([{id:'b1',kind:'bank',name:'Banco Uno',currency:'DOP'}],{b1:12500});
 assert.match(html,/Banco Uno/);
 assert.doesNotMatch(html,/<details/);
});
test('el panel calcula tendencias y categorías con el reporte neto, incluidas reversiones',()=>{
 const start=ui.indexOf('function renderDashboardInsights(state,selectedMonth){');
 const end=ui.indexOf('function populateBudgetRemovalCategories',start);
 assert.ok(start>=0&&end>start,'Debe existir el renderizador del panel');
 const source=ui.slice(start,end);
 const host={innerHTML:''},calls=[];
 const W={reportByCategory:(_storage,period,currency)=>{
  calls.push(period+'|'+currency);
  return {income:period==='2026-06'?-200:0,expense:period==='2026-06'?100:0,
   expenseCategories:[{category:'Comida',amount:100},{category:'Devolución',amount:-50}]};
 }};
 const context={W,localStorage:{},$:()=>host,esc:value=>String(value),money:(value,currency)=>String(value)+' '+currency};
 vm.runInNewContext(source+';renderDashboardInsights({accounts:[{id:"cash",currency:"DOP"}],transactions:[]},"2026-06");',context);
 assert.equal(calls.length,7);
 assert.match(host.innerHTML,/Evolución de ingresos y gastos/);
 assert.match(host.innerHTML,/finance-trend-bar income negative/);
 assert.match(host.innerHTML,/Reversiones netas/);
 assert.match(host.innerHTML,/Devolución/);
 assert.match(host.innerHTML,/-50 DOP/);
});

test('la recuperación de respaldo no confunde metadatos size=0 de Android con un archivo vacío',()=>{
 const start=ui.indexOf("let backupImportMode='restore'");
 const end=ui.indexOf("$('finance-bank-import')",start);
 const handler=ui.slice(start,end);
 assert.match(handler,/let raw=await readSelectedFile\(file\)/);
 assert.match(handler,/typeof raw!=='string'\|\|!raw\.trim\(\)/);
 assert.doesNotMatch(handler,/file\.size===0/);
 assert.match(handler,/if\(file\.size>10\*1024\*1024\)/);
});
test('la importación de respaldo usa una variable reasignable al preparar el modo reemplazo',()=>{
 const handler=ui.slice(ui.indexOf("let backupImportMode='restore'"),ui.indexOf("$('finance-bank-import')"));
 assert.match(handler,/let raw=await readSelectedFile\(file\)/);
 assert.match(handler,/else\{raw=MiSueldoStorageAdapter\.prepareStorageBackup\(raw/);
 assert.doesNotMatch(handler,/const raw=await readSelectedFile\(file\)[\s\S]*?else\{raw=/);
});

test('la restauración inicial no bloquea un respaldo válido por conservar la base heredada',()=>{
 const start=ui.indexOf("$('finance-onboarding-backup-file').addEventListener('change'");
 const end=ui.indexOf("$('finance-activate').addEventListener",start);
 assert.ok(start>=0&&end>start,'Debe existir el flujo de restauración inicial');
 const handler=ui.slice(start,end);
 assert.match(handler,/const raw=await readSelectedFile\(file\)/);
 assert.match(handler,/restoreBackup\(raw\)/);
 assert.doesNotMatch(handler,/localStorage\.getItem\('db'\)/);
 assert.doesNotMatch(handler,/legacy\.movs\.length/);
});


test('la importación bancaria reconoce encabezados y débitos con acentos y espacios',()=>{
 const start=ui.indexOf('function parseCsv(text){');
 const end=ui.indexOf('function csvCell',start);
 assert.ok(start>=0&&end>start,'Deben existir el lector CSV y el analizador bancario');
 const source=ui.slice(start,end);
 let sequence=0;
 const context={
  C:{digits:()=>2},
  accountCurrency:()=> 'DOP',
  cents:(value)=>Math.round(Number(value)*100),
  newId:()=>String(++sequence)
 };
 const parse=vm.runInNewContext(source+';parseBankCsv',context);
 const rows=parse('Fecha;Importe;Tipo de movimiento;Referencia;Descripción;Moneda\n2026-12-25;1.250,50;Débito;REF-1;Compra café;DOP','bank-1');
 assert.equal(rows.length,1);
 assert.equal(rows[0].date,'2026-12-25');
 assert.equal(rows[0].amount,125050);
 assert.equal(rows[0].direction,'debit');
 assert.equal(rows[0].reference,'REF-1');
 assert.equal(rows[0].description,'Compra café');
 assert.equal(rows[0].currency,'DOP');
});

test('las tarjetas se integran en el resumen y no se repiten en otra sección',()=>{
 assert.match(html,/<div id="finance-accounts" class="finance-account-grid"><\/div>/);
 assert.doesNotMatch(html,/id="finance-card-accounts"/);
 assert.doesNotMatch(html,/<h2>Tarjetas de crédito<\/h2>/);
});

test('la configuración inicial solicita el nombre, muestra JIDR-Version y contiene ayuda de formularios',()=>{
 assert.match(html,/id="finance-user-display-name-form"[^>]*welcome-user-name/);
 assert.match(html,/id="finance-user-display-name"[^>]*required/);
 assert.match(html,/JIDR-Version/);
 assert.match(html,/<details class="welcome-help">/);
 for(const label of ['Crear cuenta','Ingresos y gastos','Transferir','Conciliar banco','Deudas','Metas de ahorro','Presupuestos','Movimientos recurrentes','Reporte','Crear respaldo','Restaurar','Registro por voz'])assert.ok(html.includes(label),`Falta ayuda para: ${label}`);
 assert.equal((html.match(/id="finance-user-display-name-form"/g)||[]).length,1);
});
test('el nombre guardado se carga también en la primera pantalla antes de activar la app',()=>{
 const start=ui.indexOf('function refresh(){'),end=ui.indexOf('function ',start+20),source=ui.slice(start,end);
 assert.ok(source.indexOf("nameField.value=reportUserName()")<source.indexOf("if(!enabled)"));
});

test('la voz separa depósitos y transferencias, exige origen efectivo y no acepta una cuenta origen ambigua',()=>{
 assert.match(ui,/draft\.operation==='deposit'\&\&!\(from\.kind==='cash'/);
 assert.match(ui,/draft\.operation==='deposit'\&\&sourcePool\.length===1\&\&\(!sourceHint\|\|genericCashHint\)/);
 assert.match(ui,/transferencia interna entre tus cuentas: no contará como ingreso ni como gasto/i);
});
test('la voz registra retiros desde cualquier cuenta hacia una cuenta de efectivo',()=>{
 assert.match(ui,/draft\.operation==='withdraw'\?accounts\.filter\(isCash\)/);
 assert.match(ui,/draft\.operation==='withdraw'&&destinationPool\.length===1/);
 assert.match(ui,/draft\.operation==='withdraw'&&/);
 assert.match(ui,/Un retiro debe llegar a una cuenta de efectivo o caja/);
 assert.match(ui,/Confirmar y guardar retiro/);
});

test('la voz prepara pagos de tarjeta como transferencia interna y exige origen y tarjeta destino',()=>{
 assert.match(ui,/draft\.operation==='card_payment'\?accounts\.filter\(a=>a\.kind!=='credit_card'\)/);
 assert.match(ui,/draft\.operation==='card_payment'\?accounts\.filter\(a=>a\.kind==='credit_card'\)/);
 assert.match(ui,/to\.kind!=='credit_card'\|\|from\.kind==='credit_card'/);
 assert.match(ui,/Confirmar y registrar pago de tarjeta/);
 assert.match(ui,/No se contará como un gasto adicional/);
 assert.match(ui,/form\.requestSubmit\(\)/);
});
test('el historial identifica el abono a tarjeta y muestra ambas cuentas',()=>{
 assert.match(ui,/t\.type==='transfer'&&to\?\.kind==='credit_card'\?'Pago de tarjeta'/);
 assert.match(ui,/Desde '\+\(from\?\.name\|\|'cuenta'\)\+' → Hacia '\+\(to\?\.name\|\|'cuenta'\)/);
});

test('las cuentas llamadas Efectivo o Caja se reflejan como efectivo aunque tengan tipo heredado distinto',()=>{
 assert.match(ui,/const isCashAccount=a=>a\.kind==='cash'\|\|\(a\.kind!=='bank'&&a\.kind!=='savings'&&a\.kind!=='credit_card'&&\/\^\(efectivo\|caja\)/);
 assert.match(ui,/s\.accounts\.filter\(a=>isCashAccount\(a\)&&a\.currency===currency\)/);
 assert.match(ui,/v\.accounts\.filter\(a=>isCashAccount\(a\)\|\|isBankBalanceAccount\(a\)\)/);
});
test('una cuenta de ahorros llamada Caja no se duplica dentro del efectivo',()=>{
 const helper=ui.match(/const isCashAccount=.*?;\n/);
 assert.ok(helper,'Debe existir el clasificador de efectivo');
 const isCash=vm.runInNewContext(helper[0]+'isCashAccount',{});
 assert.equal(isCash({kind:'savings',name:'Caja de ahorros'}),false);
 assert.equal(isCash({kind:'bank',name:'Efectivo principal'}),false);
 assert.equal(isCash({kind:'cash',name:'Mi efectivo'}),true);
 assert.equal(isCash({kind:'legacy',name:'Caja principal'}),true);
});
test('las tarjetas individuales distinguen correctamente bancos y ahorros',()=>{
 assert.match(ui,/a\.kind==='savings'\?'AHORROS':'CUENTA BANCARIA'/);
 assert.match(ui,/savings:'Cuenta de ahorros'/);
});
test('el resumen principal muestra efectivo y bancos por moneda, no ingresos como saldo disponible',()=>{
 assert.match(ui,/<span>Efectivo<\/span>/);
 assert.match(ui,/<span>Bancos y ahorros<\/span>/);
 assert.match(ui,/finance-liquidity-accounts/);
 assert.match(ui,/moneyBigInt\(cash,currency\)/);
 assert.match(ui,/moneyBigInt\(banks,currency\)/);
 assert.match(ui,/finance-liquidity-amount/);
 assert.doesNotMatch(ui,/finance-dashboard-kpis[^;]*<span>Ingresos<\/span>/);
 assert.match(ui,/dashboard\.hidden=accounts\.length===0/);
});
test('las transferencias muestran confirmación específica de depósito, retiro o transferencia',()=>{
 assert.match(ui,/Depósito realizado correctamente:/);
 assert.match(ui,/Retiro realizado correctamente:/);
 assert.match(ui,/Transferencia realizada correctamente:/);
 assert.match(ui,/message=isCashAccount\(from\)&&!isCashAccount\(to\)/);
 assert.match(ui,/!isCashAccount\(from\)&&isCashAccount\(to\)/);
});

test('Inicio conserva el botón circular original de micrófono, grande y accesible, y contrae los saldos',()=>{
 assert.equal((html.match(/id="finance-voice-start"/g)||[]).length,1);
 assert.match(html,/id="finance-voice-start" class="finance-voice-icon-button"/);
 assert.match(html,/aria-label="Habla para registrar un movimiento"/);
 assert.match(html,/\.finance-voice-icon-button\{display:grid;[^}]*width:76px;[^}]*height:76px;[^}]*border-radius:50%/s);
 assert.doesNotMatch(html,/finance-voice-main-button|finance-voice-floating/);
 assert.doesNotMatch(html,/id="finance-voice-floating"/);
 assert.doesNotMatch(ui,/finance-voice-floating/);
 assert.match(html,/<details class="finance-dashboard-section finance-liquidity-section">/);
 assert.doesNotMatch(html,/<details class="finance-dashboard-section finance-liquidity-section" open/);
 assert.match(html,/Ver saldos/);
 assert.match(html,/Ocultar saldos/);
});

test('el borrador de voz utiliza coincidencia más específica para resolver cuentas por nombre',()=>{
 assert.match(ui,/window\.MiSueldoVoiceCommand\.rankAccountMatches\(sourcePool,sourceHint\)/);
 assert.match(ui,/window\.MiSueldoVoiceCommand\.rankAccountMatches\(destinationPool,destinationHint\)/);
 assert.doesNotMatch(ui,/sourcePool\.filter\(a=>score\(a,sourceHint\)>0\)/);
 assert.doesNotMatch(ui,/destinationPool\.filter\(a=>score\(a,destinationHint\)>0\)/);
});
