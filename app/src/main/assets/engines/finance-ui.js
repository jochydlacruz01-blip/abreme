/* UI del espacio financiero. El modo heredado permanece intacto hasta activación explícita. */
(function(){
'use strict';
const $=id=>document.getElementById(id),W=window.MiSueldoFinanceWorkspace,C=window.MiSueldoCurrencyCatalog,KEY='misueldo.finance.v1',PREF_KEY='misueldo.preferences.v1';
if(!W||!C)throw new Error('No se pudo cargar el catálogo monetario internacional.');
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');},month=()=>today().slice(0,7),newId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
const isCashAccount=a=>a.kind==='cash'||(a.kind!=='bank'&&a.kind!=='savings'&&a.kind!=='credit_card'&&/^(efectivo|caja)(?:\s|$)/i.test(String(a.name||'').trim()));
const isBankBalanceAccount=a=>a.kind==='bank'||a.kind==='savings';
const cents=(v,currency,allowZero=false)=>{const code=currency||primaryCurrency();if(!C.valid(code))throw Error('Selecciona una moneda válida antes de introducir importes.');const x=C.toMinorUnits(v,code);if(!allowZero&&x===0)throw Error('El importe debe ser mayor que cero.');return x;};
const exchangeRateRatio=(value,fromCurrency,toCurrency)=>{const raw=String(value).trim(),match=raw.match(/^(\d+)(?:\.(\d{1,8}))?$/);if(!match||!C.valid(fromCurrency)||!C.valid(toCurrency)||fromCurrency===toCurrency)throw Error('Introduce una tasa positiva entre monedas distintas, con hasta 8 decimales.');const fraction=match[2]||'',den=10n**BigInt(fraction.length),whole=BigInt(match[1]+fraction),factor=10n**BigInt(C.digits(toCurrency)),sourceFactor=10n**BigInt(C.digits(fromCurrency));let numerator=whole*factor,denominator=den*sourceFactor;if(numerator<=0n)throw Error('La tasa debe ser mayor que cero.');const gcd=(a,b)=>b===0n?a:gcd(b,a%b),divisor=gcd(numerator,denominator);numerator/=divisor;denominator/=divisor;if(numerator>BigInt(Number.MAX_SAFE_INTEGER)||denominator>BigInt(Number.MAX_SAFE_INTEGER))throw Error('La tasa excede la precisión admitida.');return {rateNumerator:numerator.toString(),rateDenominator:denominator.toString()};};
const percentBps=v=>{if(!/^(?:\d+)(?:\.\d{1,2})?$/.test(String(v).trim()))throw Error('Interés anual inválido.');const n=Number(v);if(!Number.isFinite(n)||n<0||n>1000)throw Error('El interés anual debe estar entre 0% y 1000%.');return Math.round(n*100);};
const money=(n,currency)=>C.format(n,currency||primaryCurrency());
const moneyBigInt=(minor,currency)=>{
 const code=currency||primaryCurrency();if(!C.valid(code))throw Error('Moneda inválida para el reporte.');
 const value=typeof minor==='bigint'?minor:BigInt(minor),scale=C.digits(code),factor=10n**BigInt(scale),absolute=value<0n?-value:value,whole=absolute/factor,fraction=absolute%factor;
 const locale=code==='DOP'?'es-DO':'es',formatter=new Intl.NumberFormat(locale,{style:'currency',currency:code,minimumFractionDigits:0,maximumFractionDigits:0});
 const parts=formatter.formatToParts(value<0n?-whole:whole);
 if(scale){let last=-1;for(let i=0;i<parts.length;i++)if(parts[i].type==='integer')last=i;const decimal=new Intl.NumberFormat(locale,{minimumFractionDigits:1,maximumFractionDigits:1}).formatToParts(1.1).find(x=>x.type==='decimal')?.value||'.';parts.splice(last+1,0,{type:'decimal',value:decimal},{type:'fraction',value:String(fraction).padStart(scale,'0')});}
 return parts.map(x=>x.value).join('');
};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let statusTimer=null;
const status=(msg,bad=false,warning=false)=>{
 const el=$('finance-status');if(statusTimer!==null)clearTimeout(statusTimer);
 el.textContent=msg;el.className=bad?'mal':warning?'warn':'ok';
 el.dataset.statusKind=bad?'error':warning?'warning':'success';
 el.setAttribute('aria-live',bad?'assertive':'polite');
 if(!bad&&!warning)statusTimer=setTimeout(()=>{if(el.dataset.statusKind==='success'){el.textContent='';el.className='';delete el.dataset.statusKind;}statusTimer=null;},5000);
};
const active=()=>localStorage.getItem(KEY)!==null;
const accountCurrency=accountId=>{const row=W.getState(localStorage).accounts.find(a=>a.id===accountId);if(!row)throw Error('Cuenta inexistente.');return row.currency;};
const debtCurrency=debtId=>{const row=W.getState(localStorage).debts.find(d=>d.id===debtId);if(!row)throw Error('Deuda inexistente.');return row.currency||primaryCurrency();};
const goalCurrency=goalId=>{const row=W.getState(localStorage).goals.find(g=>g.id===goalId);if(!row)throw Error('Meta inexistente.');return row.currency||primaryCurrency();};
const auditCurrency=(event,state)=>{const account=state.accounts.find(a=>a.id===event.entityId);if(account)return account.currency;const debt=state.debts.find(d=>d.id===event.entityId);if(debt)return debt.currency||primaryCurrency();const goal=state.goals.find(g=>g.id===event.entityId);if(goal)return goal.currency||primaryCurrency();const tx=state.transactions.find(t=>t.id===event.entityId);if(tx){const source=state.accounts.find(a=>a.id===tx.accountId);if(source)return source.currency;}return primaryCurrency();};
const preferences=()=>{try{return JSON.parse(localStorage.getItem(PREF_KEY)||'{}');}catch(_){return {};}};
const primaryCurrency=()=>{try{const s=W.getState(localStorage);if(C.valid(s.settings?.primaryCurrency))return s.settings.primaryCurrency;if(s.accounts[0]?.currency)return s.accounts[0].currency;}catch(_){}const p=preferences();return C.valid(p.primaryCurrency)?p.primaryCurrency:'';};
function populateCurrencySelects(){
 const rows=C.list('es');
 const onboarding=$('finance-onboarding-currency');
 if(onboarding){const selected=primaryCurrency();onboarding.innerHTML='<option value="">Selecciona tu moneda principal</option>'+rows.map(x=>'<option value="'+x.code+'">'+esc(x.name)+' ('+esc(C.symbol(x.code))+' · '+x.code+')</option>').join('');if(selected)onboarding.value=selected;}
 document.querySelectorAll('[data-currency-options]').forEach(el=>{const selected=el.value||primaryCurrency();el.innerHTML=rows.map(x=>'<option value="'+x.code+'">'+esc(x.name)+' ('+esc(C.symbol(x.code))+' · '+x.code+')</option>').join('');if(selected&&C.valid(selected))el.value=selected;});
 const pref=$('finance-primary-currency');if(pref&&primaryCurrency())pref.value=primaryCurrency();
}
function savePrimaryCurrency(code){if(!C.valid(code))throw Error('Selecciona una moneda ISO 4217 válida.');if(active())W.setPrimaryCurrency(localStorage,code);const p=preferences();p.primaryCurrency=code;localStorage.setItem(PREF_KEY,JSON.stringify(p));document.querySelectorAll('[data-currency-options]').forEach(el=>el.value=code);const onboarding=$('finance-onboarding-currency');if(onboarding)onboarding.value=code;}
function readSelectedFile(file){
 // En Android, leer directamente el Uri SAF evita depender del File proxy de WebView,
 // que en algunos proveedores puede entregar un FileReader vacío aunque el documento tenga datos.
 if(window.Android&&typeof window.Android.leerArchivoSeleccionado==='function'){
  try{
   const result=window.Android.leerArchivoSeleccionado();
   if(typeof result==='string'&&result.startsWith('OK:')){
    const binary=atob(result.slice(3)),bytes=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    return Promise.resolve(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   }
   if(typeof result==='string'&&result.startsWith('ERROR:'))return Promise.reject(new Error(result.slice(6)||'No se pudo leer el documento seleccionado.'));
  }catch(error){return Promise.reject(error);}
 }
 return new Promise((resolve,reject)=>{
  if(typeof FileReader==='function'){
   const reader=new FileReader();
   reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('No se pudo leer el contenido del archivo.'));
   reader.onerror=()=>reject(reader.error||new Error('No se pudo leer el archivo seleccionado.'));
   reader.onabort=()=>reject(new Error('La lectura del archivo fue cancelada.'));
   reader.readAsText(file,'UTF-8');
   return;
  }
  if(typeof file.text==='function'){file.text().then(resolve,reject);return;}
  reject(new Error('Este dispositivo no permite leer el archivo seleccionado.'));
 });
}
let pendingBankStatement=null;


function setupCategorySuggestions(){
 const income=new Set(['income']),expense=new Set(['expense']);
 document.querySelectorAll('form[data-finance-action="transaction"],form[data-finance-action="recurrence"]').forEach(form=>{
  const type=form.elements.namedItem('type'),category=form.elements.namedItem('category');
  if(!type||!category)return;
  const sync=()=>{category.setAttribute('list',type.value==='income'?'finance-income-categories':'finance-expense-categories');category.placeholder=type.value==='income'?'Categoría de ingreso':'Categoría de gasto';};
  type.addEventListener('change',sync);sync();
 });
}
function syncAccountKind(){
 const form=document.querySelector('form[data-finance-action="account"]');if(!form)return;
 const kind=form.elements.namedItem('kind')?.value||'cash',card=kind==='credit_card',fields=form.querySelector('[data-credit-card-fields]'),opening=form.querySelector('[data-opening-label]');
 if(fields)fields.hidden=!card;
 for(const name of ['creditLimit','statementClosingDay','paymentDueDay']){const field=form.elements.namedItem(name);if(field)field.required=card;}
 const label=opening?.firstChild;if(label&&label.nodeType===Node.TEXT_NODE)label.textContent=card?'Deuda actual (opcional)':'¿Cuánto dinero tienes ahora? (opcional)';
}
function syncTransactionAccountLabel(){
 const form=document.querySelector('form[data-finance-action="transaction"]');
 const type=form?.elements.namedItem('type'),label=form?.querySelector('[data-transaction-account-label]');
 if(!type||!label)return;
 label.textContent=type.value==='expense'?'¿De qué cuenta salió el dinero?':'¿A qué cuenta llegó el dinero?';
}
function setupAccountForm(){
 const kind=document.querySelector('form[data-finance-action="account"] select[name="kind"]');if(kind)kind.addEventListener('change',syncAccountKind);
 const type=document.querySelector('form[data-finance-action="transaction"] select[name="type"]');if(type)type.addEventListener('change',syncTransactionAccountLabel);
 syncAccountKind();syncTransactionAccountLabel();
}
function setupFinanceNavigation(){
 const panel=$('finance-panel');
 if(panel.querySelector('#finance-nav'))return;
 const groups=[
  {id:'overview',label:'Inicio'},
  {id:'movements',label:'Movimientos'},
  {id:'manual',label:'Registrar'},
  {id:'management',label:'Organizar'},
  {id:'reports',label:'Reportes'}
 ];
 const nav=document.createElement('nav');nav.id='finance-nav';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Secciones financieras');
 const panes={};
 groups.forEach((g,i)=>{const pane=document.createElement('section');pane.className='finance-pane';pane.dataset.financePane=g.id;pane.hidden=i!==0;pane.setAttribute('role','tabpanel');pane.id='finance-pane-'+g.id;pane.setAttribute('aria-labelledby','finance-tab-'+g.id);panes[g.id]=pane;const btn=document.createElement('button');btn.type='button';btn.textContent=g.label;btn.dataset.financeTab=g.id;btn.id='finance-tab-'+g.id;btn.setAttribute('role','tab');btn.setAttribute('aria-controls',pane.id);btn.setAttribute('aria-selected',i===0?'true':'false');btn.tabIndex=i===0?0:-1;nav.appendChild(btn);});
 const children=Array.from(panel.children);
 const guide=children.find(el=>el.id==='finance-getting-started');
 const summary=children.find(el=>el.classList&&el.classList.contains('i'));
 if(summary)panes.overview.appendChild(summary);
 let current=null;
 const category=heading=>{
  const h=heading.trim().toLowerCase();
  if(h.includes('reporte')||h.includes('auditoría')||h.includes('cierre mensual')||
     h.includes('respaldo y recuperación'))return 'reports';
   if(h.includes('copias de seguridad'))return 'management';
  if(h.startsWith('historial de movimientos'))return 'movements';
  if(h.includes('cuentas')||h.includes('tarjetas')||h.includes('conciliación')||
     h.includes('deudas')||h.includes('metas de ahorro')||h.includes('presupuesto')||
     h.includes('recurrentes')||h.includes('preferencias')||h.includes('fijos mensuales')||
     h.includes('saldo de una cuenta')||h.includes('movimientos del banco')||
     h.includes('cambiar dinero entre monedas'))return 'management';
  return 'manual';
 };
 children.forEach(el=>{
  if(el===summary||el===guide)return;
  if(el.id==='finance-voice-card'){panes.overview.appendChild(el);return;}
  if(el.tagName==='H2')current=category(el.textContent||'');
  const action=el.matches?.('form[data-finance-action]')?el.dataset.financeAction:'';
  if(['backup','restore','replace'].includes(action)){panes.management.appendChild(el);return;}
  if(['report','month-close','month-reopen','csv'].includes(action)){
   panes.reports.appendChild(el);return;
  }
  (panes[current||'manual']).appendChild(el);
 });
 if(guide)panel.insertBefore(nav,guide.nextSibling);else panel.insertBefore(nav,panel.firstChild);
 const persistent=document.createElement('section');persistent.id='finance-persistent-summary';persistent.className='finance-persistent-summary';persistent.setAttribute('aria-label','Disponible y total de gastos');persistent.innerHTML='<div class="finance-persistent-title">Resumen siempre visible</div><div id="finance-persistent-values" class="finance-persistent-values" aria-live="polite"></div>';panel.insertBefore(persistent,nav);
 groups.forEach(g=>panel.appendChild(panes[g.id]));
 const originalVoiceButton=$('finance-voice-start');
 if(originalVoiceButton&&!$('finance-voice-floating')){
  const floatingVoice=originalVoiceButton.cloneNode(true);
  floatingVoice.id='finance-voice-floating';
  floatingVoice.classList.add('finance-voice-floating');
  floatingVoice.setAttribute('aria-label','Abrir registro por voz');
  floatingVoice.title='Registrar movimiento por voz';
  panel.appendChild(floatingVoice);
  floatingVoice.addEventListener('click',()=>originalVoiceButton.click());
 }
 const manualVoiceShortcut=document.createElement('button');
 manualVoiceShortcut.type='button';
 manualVoiceShortcut.dataset.openHomeVoice='true';
 manualVoiceShortcut.textContent='Abrir registro por voz en Inicio';
 manualVoiceShortcut.setAttribute('aria-label','Ir al registro por voz de la pantalla principal');
 panes.manual.insertBefore(manualVoiceShortcut,panes.manual.firstChild);
 manualVoiceShortcut.addEventListener('click',()=>{
  activate('overview');
  const voice=$('finance-voice-card');
  if(voice)voice.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
  const start=$('finance-voice-start');if(start)start.focus({preventScroll:true});
 });
 function activate(id){
  groups.forEach(g=>{const selected=g.id===id;panes[g.id].hidden=!selected;const b=nav.querySelector('[data-finance-tab="'+g.id+'"]');b.setAttribute('aria-selected',selected?'true':'false');b.tabIndex=selected?0:-1;});
  const selectedTab=nav.querySelector('[data-finance-tab="'+id+'"]');
  if(selectedTab&&window.matchMedia('(max-width: 899px)').matches)selectedTab.scrollIntoView({block:'nearest',inline:'nearest',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 }
 nav.addEventListener('click',e=>{const b=e.target.closest('[data-finance-tab]');if(b)activate(b.dataset.financeTab);});
 nav.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();const buttons=Array.from(nav.querySelectorAll('[data-finance-tab]'));const active=buttons.findIndex(b=>b.getAttribute('aria-selected')==='true');
  const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(active+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
  activate(buttons[next].dataset.financeTab);buttons[next].focus();
 });
}


function renderGettingStarted(state){
 const guide=$('finance-getting-started');if(!guide)return;
 const accounts=state.accounts||[],transactions=state.transactions||[];
 const nav=$('finance-nav');if(nav)nav.hidden=accounts.length===0;
 const dashboard=document.querySelector('.finance-dashboard');if(dashboard)dashboard.hidden=accounts.length===0;
 const categoryHelp=document.querySelector('.finance-category-help');if(categoryHelp)categoryHelp.hidden=transactions.length===0;
 if(transactions.length){guide.hidden=true;return;}
 guide.hidden=false;
 const title=$('finance-getting-started-title'),copy=$('finance-getting-started-copy'),button=guide.querySelector('[data-start-target]'),hint=$('finance-getting-started-hint');
 if(!accounts.length){
  title.textContent='¡Vamos paso a paso!';
  copy.textContent='Primero vamos a indicar dónde guardas tu dinero. Puede ser efectivo, una cuenta bancaria o una cuenta de ahorro.';
  button.dataset.startTarget='account';button.textContent='Crear mi primera cuenta';
  hint.textContent='No necesitas configurar todo ahora. Puedes añadir el resto después.';
 }else{
  title.textContent='¡Perfecto! Ya tienes tu cuenta.';
  copy.textContent='El siguiente paso es anotar un ingreso o un gasto. Así empezarás a ver cómo se mueve tu dinero.';
  button.dataset.startTarget='transaction';button.textContent='Registrar mi primer movimiento';
  hint.textContent='Elige si recibiste dinero o si realizaste un gasto. Puedes añadir una nota si lo necesitas.';
 }
}
function openQuickAction(target){
 if(target==='account'){openFirstStep('account');return;}
 const nav=$('finance-nav'),tab=nav?.querySelector('[data-finance-tab="manual"]');if(tab)tab.click();
 const form=$('finance-panel').querySelector('form[data-finance-action="transaction"]');if(!form)return;
 const type=form.elements.namedItem('type');if(type){type.value=target;type.dispatchEvent(new Event('change',{bubbles:true}));}
 form.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
 const field=form.querySelector('select[name="accountId"]');if(field)setTimeout(()=>field.focus({preventScroll:true}),180);
}
function openFirstStep(target){
 const isAccount=target==='account';
 const config=isAccount?{tab:'overview',selector:'form[data-finance-action="account"]',field:'input[name="name"]'}:{tab:'manual',selector:'form[data-finance-action="transaction"]',field:'select[name="type"]'};
 const nav=$('finance-nav');if(nav)nav.hidden=false;
 const tab=nav?.querySelector('[data-finance-tab="'+config.tab+'"]');if(tab)tab.click();
 const form=$('finance-panel').querySelector(config.selector);if(!form)return;
 if(isAccount){const management=form.closest('details.finance-account-management');if(management)management.open=true;}
 const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
 form.scrollIntoView({behavior,block:'center'});
 const field=form.querySelector(config.field);if(field)setTimeout(()=>field.focus({preventScroll:true}),180);
}

// Registro por voz: prepara un borrador editable; solo el formulario financiero existente guarda.
(function setupVoiceRegistration(){
 const start=$('finance-voice-start'),host=$('finance-voice-preview'),voiceStatus=$('finance-voice-status');
 if(!start||!host)return;
 let draft=null;
 const say=message=>{voiceStatus.textContent=message;};
 const cancel=()=>{draft=null;host.hidden=true;host.innerHTML='';say('Registro cancelado. No se guardó ningún movimiento.');};
 window.MiSueldoVoiceUI={
  onError:message=>say(message),
  onResult:spoken=>{
   try{
   if(!spoken){say('Android terminó la escucha, pero no devolvió una transcripción. Inténtalo de nuevo.');return 'accepted';}
   say('Texto reconocido: «'+spoken+'». Estoy preparando el movimiento; todavía no se ha guardado.');
   if(!window.MiSueldoVoiceCommand||typeof window.MiSueldoVoiceCommand.parse!=='function'){
    host.innerHTML='<p>Se reconoció: «'+esc(spoken)+'»</p><p>No se cargó el intérprete de comandos. No se guardó ningún movimiento.</p>';host.hidden=false;
    say('Se recibió tu voz, pero falta el intérprete financiero.');return 'accepted';
   }
   const parsed=window.MiSueldoVoiceCommand.parse(spoken,{primaryCurrency:primaryCurrency()});
   if(parsed.cancel){cancel();return 'accepted';}
   if(!parsed.ok){
    host.innerHTML='<h3>Escuché lo siguiente</h3><p>«'+esc(spoken)+'»</p><p>'+esc(parsed.message||'Necesito que aclares si fue ingreso o gasto, importe y moneda.')+'</p><p>No se guardó ningún movimiento.</p>';
    host.hidden=false;say(parsed.message||'La frase necesita una aclaración. No se guardó nada.');return 'accepted';
   }
   draft=parsed.draft;
   const state=W.getState(localStorage),accounts=state.accounts.filter(a=>a.currency===draft.currency);
   const chosen=accounts.length===1?accounts[0].id:'';
   const opts=accounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+' · '+esc(a.currency)+'</option>').join('');
   if(draft.type==='transfer'){
    const accountWords=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().split(/[^a-z0-9]+/).filter(word=>word.length>2&&!['cuenta','desde','hacia','depositara','depositar','deposito'].includes(word));
    const score=(account,hint)=>{const words=accountWords(hint);return accountWords(account.name).filter(word=>words.includes(word)).length;};
    const isCash=account=>account.kind==='cash'||/\b(efectivo|caja)\b/i.test(account.name);
    const sourcePool=draft.operation==='deposit'?accounts.filter(isCash):draft.operation==='card_payment'?accounts.filter(a=>a.kind!=='credit_card'):accounts;
    const destinationPool=draft.operation==='withdraw'?accounts.filter(isCash):draft.operation==='card_payment'?accounts.filter(a=>a.kind==='credit_card'):accounts;
    const sourceHint=draft.sourceHint||'';
    const destinationHint=draft.destinationHint||'';
    const sourceMatches=sourceHint?sourcePool.filter(a=>score(a,sourceHint)>0):(draft.operation==='deposit'?sourcePool:[]);
    const destinationMatches=destinationHint?destinationPool.filter(a=>score(a,destinationHint)>0):[];
    const genericCashHint=/\b(efectivo|caja)\b/.test(sourceHint);
    const source=sourceMatches.length===1?sourceMatches[0].id:((draft.operation==='deposit'&&sourcePool.length===1&&(!sourceHint||genericCashHint))||(draft.operation==='card_payment'&&sourcePool.length===1)?sourcePool[0].id:'');
    const destination=destinationMatches.length===1?destinationMatches[0].id:(draft.operation==='withdraw'&&destinationPool.length===1?destinationPool[0].id:draft.operation==='card_payment'&&destinationPool.length===1?destinationPool[0].id:'');
    const sourceAccounts=sourcePool.filter(a=>a.id!==destination);
    const destinationAccounts=destinationPool;
    const sourceOptions=sourceAccounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+' · '+esc(a.currency)+'</option>').join('');
    const destinationOptions=destinationAccounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+' · '+esc(a.currency)+'</option>').join('');
    const amountLabel=money(cents(draft.amount,draft.currency,true),draft.currency);
    host.innerHTML='<div class="voice-draft-summary"><div><span class="voice-draft-kind">⇄ '+(draft.operation==='deposit'?'Depósito desde efectivo':draft.operation==='withdraw'?'Retiro del banco a efectivo':draft.operation==='card_payment'?'Pago de tarjeta de crédito':'Transferencia entre cuentas')+'</span><strong class="voice-draft-amount">'+esc(amountLabel)+'</strong><span class="voice-draft-currency">Moneda principal · '+esc(draft.currency)+'</span></div></div>'+
     '<div class="voice-draft-transcript"><b>Lo que dijiste</b>«'+esc(spoken)+'»</div>'+
     '<h3>Confirma el '+(draft.operation==='deposit'?'depósito desde efectivo':draft.operation==='withdraw'?'retiro del banco a efectivo':draft.operation==='card_payment'?'pago de tarjeta de crédito':'traspaso entre cuentas')+'</h3><div class="voice-draft-fields">'+
     '<label>'+(draft.operation==='deposit'?'Desde efectivo':draft.operation==='withdraw'?'Desde la cuenta bancaria':draft.operation==='card_payment'?'¿Desde qué cuenta pagarás?':'Desde la cuenta')+'<select id="finance-voice-from"><option value="">Selecciona la cuenta de origen</option>'+sourceOptions+'</select></label>'+
     '<label>'+(draft.operation==='card_payment'?'¿A qué tarjeta aplicarás el pago?':'Hacia la cuenta de destino')+'<select id="finance-voice-to"><option value="">Selecciona la cuenta de destino</option>'+destinationOptions+'</select></label>'+
     '<label>Importe<input id="finance-voice-amount" inputmode="decimal" value="'+esc(draft.amount)+'"></label>'+
     '<label>Moneda<input value="'+esc(draft.currency)+'" readonly aria-label="Moneda principal"></label>'+
     '<label>Nota<input id="finance-voice-note" value="'+esc(draft.operation==='card_payment'?'Pago de tarjeta de crédito':draft.description||(draft.operation==='deposit'?'Depósito desde efectivo':'Transferencia entre cuentas'))+'" placeholder="Opcional"></label></div>'+
     '<p class="voice-draft-safety">'+(draft.operation==='card_payment'?'El importe saldrá de la cuenta de origen y se abonará directamente a la tarjeta seleccionada, reduciendo su deuda. No se contará como un gasto adicional.':'Es una transferencia interna entre tus cuentas: no contará como ingreso ni como gasto.')+' Revisa ambas cuentas y el importe. No se guardará hasta que confirmes.</p>'+
 
     '<div class="voice-draft-actions"><button id="finance-voice-confirm" type="button">'+(draft.operation==='deposit'?'Confirmar y guardar depósito':draft.operation==='withdraw'?'Confirmar y guardar retiro':draft.operation==='card_payment'?'Confirmar y registrar pago de tarjeta':'Confirmar y guardar transferencia')+'</button><button id="finance-voice-cancel" type="button">Cancelar</button></div>';
    host.hidden=false;
    $('finance-voice-from').value=source;
    $('finance-voice-to').value=destination;
    if(!sourcePool.length)say('No hay una cuenta de origen disponible en '+draft.currency+'.');
    else if(!destinationPool.length)say(draft.operation==='withdraw'?'No existe una cuenta de efectivo o caja donde recibir el retiro. Créala primero.':'No hay una cuenta de destino disponible.');
    else if(source&&destination)say('Reconocí las cuentas indicadas. Revisa los datos y confirma para guardar.');
    else say('No pude identificar con certeza una de las cuentas por su nombre. Selecciónala antes de guardar.');
    $('finance-voice-cancel').addEventListener('click',cancel);
    $('finance-voice-confirm').addEventListener('click',()=>{
     const fromAccountId=$('finance-voice-from').value,toAccountId=$('finance-voice-to').value,amount=$('finance-voice-amount').value.trim(),note=$('finance-voice-note').value.trim();
     if(!fromAccountId){say('Selecciona la cuenta de origen.');return;}
     if(!toAccountId){say('Selecciona la cuenta de destino.');return;}
     if(fromAccountId===toAccountId){say('La cuenta de origen y destino deben ser diferentes.');return;}
     const currentState=W.getState(localStorage),from=currentState.accounts.find(a=>a.id===fromAccountId),to=currentState.accounts.find(a=>a.id===toAccountId);
     if(!from||!to||from.currency!==draft.currency||to.currency!==draft.currency){say('Las dos cuentas deben existir y usar '+draft.currency+'. No se guardó nada.');return;}
     if(draft.operation==='deposit'&&!(from.kind==='cash'||/\b(efectivo|caja)\b/i.test(from.name))){say('Un depósito debe salir de una cuenta de efectivo o caja. Selecciona el origen correcto.');return;}
     if(draft.operation==='withdraw'&&!(to.kind==='cash'||/\b(efectivo|caja)\b/i.test(to.name))){say('Un retiro debe llegar a una cuenta de efectivo o caja. Selecciona el destino correcto.');return;}
     if(draft.operation==='card_payment'&&(to.kind!=='credit_card'||from.kind==='credit_card')){say('Para pagar una tarjeta, elige una cuenta de efectivo, banco o ahorro como origen y una tarjeta de crédito como destino.');return;}
     const form=document.querySelector('form[data-finance-action="transfer"]');
     if(!form){say('No está disponible el formulario de transferencias.');return;}
     form.elements.namedItem('fromAccountId').value=fromAccountId;
     form.elements.namedItem('toAccountId').value=toAccountId;
     form.elements.namedItem('amount').value=amount;
     const spokenDay=new Date();if(draft.date==='yesterday')spokenDay.setDate(spokenDay.getDate()-1);
     form.elements.namedItem('date').value=[spokenDay.getFullYear(),String(spokenDay.getMonth()+1).padStart(2,'0'),String(spokenDay.getDate()).padStart(2,'0')].join('-');
     form.elements.namedItem('note').value=note||(draft.operation==='card_payment'?'Pago de tarjeta de crédito · '+to.name:'');
     host.hidden=true;host.innerHTML='';draft=null;
     say('Confirmación recibida. Registrando el movimiento interno; el saldo de la cuenta de origen bajará y la deuda de la tarjeta se reducirá…');
     form.requestSubmit();
    });
    return 'accepted';
   }
   const kindLabel=draft.type==='income'?'Ingreso detectado':'Gasto detectado';
   const amountLabel=money(cents(draft.amount,draft.currency,true),draft.currency);
   host.innerHTML='<div class="voice-draft-summary"><div><span class="voice-draft-kind">'+(draft.type==='income'?'↗':'↘')+' '+kindLabel+'</span><strong class="voice-draft-amount">'+esc(amountLabel)+'</strong><span class="voice-draft-currency">Moneda principal · '+esc(draft.currency)+'</span></div></div>'+
    '<div class="voice-draft-transcript"><b>Lo que dijiste</b>«'+esc(spoken)+'»</div>'+
    '<h3>Revisa y corrige los datos</h3><div class="voice-draft-fields">'+
    '<label>Tipo<select id="finance-voice-type"><option value="expense">Gasto</option><option value="income">Ingreso</option></select></label>'+
    '<label>Importe<input id="finance-voice-amount" inputmode="decimal" value="'+esc(draft.amount)+'"></label>'+
    '<label>Moneda<input value="'+esc(draft.currency)+'" readonly aria-label="Moneda principal"></label>'+
    '<label>Categoría<input id="finance-voice-category" value="'+esc(draft.category)+'" placeholder="Escribe o corrige la categoría"></label>'+
    '<label>Nota<input id="finance-voice-note" value="'+esc(draft.description)+'" placeholder="Opcional"></label>'+
    '<label>Cuenta<select id="finance-voice-account"><option value="">Selecciona una cuenta</option>'+opts+'</select></label></div>'+
    '<p class="voice-draft-safety">Todavía no se ha guardado. Comprueba el importe, la categoría y la cuenta. El movimiento solo se registra cuando confirmes.</p>'+
    '<div class="voice-draft-actions"><button id="finance-voice-confirm" type="button">Confirmar y guardar</button><button id="finance-voice-cancel" type="button">Cancelar</button></div>';
   host.hidden=false;
   $('finance-voice-type').value=draft.type;
   $('finance-voice-account').value=chosen;
   if(!accounts.length)say('No tienes una cuenta en '+draft.currency+'. Crea una cuenta en esa moneda antes de registrar este movimiento.');
   else if(accounts.length>1)say('Elige la cuenta correcta y revisa los datos antes de confirmar.');
   else say('Revisa el borrador. No se guardará hasta que pulses «Confirmar y guardar».');
   $('finance-voice-cancel').addEventListener('click',cancel);
   $('finance-voice-confirm').addEventListener('click',()=>{
    const type=$('finance-voice-type').value,amount=$('finance-voice-amount').value.trim(),category=$('finance-voice-category').value.trim(),note=$('finance-voice-note').value.trim(),accountId=$('finance-voice-account').value;
    if(!accountId){say('Selecciona una cuenta compatible con '+draft.currency+'.');return;}
    if(!category){say('Escribe o selecciona una categoría antes de confirmar.');return;}
    const currentState=W.getState(localStorage);
    const account=currentState.accounts.find(a=>a.id===accountId);
    if(!account||account.currency!==draft.currency){say('La cuenta ya no existe o su moneda no coincide. No se guardó nada.');return;}
    try{cents(amount,account.currency);}catch(err){say(err.message||'Revisa el importe antes de confirmar.');return;}
    const form=document.querySelector('form[data-finance-action="transaction"]');
    if(!form){say('No está disponible el formulario de movimientos.');return;}
    form.elements.namedItem('type').value=type;
    form.elements.namedItem('accountId').value=accountId;
    form.elements.namedItem('category').value=category;
    form.elements.namedItem('amount').value=amount;
    const spokenDay=new Date();if(draft.date==='yesterday')spokenDay.setDate(spokenDay.getDate()-1);const movementDate=[spokenDay.getFullYear(),String(spokenDay.getMonth()+1).padStart(2,'0'),String(spokenDay.getDate()).padStart(2,'0')].join('-');form.elements.namedItem('date').value=movementDate;
    form.elements.namedItem('note').value=note||(draft.operation==='card_payment'?'Pago de tarjeta de crédito · '+to.name:'');
    host.hidden=true;host.innerHTML='';draft=null;
    say('Confirmación recibida. Guardando mediante el registro financiero habitual…');
    form.requestSubmit();
   });
   return 'accepted';
   }catch(error){host.innerHTML='<p>Se recibió la frase, pero ocurrió un error al preparar el borrador.</p><p>'+esc(error&&error.message?error.message:'Error inesperado')+'</p>';host.hidden=false;say('Error al preparar el borrador. No se guardó ningún gasto.');return 'failed';}
  }
 };
 // Nombre público alineado con el puente Android; se conserva el alias técnico anterior.
 window.PrimordiasFinancVoiceUI=window.MiSueldoVoiceUI;
 start.addEventListener('click',()=>{
  if(window.Android&&typeof Android.reconocerVoz==='function'){say('Antes de abrir el reconocimiento de Android, revisa el aviso de privacidad.');Android.reconocerVoz();}
  else if(window.SpeechRecognition||window.webkitSpeechRecognition){say('El reconocimiento web no está habilitado en esta versión. Usa la aplicación Android.');}
  else say('El reconocimiento de voz está disponible en la aplicación Android.');
 });
})();


function renderDashboardInsights(state,selectedMonth){
 const host=$('finance-dashboard-insights');if(!host)return;
 const currencies=[...new Set(state.accounts.map(a=>a.currency))].sort();
 const palette=['#36cbbd','#e8bd69','#62a9e8','#bd91e8','#e58c9a','#86c78a','#e69d61','#7bc8df'];
 const [year,monthNumber]=selectedMonth.split('-').map(Number);
 const months=Array.from({length:6},(_,i)=>{const d=new Date(year,monthNumber-5+i,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');});
 host.innerHTML=currencies.map(currency=>{
  /* El gráfico usa el mismo cálculo contable del reporte: incluye reversiones e intereses. */
  const trend=months.map(key=>{const report=W.reportByCategory(localStorage,key,currency);return {key,income:report.income,expense:report.expense};});
  const peak=Math.max(1,...trend.flatMap(x=>[Math.abs(x.income),Math.abs(x.expense)]));
  const trendHtml=trend.map(x=>{
   const label=new Date(Number(x.key.slice(0,4)),Number(x.key.slice(5,7))-1,1).toLocaleDateString('es',{month:'short'});
   const incomeHeight=x.income?Math.max(3,Math.abs(x.income)/peak*100):0,expenseHeight=x.expense?Math.max(3,Math.abs(x.expense)/peak*100):0;
   return '<div class="finance-trend-month"><div class="finance-trend-values"><span class="finance-trend-bar income'+(x.income<0?' negative':'')+'" title="Ingresos netos: '+esc(money(x.income,currency))+'" style="height:'+incomeHeight+'%"></span><span class="finance-trend-bar expense'+(x.expense<0?' negative':'')+'" title="Gastos netos: '+esc(money(x.expense,currency))+'" style="height:'+expenseHeight+'%"></span></div><small>'+esc(label)+'</small></div>';
  }).join('');
  const currentReport=W.reportByCategory(localStorage,selectedMonth,currency);
  const ranked=(currentReport.expenseCategories||[]).map(row=>[row.category,row.amount]).sort((a,b)=>b[1]-a[1]);
  const positive=ranked.filter(([,value])=>value>0),reversals=ranked.filter(([,value])=>value<0);
  const total=positive.reduce((n,x)=>n+x[1],0),top=positive.slice(0,6);
  let cursor=0;const stops=top.map(([name,value],i)=>{const start=cursor;cursor+=total?value/total*100:0;return palette[i%palette.length]+' '+start.toFixed(2)+'% '+cursor.toFixed(2)+'%';});
  const donut=total?'conic-gradient('+stops.join(',')+')':'#29485c';
  const legend=top.map(([name,value],i)=>'<div class="finance-category-row"><span class="finance-category-dot" style="background:'+palette[i%palette.length]+'"></span><span>'+esc(name)+'</span><strong>'+esc(money(value,currency))+'</strong></div>').join('');
  const reversalHtml=reversals.length?'<div class="finance-reversal-list"><strong>Reversiones netas</strong>'+reversals.map(([name,value])=>'<div><span>'+esc(name)+'</span><b>'+esc(money(value,currency))+'</b></div>').join('')+'</div>':'';
  const categoryContent=total?'<div class="finance-category-chart"><div class="finance-donut" style="background:'+donut+'"><div class="finance-donut-total">'+esc(money(total,currency))+'<small>Gastos positivos netos</small></div></div><div class="finance-category-legend">'+legend+(positive.length>6?'<small>+'+(positive.length-6)+' categorías más</small>':'')+'</div></div>'+reversalHtml:reversals.length?'<div class="finance-insight-empty">No hay gastos netos positivos en este periodo.</div>'+reversalHtml:'<div class="finance-insight-empty">Todavía no hay gastos registrados en '+esc(currency)+' para este periodo.</div>';
  const pulse=currentReport.income===0&&currentReport.expense===0?'Aún no hay movimientos en '+currency+' durante este periodo. Registra un ingreso o gasto y aquí verás una lectura útil de tus finanzas.':currentReport.net>0?'Tu balance neto está a favor por '+money(currentReport.net,currency)+'. ¡Sigue registrando tus movimientos para mantener una visión clara.':currentReport.net<0?'Tus gastos superan tus ingresos por '+money(Math.abs(currentReport.net),currency)+'. Revisa las categorías para identificar dónde puedes ajustar.':'Tus ingresos y gastos están equilibrados en este periodo.';
  const pulseHtml='<section class="finance-insight-card finance-pulse-card"><div class="finance-insight-head"><h3>Tu lectura del mes</h3><span>'+esc(currency)+'</span></div><p>'+esc(pulse)+'</p>'+(top.length?'<small>Tu categoría con mayor gasto positivo: <strong>'+esc(top[0][0])+'</strong> · '+esc(money(top[0][1],currency))+'</small>':'<small>Al registrar movimientos aparecerán aquí pistas basadas en tus datos.</small>')+'</section>';
  return pulseHtml+'<section class="finance-insight-card"><div class="finance-insight-head"><h3>Evolución de ingresos y gastos</h3><span>'+esc(currency)+'</span></div><div class="finance-trend">'+trendHtml+'</div><div class="finance-chart-legend"><span>Ingresos netos</span><span class="expense-key">Gastos netos</span></div><small class="finance-chart-note">Los valores negativos reflejan reversiones netas.</small></section><section class="finance-insight-card"><div class="finance-insight-head"><h3>Gastos por categoría</h3><span>'+esc(selectedMonth)+'</span></div>'+categoryContent+'</section>';
 }).join('');
 if(!currencies.length)host.innerHTML='<div class="finance-insight-card finance-insight-empty">Crea una cuenta para comenzar a visualizar tu evolución financiera.</div>';
}


function renderAccountOverview(accounts,balances,statementMonth){
 const banks=accounts.filter(isBankBalanceAccount),other=accounts.filter(a=>!isBankBalanceAccount(a));
 const card=a=>{
  if(a.kind==='credit_card'){
   const status=W.creditCardStatus(localStorage,a.id);let statement=null;
   try{statement=W.creditCardStatement(localStorage,a.id,statementMonth||month());}catch(error){statement={error:error.message};}
   return '<article class="finance-account-card"><span>Tarjeta de crédito · '+esc(a.currency)+'</span><strong>'+esc(a.name)+'</strong><b>Deuda '+money(status.owed,a.currency)+' '+esc(a.currency)+'</b><small>Disponible '+money(status.available,a.currency)+' '+esc(a.currency)+' / Límite '+money(status.creditLimit,a.currency)+' '+esc(a.currency)+'</small><small>Utilización '+(status.utilizationBps/100).toFixed(2)+'%'+(statement.error?' · '+esc(statement.error):' · Vence '+esc(statement.paymentDueDate))+'</small></article>';
  }
  return '<article class="finance-account-card"><span>'+esc(isCashAccount(a)?'Efectivo':({bank:'Cuenta bancaria',savings:'Cuenta de ahorros'}[a.kind]||a.kind))+' · '+esc(a.currency)+'</span><strong>'+esc(a.name)+'</strong><b>Saldo '+money(balances[a.id],a.currency)+' '+esc(a.currency)+'</b></article>';
 };
 const totals=new Map();
 banks.forEach(a=>{const amount=BigInt(String(balances[a.id]??0));totals.set(a.currency,(totals.get(a.currency)||0n)+amount);});
 const summary=[...totals.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([currency,total])=>'<span class="finance-bank-total">'+esc(currency)+' · '+moneyBigInt(total,currency)+'</span>').join('');
 const bankCards=banks.map(card).join('');
 let bankMarkup='';
 if(banks.length>2)bankMarkup='<details class="finance-bank-group"><summary><span><strong>Bancos y ahorros · '+banks.length+'</strong><small>Total disponible por moneda: '+summary+'</small></span><span class="finance-bank-toggle">Ver cuentas</span></summary><div class="finance-account-grid">'+bankCards+'</div></details>';
 else if(banks.length)bankMarkup='<div class="finance-bank-group finance-bank-group-open"><div class="finance-bank-group-heading"><strong>Bancos y ahorros</strong><span>'+summary+'</span></div><div class="finance-account-grid">'+bankCards+'</div></div>';
 const otherMarkup=other.map(card).join('');
 return (otherMarkup?'<div class="finance-account-grid">'+otherMarkup+'</div>':'')+bankMarkup||'<div class="finance-empty">Todavía no has creado cuentas de efectivo, banco o ahorro.</div>';
}

function populateBudgetRemovalCategories(state){
 const select=$('finance-budget-remove-category');if(!select)return;
 const previous=select.value;
 const categories=[...new Set((state.budgets||[]).map(b=>String(b.category||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
 select.innerHTML='<option value="">'+(categories.length?'Selecciona un presupuesto existente':'No hay presupuestos para quitar')+'</option>'+categories.map(category=>'<option value="'+esc(category)+'">'+esc(category)+'</option>').join('');
 if(categories.includes(previous))select.value=previous;
 select.disabled=categories.length===0;
}
function refresh(){
 const panel=$('finance-panel'),enabled=active();$('legacy-panel').hidden=enabled;
 const nameField=$('finance-user-display-name');if(nameField)nameField.value=reportUserName();const settingsNameField=$('finance-user-display-name-settings');if(settingsNameField)settingsNameField.value=reportUserName();
 if(!enabled){panel.hidden=true;$('finance-onboarding').hidden=false;$('finance-activate').hidden=false;return;}
 panel.hidden=false;$('finance-onboarding').hidden=true;$('finance-activate').hidden=true;
 const reportMonth=panel.querySelector('form[data-finance-action="report"] input[name="month"]');
 if(reportMonth&&!reportMonth.value)reportMonth.value=month();
 try{
  const s=W.getState(localStorage),v=W.balances(localStorage);populateBudgetRemovalCategories(s);renderGettingStarted(s);const dashboardMonth=$('finance-dashboard-month').value||month();if(!$('finance-dashboard-month').value)$('finance-dashboard-month').value=dashboardMonth;const budgetMonth=$('finance-budget-month').value||month();if(!$('finance-budget-month').value)$('finance-budget-month').value=budgetMonth;const statementMonth=$('finance-card-month').value||month();if(!$('finance-card-month').value)$('finance-card-month').value=statementMonth;
  const currencies=[...new Set([...s.accounts.map(a=>a.currency),...s.debts.map(d=>d.currency).filter(Boolean)])].sort();const dashboardCurrencies=currencies;
  const persistent=$('finance-persistent-values');if(persistent){persistent.innerHTML=currencies.map(currency=>{const available=s.accounts.filter(a=>a.currency===currency&&a.kind!=='credit_card').reduce((sum,a)=>sum+BigInt(String(v.balances[a.id]??0)),0n),expenses=W.reportByCategory(localStorage,dashboardMonth,currency).expense;return '<div class="finance-persistent-currency"><span>'+esc(currency)+'</span><div><small>Disponible</small><strong>'+esc(moneyBigInt(available,currency))+'</strong></div><div><small>Total de gastos · '+esc(dashboardMonth)+'</small><strong>'+esc(money(expenses,currency))+'</strong></div></div>';}).join('')||'<p class="finance-empty">Añade una cuenta para ver tu disponible.</p>';}
  $('finance-dashboard-kpis').innerHTML=dashboardCurrencies.map(currency=>{const report=W.reportByCategory(localStorage,dashboardMonth,currency),cash=s.accounts.filter(a=>isCashAccount(a)&&a.currency===currency).reduce((n,a)=>n+BigInt(String(v.balances[a.id]??0)),0n),banks=s.accounts.filter(a=>isBankBalanceAccount(a)&&a.currency===currency).reduce((n,a)=>n+BigInt(String(v.balances[a.id]??0)),0n);return '<div class="finance-currency-group"><div class="finance-currency-label">'+esc(currency)+' · '+esc(dashboardMonth)+'</div><div class="finance-kpis"><div class="finance-kpi"><span>Efectivo</span><strong>'+esc(moneyBigInt(cash,currency))+'</strong></div><div class="finance-kpi"><span>Bancos y ahorros</span><strong>'+esc(moneyBigInt(banks,currency))+'</strong></div><div class="finance-kpi"><span>Gastos del mes</span><strong>'+money(report.expense,currency)+'</strong></div><div class="finance-kpi"><span>Balance neto del mes</span><strong>'+money(report.net,currency)+'</strong></div></div></div>';}).join('');
  const fitDashboardKpis=()=>document.querySelectorAll('.finance-dashboard .finance-kpi').forEach(card=>{const label=card.querySelector('span'),value=card.querySelector('strong');if(label){label.style.whiteSpace='nowrap';label.style.fontSize='clamp(9px,2.6vw,11px)';}if(value){let size=20;value.style.whiteSpace='nowrap';value.style.overflow='visible';value.style.textOverflow='clip';value.style.fontSize=size+'px';while(value.scrollWidth>value.clientWidth&&size>9){size-=1;value.style.fontSize=size+'px';}}});fitDashboardKpis();requestAnimationFrame(fitDashboardKpis);if(!window.__financeKpiFitBound){window.addEventListener('resize',fitDashboardKpis);window.__financeKpiFitBound=true;}
  renderDashboardInsights(s,dashboardMonth);
  $('finance-totals').innerHTML=Object.entries(v.totals).sort(([a],[b])=>a.localeCompare(b)).map(([currency,total])=>'<span class="finance-currency-chip">'+esc(currency)+' · '+money(total,currency)+'</span>').join('')||'<span class="finance-empty">Aún no hay saldos registrados.</span>';
  const query=$('finance-tx-search').value.trim().toLowerCase(),selectedMonth=$('finance-tx-month').value||month();
  $('finance-transactions').innerHTML=s.transactions.filter(t=>t.date.startsWith(selectedMonth)&&[t.category,t.note,t.type,s.accounts.find(x=>x.id===t.accountId)?.name,s.accounts.find(x=>x.id===t.toAccountId)?.name].join(' ').toLowerCase().includes(query)).sort((a,b)=>b.date.localeCompare(a.date)).map(t=>{const from=s.accounts.find(x=>x.id===t.accountId),to=s.accounts.find(x=>x.id===t.toAccountId),label=t.type==='transfer'&&to?.kind==='credit_card'?'Pago de tarjeta':t.type==='transfer'?'Transferencia':t.type==='expense'?'Gasto':t.type==='income'?'Ingreso':t.type;const route=t.type==='transfer'?' · Desde '+(from?.name||'cuenta')+' → Hacia '+(to?.name||'cuenta'):'';return '<div class=i>'+esc(t.date)+' · '+esc(label)+route+' · '+money(t.amount,from?.currency||primaryCurrency())+' '+esc(from?.currency||primaryCurrency())+' · '+esc(t.note||'')+'</div>';}).join('')||'Sin movimientos en este periodo.';
  const liquidityAccounts=v.accounts.filter(a=>isCashAccount(a)||isBankBalanceAccount(a));const liquidityHost=$('finance-liquidity-accounts');if(liquidityHost){liquidityHost.innerHTML=liquidityAccounts.length?liquidityAccounts.map(a=>'<article class="finance-account-card finance-liquidity-card"><span>'+esc(isCashAccount(a)?'EFECTIVO':a.kind==='savings'?'AHORROS':'CUENTA BANCARIA')+' · '+esc(a.currency)+'</span><strong>'+esc(a.name)+'</strong><b class="finance-liquidity-amount">'+esc(money(v.balances[a.id],a.currency))+'</b></article>').join(''):'<p class="finance-empty">Añade una cuenta de efectivo o bancaria para ver aquí sus saldos.</p>';const fitLiquidityAmounts=()=>liquidityHost.querySelectorAll('.finance-liquidity-amount').forEach(el=>{let size=24;el.style.whiteSpace='nowrap';el.style.fontSize=size+'px';el.style.overflow='visible';while(el.scrollWidth>el.clientWidth&&size>9){size-=1;el.style.fontSize=size+'px';}});fitLiquidityAmounts();requestAnimationFrame(fitLiquidityAmounts);if(!liquidityHost.dataset.fitBound){window.addEventListener('resize',fitLiquidityAmounts);liquidityHost.dataset.fitBound='1';}}
  $('finance-accounts').innerHTML=renderAccountOverview(v.accounts,v.balances,statementMonth);
  document.querySelectorAll('[data-bank-account-options]').forEach(el=>{const old=el.value,accounts=v.accounts.filter(a=>a.kind==='bank');el.innerHTML='<option value="" disabled>Selecciona una cuenta bancaria</option>'+accounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+' ('+esc(a.currency)+')</option>').join('');if(accounts.some(a=>a.id===old))el.value=old;});
  const operationalAccounts=v.accounts.filter(a=>!s.goals.some(g=>g.savingsAccountId===a.id));document.querySelectorAll('[data-account-options]').forEach(el=>{const old=el.value;el.innerHTML='<option value="">Selecciona una cuenta</option>'+operationalAccounts.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.name)+' ('+esc(a.currency)+')</option>').join('');if(operationalAccounts.some(a=>a.id===old))el.value=old;else el.value='';});
  document.querySelectorAll('[data-debt-options]').forEach(el=>{const old=el.value;el.innerHTML='<option value="" disabled>'+(s.debts.length?'Selecciona una deuda':'No hay deudas registradas')+'</option>'+s.debts.map(d=>'<option value=\"'+esc(d.id)+'\">'+esc(d.name)+' · Pendiente '+money(d.principal-d.paid,d.currency||primaryCurrency())+' '+esc(d.currency||primaryCurrency())+'</option>').join('');if(s.debts.some(d=>d.id===old))el.value=old;});
  document.querySelectorAll('[data-rule-options]').forEach(el=>{const old=el.value;el.innerHTML='<option value="" disabled>'+(s.recurrences.length?'Selecciona un movimiento programado':'No hay movimientos programados')+'</option>'+s.recurrences.map(r=>'<option value=\"'+esc(r.id)+'\">'+esc(r.name||r.category)+' · '+esc(r.type)+'</option>').join('');if(s.recurrences.some(r=>r.id===old))el.value=old;});
  document.querySelectorAll('[data-tx-options]').forEach(el=>{const old=el.value;el.innerHTML='<option value="" disabled>'+(s.transactions.length?'Selecciona un movimiento':'No hay movimientos para corregir')+'</option>'+s.transactions.map(t=>'<option value=\"'+esc(t.id)+'\">'+esc(t.date)+' · '+esc(t.type)+' · '+esc(t.category||t.type)+' · '+money(t.amount,s.accounts.find(a=>a.id===t.accountId)?.currency||primaryCurrency())+' '+esc(s.accounts.find(a=>a.id===t.accountId)?.currency||primaryCurrency())+'</option>').join('');if(s.transactions.some(t=>t.id===old))el.value=old;});
  $('finance-budgets').innerHTML=W.budgetStatus(localStorage,budgetMonth).map(b=>'<div class=\"i\">'+esc(b.category)+' · '+esc(b.currency||primaryCurrency())+' · '+money(b.spent,b.currency||primaryCurrency())+' / '+money(b.limit,b.currency||primaryCurrency())+' · Disponible '+money(b.remaining,b.currency||primaryCurrency())+(b.over?' · Excedido':'')+'</div>').join('')||'Sin presupuestos para este mes.';
  document.querySelectorAll('[data-goal-options]').forEach(el=>{const old=el.value;el.innerHTML='<option value="" disabled>'+(s.goals.length?'Selecciona una meta':'No hay metas de ahorro')+'</option>'+s.goals.map(g=>'<option value=\"'+esc(g.id)+'\">'+esc(g.name)+' · '+esc(g.currency||primaryCurrency())+' · '+money(g.saved,g.currency||primaryCurrency())+' / '+money(g.target,g.currency||primaryCurrency())+'</option>').join('');if(s.goals.some(g=>g.id===old))el.value=old;});
  $('finance-debts').innerHTML=s.debts.map(d=>{const plan=d.annualRateBps===undefined?null:W.debtSchedule(localStorage,d.id),next=plan&&plan.rows[0];return '<div class="i">'+esc(d.name)+' · '+esc(d.currency||primaryCurrency())+' · Principal '+money(d.principal,d.currency||primaryCurrency())+' · Pagado '+money(d.paid,d.currency||primaryCurrency())+' · Pendiente '+money(d.principal-d.paid,d.currency||primaryCurrency())+(plan?' · Interés anual '+(d.annualRateBps/100).toFixed(2)+'% · '+esc(d.installments)+' cuotas · Primer vencimiento proyectado '+(next?next.dueDate:'Sin saldo')+' · Calendario orientativo, no asigna pagos reales a cuotas'+' · Interés proyectado '+money(plan.totalInterest,d.currency||primaryCurrency()):'')+'</div>'+(plan?'<details><summary>Ver calendario de cuotas</summary>'+plan.rows.map(r=>'<div class="i">Cuota '+r.number+' · '+r.dueDate+' · Capital '+money(r.principal,d.currency||primaryCurrency())+' · Interés '+money(r.interest,d.currency||primaryCurrency())+' · Total '+money(r.payment,d.currency||primaryCurrency())+'</div>').join('')+'</details>':'');}).join('')||'Sin deudas registradas.';
  $('finance-goals').innerHTML=s.goals.map(g=>'<div class="i">'+esc(g.name)+' · '+money(g.saved,g.currency||primaryCurrency())+' / '+money(g.target,g.currency||primaryCurrency())+'</div>').join('')||'Sin metas.';
  const recurrenceLabel=r=>{if(!r.frequency)return 'Mensual · día '+r.day;if(r.frequency==='custom')return 'Cada '+r.interval+' '+({day:'días',week:'semanas',month:'meses'}[r.unit]||'unidades');if(r.frequency==='daily')return 'Cada '+(r.interval||1)+' día(s)';if(r.frequency==='weekly')return 'Cada '+(r.interval||1)+' semana(s)';if(r.frequency==='biweekly')return 'Cada 14 días';return 'Cada '+(r.interval||1)+' mes(es) · día '+(r.day||Number(r.startDate.slice(-2)));};$('finance-rules').innerHTML=s.recurrences.map(r=>'<div class="i">'+esc(r.name||r.category)+' · '+esc(r.type)+' · '+esc(s.accounts.find(a=>a.id===r.accountId)?.currency||primaryCurrency())+' · '+money(r.amount,s.accounts.find(a=>a.id===r.accountId)?.currency||primaryCurrency())+' · '+esc(recurrenceLabel(r))+' · desde '+esc(r.startDate)+'</div>').join('')||'Sin reglas recurrentes.';
  $('finance-audit').innerHTML=s.audit.slice().reverse().slice(0,100).map(a=>'<div class=\"i\">'+esc(a.date)+' · '+esc(a.action)+' · '+esc(a.entityId)+(a.amount!==undefined?' · '+auditCurrency(a,s)+' '+money(a.amount,auditCurrency(a,s)):'')+'</div>').join('')||'Sin eventos de auditoría.';
  const closeRows=W.monthlyCloseHistory(localStorage);const reopenSelect=document.querySelector('form[data-finance-action="month-reopen"] select[name="closeId"]');if(reopenSelect){const previous=reopenSelect.value;const eligible=closeRows.filter(c=>c.status==='closed');reopenSelect.innerHTML='<option value="">'+(eligible.length?'Selecciona un cierre mensual':'No hay periodos cerrados para reabrir')+'</option>'+eligible.slice().reverse().map(c=>'<option value="'+esc(c.id)+'">'+esc(c.month)+' · '+esc(c.currency)+' · '+esc(c.status)+'</option>').join('');if(eligible.some(c=>c.id===previous))reopenSelect.value=previous;reopenSelect.disabled=eligible.length===0;}$('finance-month-close-history').innerHTML=closeRows.length?'<h3>Historial de cierres</h3>'+closeRows.slice().reverse().map(c=>{const snap=c.snapshot||{},rec=snap.reconciliationStatus||{};return '<div class=\"i\"><b>'+esc(c.month)+' · '+esc(c.currency)+' · '+esc(c.status)+'</b><p>'+esc(c.date)+' · Ingresos '+money(snap.report.income,c.currency)+' · Gastos '+money(snap.report.expense,c.currency)+' · Neto '+money(snap.report.net,c.currency)+'</p><p>Cuentas: '+(snap.accounts||[]).length+' · Presupuestos: '+(snap.budgets||[]).length+' · Deudas: '+(snap.debts||[]).length+' · Metas: '+(snap.goals||[]).length+' · Tarjetas: '+(snap.cardStatements||[]).length+'</p><small>Conciliación: '+(rec.notChecked||0)+' cuenta(s) sin comprobar · '+(rec.needsReview||0)+' requieren revisión · Advertencias históricas: '+(snap.historicalWarnings||[]).length+' · ID: '+esc(c.id)+(c.reopenReason?' · Reapertura: '+esc(c.reopenReason):'')+'</small></div>'}).join(''):'<p>Aún no hay cierres mensuales.</p>';
 }catch(e){status(e.message,true);}
}
function parseCsv(text){
 const source=String(text).replace(/^\uFEFF/,''),counts={',':0,';':0,'\t':0};
 let headerQuoted=false;
 for(let i=0;i<source.length&&source[i]!=='\n';i++){
  const ch=source[i];
  if(ch==='"'&&source[i+1]==='"'&&headerQuoted){i++;continue;}
  if(ch==='"')headerQuoted=!headerQuoted;
  else if(!headerQuoted&&Object.prototype.hasOwnProperty.call(counts,ch))counts[ch]++;
 }
 const delimiter=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(quoted){
   if(ch==='"'&&source[i+1]==='"'){cell+='"';i++;}
   else if(ch==='"')quoted=false;
   else cell+=ch;
  }else if(ch==='"')quoted=true;
  else if(ch===delimiter){row.push(cell);cell='';}
  else if(ch==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}
  else cell+=ch;
 }
 if(quoted)throw Error('El CSV contiene comillas sin cerrar.');
 if(cell.length||row.length){row.push(cell.replace(/\r$/,''));rows.push(row);}
 return rows.filter(r=>r.some(v=>v.trim()!==''));
}
function normalizeBankAmount(value,currency){
 let raw=String(value??'').replace(/[\s\u00a0]/g,'');
 if(raw.includes(',')&&raw.includes('.')){
  const comma=raw.lastIndexOf(','),dot=raw.lastIndexOf('.');
  raw=comma>dot?raw.replace(/\./g,'').replace(',','.'):raw.replace(/,/g,'');
 }else if(raw.includes(',')){
  if((raw.match(/,/g)||[]).length!==1)throw Error('El importe CSV tiene separadores decimales ambiguos.');
  const fraction=raw.split(',')[1]||'';
  if(fraction.length===3&&C.digits(currency)<3)throw Error('El importe CSV es ambiguo (coma decimal o separador de miles); corrige el formato del archivo antes de importar.');
  raw=raw.replace(',','.');
 }
 return raw;
}
function parseBankCsv(text,accountId){
 const currency=accountCurrency(accountId),rows=parseCsv(text);
 if(rows.length<2)throw Error('El extracto no contiene movimientos.');if(rows.length>5001)throw Error('El extracto supera el máximo de 5.000 movimientos por importación. Divide el archivo por periodos.');
 const normalizeHeader=value=>value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[\s_-]+/g,'');
 const aliases={
  date:['date','fecha','fechamovimiento','fechavalor'],
  amount:['amount','importe','monto','valor'],
  direction:['direction','direccion','tipo','movimiento','tipodemovimiento','tipodetransaccion'],
  reference:['reference','referencia','ref','numerooperacion','nrooperacion'],
  description:['description','descripcion','concepto','detalle'],
  currency:['currency','moneda','divisa']
 };
 const headers=rows.shift().map(normalizeHeader),columns={};
 for(const [field,names] of Object.entries(aliases)){
  const matches=headers.map((h,i)=>names.includes(h)?i:-1).filter(i=>i>=0);
  if(matches.length>1)throw Error('El CSV contiene más de una columna para '+({date:'fecha',amount:'importe',direction:'tipo de movimiento',reference:'referencia',description:'descripción',currency:'moneda'}[field])+'. Deja solo una.');
  columns[field]=matches.length?matches[0]:-1;
 }
 for(const required of ['date','amount','direction'])if(columns[required]<0)throw Error('No identificamos las columnas necesarias. El archivo debe incluir Fecha, Importe y Tipo de movimiento (débito o crédito).');
 return rows.map((r,i)=>{
  const get=name=>columns[name]<0?'':(r[columns[name]]||'').trim();
  const rawDirection=get('direction').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const direction=({debit:'debit',debito:'debit',cargo:'debit',retiro:'debit',egreso:'debit',credit:'credit',credito:'credit',abono:'credit',deposito:'credit',ingreso:'credit'})[rawDirection];
  if(!direction)throw Error('No reconocemos el tipo de movimiento de la fila '+(i+2)+'. Usa débito/cargo o crédito/abono.');
  const rowCurrency=(get('currency')||currency).toUpperCase();
  if(rowCurrency!==currency)throw Error('La moneda del archivo no coincide con la cuenta bancaria seleccionada.');
  return {id:'statement-'+(i+1)+'-'+newId(),date:get('date'),amount:cents(normalizeBankAmount(get('amount'),currency),currency),direction,reference:get('reference'),description:get('description'),currency};
 });
}
function csvCell(value){let s=String(value??'');const first=s.trimStart().charAt(0);if('=+-@'.includes(first))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
function field(form,name){const el=form.elements.namedItem(name);return el?el.value.trim():'';}
function account(form,name='accountId'){return field(form,name);}
function date(form){return field(form,'date')||today();}
function reportUserName(){return String(preferences().userDisplayName||'').trim();}
function saveReportUserName(value){const name=String(value||'').trim().slice(0,80),p=preferences();if(name)p.userDisplayName=name;else delete p.userDisplayName;localStorage.setItem(PREF_KEY,JSON.stringify(p));status(name?'Nombre guardado en este dispositivo.':'Nombre eliminado del resumen.');}
function reportExtras(monthKey,currency){
 const state=W.getState(localStorage),balances=W.balances(localStorage);
 return {accounts:state.accounts.filter(a=>a.currency===currency).map(a=>({name:a.name,kind:a.kind,balance:balances[a.id]??0})),goals:(state.goals||[]).filter(g=>(g.currency||primaryCurrency())===currency).map(g=>({name:g.name,saved:g.saved||0,target:g.target||0})),budgets:W.budgetStatus(localStorage,monthKey).filter(b=>(b.currency||primaryCurrency())===currency),recurrences:(state.recurrences||[]).filter(r=>state.accounts.some(a=>a.id===r.accountId&&a.currency===currency)).map(r=>({name:r.name||r.category,type:r.type,amount:r.amount,frequency:r.frequency||'monthly',interval:r.interval||1,unit:r.unit||'month'}))};
}
function renderReportExtras(x){
 const e=x.extras||{accounts:[],goals:[],budgets:[],recurrences:[]};
 const section=(title,rows,render,empty)=>'<section class="finance-report-section"><div class="finance-report-section-head"><h3>'+title+'</h3><span>'+rows.length+'</span></div><ul class="finance-report-list">'+(rows.length?rows.map(render).join(''):'<li class="finance-report-empty">'+empty+'</li>')+'</ul></section>';
 const accounts=section('Cuentas y saldos actuales',e.accounts,(a,i)=>'<li class="finance-report-row"><span class="finance-report-rank">'+(i+1)+'</span><span class="finance-report-category">'+esc(a.name)+' · '+esc(({cash:'Efectivo',bank:'Banco',savings:'Ahorros',credit_card:'Tarjeta'}[a.kind]||a.kind))+'</span><strong class="finance-report-amount">'+esc(money(a.balance,x.currency))+'</strong></li>','No hay cuentas en esta moneda.');
 const goals=section('Metas de ahorro',e.goals,(g,i)=>{const saved=BigInt(g.saved),target=BigInt(g.target),pct=target>0n?Number(saved*10000n/target)/100:0;return '<li class="finance-report-row"><span class="finance-report-rank">'+(i+1)+'</span><span class="finance-report-category">'+esc(g.name)+'<small>Progreso '+Math.min(100,pct).toFixed(1)+'% · '+esc(money(g.saved,x.currency))+' de '+esc(money(g.target,x.currency))+'</small></span><strong class="finance-report-amount">'+esc(moneyBigInt(target-saved,x.currency))+' restante</strong></li>';},'No hay metas de ahorro en esta moneda.');
 const budgets=section('Presupuestos del mes',e.budgets,(b,i)=>'<li class="finance-report-row"><span class="finance-report-rank">'+(i+1)+'</span><span class="finance-report-category">'+esc(b.category)+(b.over?'<small>Presupuesto excedido</small>':'')+'</span><strong class="finance-report-amount">'+esc(money(b.spent,x.currency))+' / '+esc(money(b.limit,x.currency))+'</strong></li>','No hay presupuestos para este mes y moneda.');
 const recurrences=section('Movimientos programados',e.recurrences,(r,i)=>'<li class="finance-report-row"><span class="finance-report-rank">'+(i+1)+'</span><span class="finance-report-category">'+esc(r.name)+'<small>'+(r.type==='income'?'Ingreso':'Gasto')+' · '+esc(r.frequency==='biweekly'?'Cada 14 días':r.frequency==='weekly'?'Semanal':r.frequency==='daily'?'Diario':r.frequency==='custom'?'Cada '+r.interval+' '+r.unit:'Mensual')+'</small></span><strong class="finance-report-amount">'+esc(money(r.amount,x.currency))+'</strong></li>','No hay movimientos programados para esta moneda.');
 return '<div class="finance-report-breakdown finance-report-extras">'+accounts+goals+budgets+recurrences+'</div>';
}
function renderMonthlyReport(x){
 const period=(()=>{const [y,m]=x.month.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('es',{month:'long',year:'numeric'});})();
 const categorySection=(title,items,kind,emptyText)=>{
  const total=items.reduce((sum,row)=>sum+BigInt(row.amount),0n);
  const rows=items.length?items.map((row,index)=>'<li class="finance-report-row"><span class="finance-report-rank">'+(index+1)+'</span><span class="finance-report-category">'+esc(row.category)+'</span><strong class="finance-report-amount">'+esc(money(row.amount,x.currency))+'</strong></li>').join(''):'<li class="finance-report-empty">'+emptyText+'</li>';
  return '<section class="finance-report-section"><div class="finance-report-section-head"><h3>'+title+'</h3><span>'+items.length+' '+(items.length===1?'categoría':'categorías')+'</span></div><ul class="finance-report-list">'+rows+'</ul>'+(items.length?'<p class="finance-report-subtotal">Total por categoría <strong>'+esc(moneyBigInt(total,x.currency))+'</strong></p>':'')+'</section>';
 };
 const extrasHtml=renderReportExtras(x);
const net=BigInt(x.net),netLabel=net>0n?'Superávit del periodo':net<0n?'Déficit del periodo':'Balance neto del periodo';
 const netClass=net>0n?'positive':net<0n?'negative':'neutral';
 return '<article class="finance-monthly-report" aria-label="Reporte financiero mensual">'+
 '<header class="finance-report-header"><div><span class="finance-report-eyebrow">REPORTE FINANCIERO</span><h3>Resumen de '+esc(period)+'</h3>'+(reportUserName()?'<p class="finance-report-owner">Preparado para: <strong>'+esc(reportUserName())+'</strong></p>':'')+'<p>Moneda del informe: <strong>'+esc(x.currency)+'</strong>. Los importes se muestran en esta moneda y no se combinan con otras.</p></div><div class="finance-report-actions"><span class="finance-report-period">'+esc(x.month)+'</span><button type="button" data-export-finance-pdf>Descargar reporte en PDF</button></div></header>'+
 '<section class="finance-report-summary" aria-label="Resumen del periodo">'+
 '<div class="finance-report-metric income"><span>Ingresos registrados</span><strong>'+esc(money(x.income,x.currency))+'</strong></div>'+
 '<div class="finance-report-metric expense"><span>Gastos registrados</span><strong>'+esc(money(x.expense,x.currency))+'</strong></div>'+
 '<div class="finance-report-metric net '+netClass+'"><span>'+netLabel+'</span><strong>'+esc(money(x.net,x.currency))+'</strong></div></section>'+
 '<div class="finance-report-breakdown">'+categorySection('Ingresos por categoría',x.incomeCategories,'income','No hay ingresos por categoría registrados en este periodo.')+categorySection('Gastos por categoría',x.expenseCategories,'expense','No hay gastos por categoría registrados en este periodo.')+'</div>'+
 extrasHtml+'<section class="finance-report-section finance-card-payments"><div class="finance-report-section-head"><h3>Pagos de tarjetas de crédito</h3><span>'+(x.cardPayments||[]).length+' '+((x.cardPayments||[]).length===1?'pago':'pagos')+'</span></div><ul class="finance-report-list">'+((x.cardPayments||[]).length?x.cardPayments.map((payment,index)=>'<li class="finance-report-row"><span class="finance-report-rank">'+(index+1)+'</span><span class="finance-report-category">'+esc(payment.date)+' · '+esc(payment.cardName)+'<small>'+(payment.reversal?'Reversión · Desde ':'Desde ')+esc(payment.sourceName)+'</small></span><strong class="finance-report-amount">'+esc(money(payment.amount,x.currency))+'</strong></li>').join(''):'<li class="finance-report-empty">No hay pagos de tarjetas registrados en este periodo.</li>')+'</ul></section>'+
 '<section class="finance-report-section finance-debt-payments"><div class="finance-report-section-head"><h3>Pagos de deudas</h3><span>'+(x.debtPayments||[]).length+' '+((x.debtPayments||[]).length===1?'movimiento':'movimientos')+'</span></div><ul class="finance-report-list">'+((x.debtPayments||[]).length?x.debtPayments.map((payment,index)=>'<li class="finance-report-row"><span class="finance-report-rank">'+(index+1)+'</span><span class="finance-report-category">'+esc(payment.date)+' · '+esc(payment.debtName)+(payment.reversal?'<small>Reversión · ':'<small>Cuenta: ')+esc(payment.accountName)+'</small><small>Capital '+esc(money(payment.principalAmount,x.currency))+' · Intereses '+esc(money(payment.interestAmount,x.currency))+'</small></span><strong class="finance-report-amount">'+esc(money(payment.amount,x.currency))+'</strong></li>').join(''):'<li class="finance-report-empty">No hay pagos de deudas registrados en este periodo.</li>')+'</ul></section>'+
 '<section class="finance-report-section finance-debt-balances"><div class="finance-report-section-head"><h3>Deudas pendientes al cierre del mes</h3><span>'+(x.debtBalances||[]).length+' '+((x.debtBalances||[]).length===1?'deuda':'deudas')+'</span></div><ul class="finance-report-list">'+((x.debtBalances||[]).length?x.debtBalances.map((debt,index)=>'<li class="finance-report-row"><span class="finance-report-rank">'+(index+1)+'</span><span class="finance-report-category">'+esc(debt.name)+'<small>Principal '+esc(money(debt.principal,x.currency))+' · Capital pagado '+esc(money(debt.paid,x.currency))+'</small></span><strong class="finance-report-amount">'+esc(money(debt.remaining,x.currency))+'</strong></li>').join(''):'<li class="finance-report-empty">No hay deudas registradas para esta moneda en este periodo.</li>')+'</ul></section>'+
 '<footer class="finance-report-notes"><h4>Cómo interpretar este reporte</h4><ul><li>El neto corresponde a ingresos registrados menos gastos registrados.</li><li>Las transferencias entre tus propias cuentas no se consideran ingresos ni gastos.</li><li>Los ajustes de saldo no se presentan como ingresos o gastos.</li><li>Este informe refleja los datos guardados en la aplicación; revisa que estén completos antes de tomar decisiones.</li></ul><p>Información descriptiva, no una recomendación financiera.</p></footer></article>';
}
function exportMonthlyReportPdf(){
 const report=$('finance-report-details');
 const article=report?.querySelector('.finance-monthly-report');
 if(!article)throw Error('Primero genera un reporte mensual para poder descargarlo.');
 const monthValue=article.querySelector('.finance-report-period')?.textContent?.trim()||month();
 const title='PrimordiasFinanc-reporte-'+monthValue;
 const styles='.finance-report-owner{margin:4px 0;color:#294d64;font-size:12px}.finance-report-extras{margin-top:12px}.finance-report-extras .finance-report-section{margin-bottom:10px}*{box-sizing:border-box}body{margin:0;padding:24px;font:12px Arial,sans-serif;color:#17324b;background:#fff}.finance-monthly-report{max-width:100%;color:#17324b}.finance-report-header{display:flex;justify-content:space-between;gap:14px;align-items:flex-start;padding-bottom:14px;border-bottom:1px solid #d9e4eb}.finance-report-eyebrow{font-size:9px;font-weight:bold;letter-spacing:1.4px;color:#8a692c}.finance-report-header h3{font-size:22px;margin:6px 0;color:#102d4b}.finance-report-header p{font-size:11px;color:#536b7d;line-height:1.5}.finance-report-period{font-weight:bold;color:#145c79}.finance-report-actions{display:none!important}.finance-report-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}.finance-report-metric{padding:12px;border:1px solid #dce6ed;border-radius:8px;background:#f7fafc}.finance-report-metric span{display:block;font-size:10px;color:#526a7d}.finance-report-metric strong{display:block;margin-top:6px;font-size:17px;color:#102d4b;overflow-wrap:anywhere}.finance-report-breakdown{display:grid;grid-template-columns:1fr 1fr;gap:12px}.finance-report-section{padding:12px;border:1px solid #dce6ed;border-radius:8px;break-inside:avoid}.finance-report-section-head{display:flex;justify-content:space-between;gap:8px;margin-bottom:8px}.finance-report-section-head h3{margin:0;font-size:13px;color:#16445e}.finance-report-section-head span{font-size:9px;color:#60778a}.finance-report-list{list-style:none;padding:0;margin:0}.finance-report-row{display:grid;grid-template-columns:20px 1fr auto;gap:6px;padding:7px 0;border-bottom:1px solid #edf1f4}.finance-report-category{overflow-wrap:anywhere}.finance-report-amount{font-weight:bold;text-align:right}.finance-report-empty{padding:8px 0;color:#60778a}.finance-report-subtotal{display:flex;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid #dce6ed;font-size:10px}.finance-report-notes{margin-top:14px;padding:12px;background:#f5f8fa;border-left:3px solid #c39a4b}.finance-report-notes h4{margin:0 0 6px;font-size:11px}.finance-report-notes ul{padding-left:18px;margin:0;font-size:9px;line-height:1.6;color:#526a7d}.finance-report-notes p{font-size:9px;color:#60778a}@page{size:A4;margin:14mm}@media(max-width:600px){.finance-report-summary,.finance-report-breakdown{grid-template-columns:1fr}}';
 const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+styles+'</style></head><body>'+article.outerHTML+'</body></html>';
 if(window.Android&&typeof Android.exportarPdf==='function'){Android.exportarPdf(html,title);status('Preparando el PDF. Elige “Guardar como PDF” en la ventana de impresión.');return;}
 const win=window.open('','_blank');if(!win)throw Error('El navegador bloqueó la vista de impresión.');win.document.open();win.document.write(html);win.document.close();win.focus();setTimeout(()=>win.print(),350);
}
document.addEventListener('click',e=>{const button=e.target.closest('[data-export-finance-pdf]');if(!button)return;try{exportMonthlyReportPdf();}catch(error){status(error.message||'No se pudo preparar el PDF.',true);}});
function restoreBackup(raw){
 raw=MiSueldoStorageAdapter.prepareStorageBackup(raw,{currency:primaryCurrency()||$('finance-onboarding-currency')?.value||'DOP',migrationDate:today()});
 const current=localStorage.getItem(KEY);
 if(current!==null){
  if(!confirm('Ya existe información financiera en este teléfono. Para recuperar esta copia, se reemplazarán los datos actuales por los del archivo. La aplicación verificará el respaldo y conservará los datos actuales si algo falla. ¿Deseas continuar?')){status('Restauración cancelada. Tus datos actuales siguen intactos.',false,true);return false;}
  W.replaceBackup(localStorage,raw,current);
  status('Respaldo recuperado. Los datos actuales fueron reemplazados y la copia se verificó correctamente.');
 }else{
  if(!confirm('El espacio financiero está vacío. ¿Deseas recuperar los datos de esta copia?')){status('Restauración cancelada. No se modificó ningún dato.',false,true);return false;}
  W.restore(localStorage,raw);
  status('Respaldo restaurado y verificado.');
 }
 return true;
}

function submit(form){
 const action=form.dataset.financeAction, f=n=>field(form,n), id=newId();let result;
 switch(action){
 case 'account':{const kind=f('kind');if(!['cash','bank','savings','credit_card'].includes(kind))throw Error('Selecciona dónde guardas tu dinero: cuenta bancaria, ahorros, efectivo o tarjeta.');const currency=f('currency').toUpperCase(),opening=f('opening')?cents(f('opening'),currency,true):0,row={id,name:f('name'),currency,openingBalance:kind==='credit_card'?0:opening,createdAt:date(form),kind};if(kind==='credit_card'){row.openingDebt=opening;row.creditLimit=cents(f('creditLimit'),currency);row.statementClosingDay=Number(f('statementClosingDay'));row.paymentDueDay=Number(f('paymentDueDay'));}result=W.addAccount(localStorage,row);break;}
 case 'rename-account':result=W.renameAccount(localStorage,account(form),f('name'),'audit-'+id,date(form));break;
 case 'transaction':{const accountId=account(form);result=W.postTransaction(localStorage,{id,type:f('type'),accountId,category:f('category'),amount:cents(f('amount'),accountCurrency(accountId)),date:date(form),note:f('note')});break;}
 case 'transfer':{const fromAccountId=account(form,'fromAccountId'),toAccountId=account(form,'toAccountId'),currency=accountCurrency(fromAccountId);if(currency!==accountCurrency(toAccountId))throw Error('Las transferencias internas requieren cuentas de la misma moneda; usa conversión explícita.');result=W.postTransaction(localStorage,{id,type:'transfer',accountId:fromAccountId,toAccountId,amount:cents(f('amount'),currency),date:date(form),note:f('note')});break;}
 case 'adjust':{const accountId=account(form);result=W.adjustBalance(localStorage,accountId,cents(f('target'),accountCurrency(accountId),true),id,date(form),f('reason'));break;}
 case 'reconcile':{const accountId=account(form),currency=accountCurrency(accountId),x=W.recordReconciliation(localStorage,{accountId,reportedBalance:cents(f('reported'),currency,true),date:date(form)},'audit-'+id);status('Conciliación guardada. Diferencia: '+money(x.result.difference,currency)+(x.result.matches?' · Coincide':' · Requiere revisión'),false,!x.result.matches);break;}
 case 'exchange':{const fromAccountId=account(form,'fromAccountId'),toAccountId=account(form,'toAccountId'),fromCurrency=accountCurrency(fromAccountId),toCurrency=accountCurrency(toAccountId),rate=exchangeRateRatio(f('rate'),fromCurrency,toCurrency);result=W.exchange(localStorage,{id,fromAccountId,toAccountId,fromAmount:cents(f('fromAmount'),fromCurrency),toAmount:cents(f('toAmount'),toCurrency),rateNumerator:rate.rateNumerator,rateDenominator:rate.rateDenominator,date:date(form),note:f('note')});break;}
 case 'debt':{const rate=f('annualRate'),count=f('installments'),first=f('firstDueDate'),currency=f('currency').toUpperCase(),debt={id,name:f('name'),currency,principal:cents(f('principal'),currency),createdAt:date(form)};if(rate||count||first){if(!rate||!count||!first)throw Error('Completa interés anual, número de cuotas y primer vencimiento, o deja los tres vacíos.');debt.annualRateBps=percentBps(rate);debt.installments=Number(count);debt.firstDueDate=first;}result=W.createDebt(localStorage,debt);break;}
 case 'debt-update':{const debtId=f('debtId');result=W.updateDebt(localStorage,debtId,cents(f('principal'),debtCurrency(debtId)),'audit-'+id,date(form));break;}
 case 'debt-pay':{const debtId=f('debtId'),currency=debtCurrency(debtId),accountId=account(form);if(accountCurrency(accountId)!==currency)throw Error('Selecciona una cuenta que use la misma moneda que la deuda.');result=W.payDebt(localStorage,debtId,accountId,cents(f('principalAmount'),currency),cents(f('interestAmount')||'0',currency,true),id,date(form));break;}
 case 'goal':{const currency=f('currency').toUpperCase();result=W.createGoal(localStorage,{id,name:f('name'),currency,target:cents(f('target'),currency),createdAt:date(form)});break;}
 case 'goal-update':{const goalId=f('goalId');result=W.updateGoal(localStorage,goalId,cents(f('target'),goalCurrency(goalId)),'audit-'+id,date(form));break;}
 case 'goal-add':{const goalId=f('goalId'),accountId=account(form);if(accountCurrency(accountId)!==goalCurrency(goalId))throw Error('Selecciona una cuenta que use la misma moneda que la meta.');result=W.contribute(localStorage,goalId,accountId,cents(f('amount'),goalCurrency(goalId)),id,date(form));break;}
 case 'goal-withdraw':{const goalId=f('goalId'),accountId=account(form);if(accountCurrency(accountId)!==goalCurrency(goalId))throw Error('Selecciona una cuenta que use la misma moneda que la meta.');result=W.withdrawGoal(localStorage,goalId,accountId,cents(f('amount'),goalCurrency(goalId)),id,date(form));break;}
 case 'budget':{const currency=f('currency').toUpperCase();result=W.setBudget(localStorage,{id,category:f('category'),month:f('month')||month(),currency,limit:cents(f('limit'),currency)},'audit-'+id,date(form));break;}
 case 'recurrence':{const accountId=account(form),frequency=f('frequency')||'monthly',rule={id,type:f('type'),accountId,category:f('category'),amount:cents(f('amount'),accountCurrency(accountId)),startDate:date(form),name:f('name'),frequency};const interval=f('interval');if(frequency==='custom'||frequency==='daily'||frequency==='weekly'||frequency==='monthly')rule.interval=interval?Number(interval):1;if(frequency==='custom')rule.unit=f('unit')||'day';if(f('day'))rule.day=Number(f('day'));result=W.addRecurrence(localStorage,rule,'audit-'+id,date(form));break;}
 case 'budget-remove':result=W.removeBudget(localStorage,f('category'),f('month')||month(),'audit-'+id,date(form),f('currency').toUpperCase());break;
 case 'recurrence-remove':result=W.removeRecurrence(localStorage,f('ruleId'),'audit-'+id,date(form));break;
 case 'reverse':result=W.reverse(localStorage,f('transactionId'),id,date(form),f('note')||'Reversión solicitada desde la interfaz');break;
 case 'recurrence-run':{const x=W.generateRecurring(localStorage,f('month')||month());status(x.created+' movimiento(s) recurrente(s) registrado(s).');break;}
 case 'month-close':{
 const m=f('month')||month(),currency=f('currency').toUpperCase(),preview=W.prepareMonthlyClose(localStorage,m,currency),r=preview.reconciliationStatus||{accounts:[],notChecked:0,needsReview:0};
 const accountLines=preview.accounts.map(a=>a.name+': '+money(a.currentBalance,currency)).join('\n')||'Sin cuentas en esta moneda.';
 const budgetLines=preview.budgets.map(b=>b.category+': '+money(b.spent,currency)+' / '+money(b.limit,currency)).join('\n')||'Sin presupuestos.';
 const debtLines=preview.debts.map(d=>d.name+': pendiente '+money(d.remaining,currency)).join('\n')||'Sin deudas.';
 const goalLines=preview.goals.map(g=>g.name+': '+money(g.saved,currency)+' / '+money(g.target,currency)).join('\n')||'Sin metas de ahorro.';
 const cardLines=preview.cardStatements.map(x=>{const a=preview.accounts.find(v=>v.id===x.accountId);return (a?a.name:x.accountId)+': saldo del corte '+money(x.closingBalance,currency)+' · vence '+x.paymentDueDate;}).join('\n')||'Sin tarjetas de crédito.';
 const reconciliationLines=r.accounts.map(a=>a.name+': '+(a.status==='not_checked'?'sin conciliación registrada':a.status==='needs_review'?'requiere revisión':'revisada')+'; confirmados '+a.confirmed+', pendientes '+a.pending+', ignorados '+a.ignored+', sin correspondencia '+a.unmatchedLedger+a.unmatchedBank).join('\n')||'No hay cuentas bancarias en esta moneda.';
 const warnings=[...(preview.historicalWarnings||[])];if(r.notChecked)warnings.push(r.notChecked+' cuenta(s) bancaria(s) sin conciliación comprobada.');if(r.needsReview)warnings.push(r.needsReview+' cuenta(s) bancaria(s) con elementos pendientes, ignorados o sin correspondencia.');if(preview.report.net<0)warnings.push('El resultado neto del mes es negativo.');
  const prompt='RESUMEN PARA CIERRE · '+m+' · '+currency+'\n'+
  'Ingresos: '+money(preview.report.income,currency)+'\n'+
  'Gastos: '+money(preview.report.expense,currency)+'\n'+
  'Neto: '+money(preview.report.net,currency)+'\n\n'+
  'SALDOS POR CUENTA\n'+accountLines+'\n\n'+
  'PRESUPUESTOS (gastado / límite)\n'+budgetLines+'\n\n'+
  'DEUDAS PENDIENTES\n'+debtLines+'\n\n'+
  'METAS DE AHORRO\n'+goalLines+'\n\n'+
  'TARJETAS\n'+cardLines+'\n\n'+
  'CONCILIACIÓN BANCARIA\n'+reconciliationLines+'\n\n'+
  'ADVERTENCIAS\n'+(warnings.join('\n')||'No se detectaron alertas de conciliación con los datos disponibles.')+'\n\n'+
  '¿Confirmas el cierre? El periodo quedará bloqueado y la reapertura exigirá motivo y auditoría.';
 if(!confirm(prompt))return;
 result=W.closeMonth(localStorage,m,currency,'month-close-'+m+'-'+currency+'-'+id,date(form));status('Cierre mensual guardado con snapshot auditado.');break;
 }
 case 'month-reopen':{result=W.reopenMonth(localStorage,f('closeId'),f('reason'),'audit-'+id,date(form));status('Periodo reabierto con motivo y auditoría.');break;}
 case 'report':{const m=f('month')||month(),currency=f('currency').toUpperCase(),x=W.reportByCategory(localStorage,m,currency);x.extras=reportExtras(m,currency);$('finance-report-details').innerHTML=renderMonthlyReport(x);status('Reporte mensual generado con importes separados por moneda y categorías.');break;}
 case 'csv':{const s=W.getState(localStorage),m=f('month')||month(),rows=[['Fecha','Tipo','Cuenta_origen','Cuenta_destino','Deuda','Categoría','Importe_unidades_menores','Capital_unidades_menores','Intereses_unidades_menores','Importe_destino_unidades_menores','Moneda_ISO_4217','Nota']];for(const t of s.transactions.filter(x=>x.date.startsWith(m))){const a=s.accounts.find(x=>x.id===t.accountId),to=s.accounts.find(x=>x.id===t.toAccountId),debt=s.debts.find(x=>x.id===t.debtId);rows.push([t.date,t.type,a?a.name:t.accountId,to?to.name:(t.toAccountId||''),debt?debt.name:(t.debtId||''),t.category||t.type,String(t.amount),t.principalAmount===undefined?'':String(t.principalAmount),t.interestAmount===undefined?'':String(t.interestAmount),t.toAmount===undefined?'':String(t.toAmount),a?a.currency:'',t.note||'']);}
 for(const d of s.debts.filter(x=>x.createdAt?.startsWith(m))){rows.push([d.createdAt,'debt_created','','',d.name,'Capital inicial',String(d.principal),'','','',d.currency||'','Deuda creada']);}
 for(const currency of [...new Set(s.accounts.map(a=>a.currency))]){const report=W.reportByCategory(localStorage,m,currency);for(const d of report.debtBalances||[]){rows.push([m+'-01','debt_balance','','',d.name,'Saldo pendiente al cierre',String(d.remaining),'','','',currency,'Principal '+d.principal+'; capital pagado '+d.paid]);}}
  const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
if(window.Android&&Android.guardarCsv){Android.guardarCsv(csv,'PrimordiasFinanc-movimientos-'+m+'.csv');status('Elige dónde guardar el archivo CSV.');}else{const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='PrimordiasFinanc-movimientos-'+m+'.csv';a.click();URL.revokeObjectURL(url);status('Archivo CSV descargado.');}break;}
 case 'backup':{const raw=W.exportBackup(localStorage),filename='PrimordiasFinanc-respaldo-'+today()+'.json';$('finance-backup-text').value=raw;if(window.Android&&typeof Android.guardarRespaldo==='function'){Android.guardarRespaldo(raw,filename);status('Copia preparada. Elige dónde guardar el archivo y consérvalo fuera del teléfono.');}else{const blob=new Blob([raw],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Copia descargada. Guárdala en un lugar seguro fuera de esta aplicación.');}break;}
 case 'restore':{const raw=f('backup');restoreBackup(raw);break;}
 case 'replace':{const raw=MiSueldoStorageAdapter.prepareStorageBackup(f('backup'),{currency:primaryCurrency()||'DOP',migrationDate:today()});if(!confirm('ATENCIÓN: esto reemplazará el espacio financiero actual con el respaldo. Se verificará el estado actual y habrá rollback si falla. ¿Confirmas?'))return;W.replaceBackup(localStorage,raw,localStorage.getItem(KEY));status('Respaldo reemplazado y verificado; se conservó el historial contenido en el respaldo.');break;}
 default:throw Error('Operación desconocida.');
 }
 if(result!==undefined){let message='Operación guardada y verificada.';if(action==='transfer'){const state=W.getState(localStorage),from=state.accounts.find(a=>a.id===f('fromAccountId')),to=state.accounts.find(a=>a.id===f('toAccountId'));if(from&&to){const amount=money(cents(f('amount'),from.currency),from.currency);message=isCashAccount(from)&&!isCashAccount(to)?'Depósito realizado correctamente: '+amount+' desde '+from.name+' hacia '+to.name+'.':!isCashAccount(from)&&isCashAccount(to)?'Retiro realizado correctamente: '+amount+' desde '+from.name+' hacia Efectivo ('+to.name+').':'Transferencia realizada correctamente: '+amount+' desde '+from.name+' hacia '+to.name+'.';}}else if(action==='goal-withdraw')message='Retiro de la meta registrado correctamente. El saldo fue enviado a la cuenta seleccionada.';status(message);}refresh();
}
$('finance-onboarding-restore').addEventListener('click',()=>{$('finance-onboarding-backup-file').click();});
$('finance-onboarding-backup-file').addEventListener('change',async e=>{
 const input=e.currentTarget,file=input.files?.[0];if(!file){status('No se seleccionó ningún respaldo. No se modificaron tus datos.',false,true);input.value='';return;}
 try{
  // En Android SAF/WebView algunos proveedores informan size=0 aunque el
  // documento sí tenga contenido. El tamaño no es prueba de archivo vacío:
  // primero leemos el contenido y validamos el texto real.
  if(file.size>10*1024*1024)throw Error('El archivo supera el tamaño permitido para una copia.');
  const raw=await readSelectedFile(file);
  if(typeof raw!=='string'||!raw.trim())throw Error('El archivo de respaldo está vacío. Selecciona una copia válida.');
  // El respaldo validado es una copia completa e independiente. No bloquear su
  // recuperación por la presencia de la base heredada: esta se conserva intacta
  // y la restauración escribe únicamente STORAGE_KEY con rollback verificado.
  if(restoreBackup(raw)){refresh();window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
 }catch(error){status(error.message||'No se pudo recuperar la copia. No se modificó ningún dato.',true);}
 finally{input.value='';}
});
$('finance-activate').addEventListener('click',()=>{
 try{
 const legacy=JSON.parse(localStorage.getItem('db')||'{"movs":[],"fijos":[],"pres":{}}');
 const selectedCurrency=$('finance-onboarding-currency').value;if(!C.valid(selectedCurrency))throw Error('Selecciona primero tu moneda principal.');const userName=$('finance-user-display-name').value.trim();if(!userName)throw Error('Escribe tu nombre para continuar.');const preview=MiSueldoStorageAdapter.previewLegacyMigration(legacy,{currency:selectedCurrency,migrationDate:today()});
 const summary=preview.summary,hasLegacyData=Number(summary.transactions||0)+Number(summary.recurrences||0)+Number(summary.preservedBudgets||0)>0;
 if(hasLegacyData&&!confirm('Encontramos información de tu versión anterior. Sus importes históricos se conservarán en DOP, sin convertirlos. Tu moneda principal elegida se guardará por separado. Se copiarán los datos sin borrar el registro original. ¿Quieres continuar?'))return;
 W.activate(localStorage,preview.envelope);saveReportUserName(userName);savePrimaryCurrency(selectedCurrency);status(hasLegacyData?'Tus datos anteriores se conservaron y se copiaron al nuevo espacio.':'Tu espacio está listo. Vamos a crear tu primera cuenta.');refresh();
 }catch(e){status(e.message,true);}
});
$('finance-primary-currency-form').addEventListener('submit',e=>{e.preventDefault();try{const code=$('finance-primary-currency').value;savePrimaryCurrency(code);status('Moneda principal actualizada. No se convirtieron saldos ni se modificaron movimientos históricos.');}catch(err){status(err.message,true);}});
$('finance-onboarding-currency-search').addEventListener('input',e=>{const select=$('finance-onboarding-currency'),current=select.value,rows=C.search(e.target.value,'es');select.innerHTML='<option value="">Selecciona tu moneda principal</option>'+rows.map(x=>'<option value="'+x.code+'">'+esc(x.name)+' ('+esc(C.symbol(x.code))+' · '+x.code+')</option>').join('');if(rows.some(x=>x.code===current))select.value=current;});
populateCurrencySelects();
$('finance-user-display-name-form').addEventListener('submit',e=>{e.preventDefault();saveReportUserName($('finance-user-display-name').value);});
 $('finance-user-display-name-settings-form').addEventListener('submit',e=>{e.preventDefault();saveReportUserName($('finance-user-display-name-settings').value);refresh();});
document.addEventListener('submit',e=>{const form=e.target.closest('form[data-finance-action]');if(!form)return;e.preventDefault();try{const action=form.dataset.financeAction,firstRunBefore=!W.getState(localStorage).transactions.length;submit(form);form.reset();form.querySelectorAll('[data-currency-options]').forEach(el=>{if(primaryCurrency())el.value=primaryCurrency();});syncAccountKind();refresh();if(firstRunBefore&&action==='account')openFirstStep('transaction');else if(firstRunBefore&&action==='transaction'){const nav=$('finance-nav');if(nav){nav.hidden=false;nav.querySelector('[data-finance-tab="overview"]')?.click();}window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}}catch(err){status(err.message||'No se pudo completar la operación.',true);}});
$('finance-backup-create').addEventListener('click',()=>document.querySelector('form[data-finance-action="backup"]')?.requestSubmit());
 $('finance-backup-copy').addEventListener('click',()=>{const el=$('finance-backup-text');el.select();try{const copied=document.execCommand('copy');if(copied)status('Copia copiada. Consérvala fuera del teléfono.');else status('No se pudo copiar automáticamente. Selecciona el texto y cópialo manualmente.',false,true);}catch(e){status('Selecciona el texto y cópialo manualmente.',false,true);}});
 let backupImportMode='restore';const backupFile=$('finance-backup-file');
 $('finance-backup-restore-file').addEventListener('click',()=>{backupImportMode='restore';backupFile.click();});
 $('finance-backup-replace-file').addEventListener('click',()=>{backupImportMode='replace';backupFile.click();});
 backupFile.addEventListener('change',async()=>{const file=backupFile.files?.[0];if(!file){status('No se seleccionó ningún respaldo. No se modificaron tus datos.',false,true);backupFile.value='';return;}try{if(file.size>10*1024*1024)throw Error('El archivo supera el tamaño permitido para una copia.');let raw=await readSelectedFile(file);if(typeof raw!=='string'||!raw.trim())throw Error('El archivo de respaldo está vacío. Selecciona una copia válida.');if(backupImportMode==='restore'){if(!restoreBackup(raw))return;}else{raw=MiSueldoStorageAdapter.prepareStorageBackup(raw,{currency:primaryCurrency()||'DOP',migrationDate:today()});if(!confirm('Esta opción reemplaza los datos financieros actuales por los de una copia. El archivo se validará antes de aplicar los cambios. ¿Reemplazar?'))return;W.replaceBackup(localStorage,raw,localStorage.getItem(KEY));status('Datos reemplazados y verificados desde la copia seleccionada.');}refresh();}catch(error){status(error.message||'No se pudo recuperar la copia. No se confirmó ningún cambio.',true);}finally{backupFile.value='';}});
$('finance-bank-import').addEventListener('submit',async e=>{e.preventDefault();try{const form=e.currentTarget,file=form.elements.namedItem('statementFile').files[0];if(!file)throw Error('Selecciona el extracto CSV.');const accountId=form.elements.namedItem('accountId').value;if(!accountId)throw Error('Selecciona la cuenta bancaria.');if(file.size>10*1024*1024)throw Error('El extracto supera el límite de 10 MB. Divide el archivo por periodos.');const textContent=await readSelectedFile(file);const movements=parseBankCsv(textContent,accountId);const statement={accountId,date:form.elements.namedItem('statementDate').value||today(),movements};const result=W.matchBankStatement(localStorage,statement);pendingBankStatement=statement;$('finance-bank-match-results').innerHTML='<div class="i"><b>'+esc(result.currency)+' · '+esc(result.accountId)+' · '+esc(result.statementDate)+'</b><p>Exactas: '+result.summary.exact+' · Probables: '+result.summary.probable+' · Duplicadas: '+result.summary.duplicates+' · Sin registrar: '+result.summary.unmatchedBank+' · En MiSueldo sin extracto: '+result.summary.unmatchedLedger+'</p></div>'+result.results.map(x=>'<div class="i">'+esc(x.statementId)+' · '+esc(bankStatusLabel(x.status))+' · '+esc(x.reason)+(x.candidates.length?' · Posible: '+x.candidates.map(y=>esc(y.id)).join(', '):'')+'</div>').join('')+result.unmatchedLedger.map(x=>'<div class="i">En MiSueldo sin extracto · '+esc(x.transactionId)+' · '+esc(x.date)+' · '+money(x.amount,result.currency)+'</div>').join('')+'<form id="finance-bank-confirm"><h3>Revisar y confirmar</h3>'+result.results.map(x=>'<label>'+esc(x.statementId)+' · '+esc(bankStatusLabel(x.status))+' · '+esc(x.reason)+'</label><select data-bank-decision="'+esc(x.statementId)+'">'+(x.status==='exact'?'<option value="confirm:'+esc(x.candidates[0].id)+'">Confirmar coincidencia exacta: '+esc(x.candidates[0].id)+'</option><option value="pending">Dejar pendiente</option>':x.status==='probable'?'<option value="pending">Requiere selección manual</option>'+x.candidates.map(y=>'<option value="confirm:'+esc(y.id)+'">Confirmar con '+esc(y.id)+'</option>').join('')+'<option value="ignore">Omitir</option>':'<option value="pending">Dejar pendiente</option><option value="ignore">Omitir</option>')+'</select>').join('')+'<button type="submit">Confirmar y guardar conciliación</button></form>';renderBankHistory(accountId);status(result.requiresReview?'Conciliación analizada. Revisa y confirma las coincidencias probables y diferencias. No se modificaron movimientos ni saldos.':'Conciliación analizada: coincidencias exactas. No se modificaron movimientos ni saldos.',false,result.requiresReview);}catch(err){status(err.message||'No se pudo analizar el extracto.',true);}});

function bankStatusLabel(value){return ({exact:'Coincidencia exacta',probable:'Coincidencia posible · revisar',duplicate:'Repetido en el archivo',unmatched_bank:'Sin movimiento registrado',pending:'Pendiente de revisar',confirmed:'Confirmado',ignored:'Omitido'})[value]||'Requiere revisión';}

function renderBankHistory(accountId){
 const host=$('finance-bank-history');if(!host||!active())return;
 try{const rows=W.bankStatementHistory(localStorage,accountId);host.innerHTML=rows.length?'<h3>Historial de conciliaciones</h3>'+rows.map(r=>'<div class="i"><span>'+esc(r.statementDate)+' · '+esc(r.currency)+' · Confirmadas: '+r.confirmed.length+' · Pendientes: '+r.pending.length+' · Omitidas: '+r.ignored.length+' · Sin correspondencia: '+r.unmatchedLedger.length+'</span><small>'+esc(r.id)+'</small></div>').join(''):'<p>Aún no hay conciliaciones de extractos registradas para esta cuenta.</p>';}catch(e){host.textContent=e.message;}
}
document.addEventListener('submit',e=>{
 const form=e.target;if(form.id!=='finance-bank-confirm')return;e.preventDefault();
 try{if(!pendingBankStatement)throw Error('Vuelve a analizar el extracto antes de confirmarlo.');
  const decisions=[...form.querySelectorAll('[data-bank-decision]')].map(el=>{const v=el.value;if(v.startsWith('confirm:'))return {statementId:el.dataset.bankDecision,action:'confirm',transactionId:v.slice(8)};return {statementId:el.dataset.bankDecision,action:v};});
  const saved=W.recordBankStatementReconciliation(localStorage,pendingBankStatement,decisions,'bank-statement-'+newId());
  const accountId=pendingBankStatement.accountId;pendingBankStatement=null;
  $('finance-bank-match-results').innerHTML='<p>Conciliación guardada. Confirmadas: '+saved.record.confirmed.length+' · Pendientes: '+saved.record.pending.length+' · Omitidas: '+saved.record.ignored.length+'. Los saldos y movimientos no fueron modificados.</p>';
  renderBankHistory(accountId);status('Conciliación registrada en el historial auditado de la cuenta.');
 }catch(err){status(err.message||'No se pudo registrar la conciliación.',true);}
});

$('finance-getting-started').addEventListener('click',e=>{const button=e.target.closest('[data-start-target]');if(button)openFirstStep(button.dataset.startTarget);});
document.querySelector('.finance-quick-actions').addEventListener('click',e=>{const button=e.target.closest('[data-quick-action]');if(button)openQuickAction(button.dataset.quickAction);});




setupAccountForm();
setupFinanceNavigation();
refresh();
$('finance-tx-search').addEventListener('input',refresh);$('finance-tx-month').addEventListener('change',refresh);$('finance-card-month').addEventListener('change',refresh);$('finance-dashboard-month').addEventListener('change',refresh);$('finance-budget-month').addEventListener('change',refresh);document.querySelectorAll('[data-bank-account-options]').forEach(el=>el.addEventListener('change',()=>renderBankHistory(el.value)));const initialBank=$('finance-bank-import').elements.namedItem('accountId');const statementDate=$('finance-bank-import').elements.namedItem('statementDate');if(statementDate&&!statementDate.value)statementDate.value=today();if(initialBank&&initialBank.value)renderBankHistory(initialBank.value);
})();
