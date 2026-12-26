/* Interpretación local de frases para preparar movimientos; nunca guarda datos. */
(function(root){
'use strict';
const C=root.MiSueldoCurrencyCatalog;
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const ACCOUNT_STOP_WORDS=new Set(['cuenta','desde','hacia','depositara','depositar','deposito','de','la','el','mi','mis','a','en','para']);
const accountWords=value=>new Set(normalize(value).split(/[^a-z0-9]+/).filter(word=>word.length>2&&!ACCOUNT_STOP_WORDS.has(word)));
function rankAccountMatches(accounts,hint){
 const wanted=accountWords(hint);
 if(!Array.isArray(accounts)||wanted.size===0)return [];
 const scored=accounts.map(account=>{
  const name=accountWords(account&&account.name);
  let score=0;
  for(const word of name)if(wanted.has(word))score++;
  return {account,score};
 }).filter(item=>item.score>0);
 if(!scored.length)return [];
 const highest=Math.max(...scored.map(item=>item.score));
 return scored.filter(item=>item.score===highest).map(item=>item.account);
}
const categories=[
 ['Transporte',['pasaje','transporte','taxi','autobus','bus','metro','gasolina','combustible']],
 ['Alimentación',['comida','almuerzo','desayuno','cena','supermercado','alimentos','merienda']],
 ['Vivienda',['alquiler','renta','electricidad','luz','agua','internet']],
 ['Educación',['colegiatura','universidad','escuela','libros']],
 ['Salud',['medicina','farmacia','consulta','hospital']],
 ['Sueldo',['sueldo','salario','nomina']],
 ['Trabajo independiente',['trabajo','servicio','cliente','proyecto']]
];
function parse(text,options){
 const raw=String(text||'').trim(),s=normalize(raw);
 if(!s)return {ok:false,reason:'empty'};
 if(/\b(cancelar|cancela|olvidalo|anular)\b/.test(s))return {ok:false,cancel:true,reason:'cancelled'};
 const amountMatches=[...s.matchAll(/(?:^|\s)(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)(?=\s|$|[,;.!?])/g)];
 if(!amountMatches.length)return {ok:false,reason:'amount_missing',message:'¿Qué importe quieres registrar?'};
 if(amountMatches.length>1)return {ok:false,reason:'amount_ambiguous',message:'Dime un solo importe por movimiento para evitar registrar una cantidad equivocada.'};
 const currency=options&&options.primaryCurrency&&C&&C.valid(options.primaryCurrency)?options.primaryCurrency:null;
 let amount=amountMatches[0][1];
 if(amount.includes(',')&&amount.includes('.'))amount=amount.lastIndexOf(',')>amount.lastIndexOf('.')?amount.replace(/\./g,'').replace(',','.'):amount.replace(/,/g,'');
 else if((amount.match(/[.,]/g)||[]).length>1)amount=amount.replace(/[.,]/g,'');
 else if(/[.,]\d{3}$/.test(amount)&&(!currency||C.digits(currency)!==3))amount=amount.replace(/[.,]/g,'');
 else amount=amount.replace(',','.');
 if(!/^\d+(?:\.\d{1,3})?$/.test(amount))return {ok:false,reason:'amount_invalid',message:'El importe no tiene un formato válido.'};
 const amountParts=amount.split('.'),whole=amountParts[0].replace(/^0+(?=\d)/,''),fraction=amountParts[1]||'';
 if(BigInt(whole||'0')===0n&&BigInt(fraction||'0')===0n)return {ok:false,reason:'amount_invalid',message:'El importe debe ser mayor que cero.'};
 const cardPaymentIntent=/\b(pagar|pague|pago|realizar|hacer|efectuar)\b.*\btarjetas?\b.*\bcredito\b|\btarjetas?\b.*\bcredito\b.*\b(pagar|pague|pago)\b/.test(s);
 const depositIntent=/\b(deposito|deposite|depositar|depositara|deposita)\b/.test(s);
 const withdrawalIntent=/\b(retirar|retira|retire|retiro|retirada|sacar|saca|saque|extraccion|extraer)\b/.test(s);
 const transferIntent=/\b(transferencia|transferi|transferir|transfiere|pase|movi|mover|muevo|mueve|moviendo|movido)\b/.test(s);
 const movementIntent=cardPaymentIntent||depositIntent||withdrawalIntent||transferIntent||/\b(ahorre|ahorrar)\b/.test(s);
 const savingsTarget=/\b(ahorro|ahorros|ahorrar|cuenta de ahorro)\b/.test(s);
 const category=categories.find(([,words])=>words.some(w=>new RegExp('\\b'+normalize(w)+'\\b').test(s)));
 const explicitIncome=/\b(recibi|ingreso|cobre|cobro|me pagaron|gane|ganancia)\b/.test(s);
 const explicitExpense=/\b(gaste|gasto|pague|pago|compre|compra)\b/.test(s);
 const genericRegistration=/\b(registra|registrar|anota|anotar)\b/.test(s);
 let type=movementIntent?'transfer':explicitIncome&&!explicitExpense?'income':explicitExpense&&!explicitIncome?'expense':null;
 if(!type&&explicitIncome===explicitExpense&&genericRegistration&&category)type=category[0]==='Sueldo'||category[0]==='Trabajo independiente'?'income':'expense';
 if(!type)return {ok:false,reason:'type_ambiguous',message:'¿Es un ingreso o un gasto? Para mover dinero entre cuentas, di transferencia, depósito, retiro o pago de tarjeta de crédito.'};
 // La voz nunca decide la moneda: se usa exclusivamente la moneda principal elegida en el onboarding.
 if(!currency)return {ok:false,reason:'currency_missing',message:'Primero selecciona tu moneda principal en la configuración inicial.'};
 try{C.toMinorUnits(amount,currency);}catch(error){return {ok:false,reason:'amount_invalid',message:error.message||'El importe no es válido para la moneda principal.'};}
 if(type==='transfer'){
  const operation=cardPaymentIntent?'card_payment':withdrawalIntent?'withdraw':depositIntent?'deposit':'transfer';
  const description=s.replace(amountMatches[0][0],' ').replace(/\b(deposito|deposite|depositar|depositara|deposita|retirar|retira|retire|retiro|retirada|sacar|saca|saque|extraccion|extraer|transferencia|transferi|transferir|transfiere|pase|movi|mover|muevo|mueve|moviendo|movido|ahorre|ahorrar|dinero|a|al|la|mi|mis|el|en|de|cuenta|banco|bancaria|bancario|hoy|ayer|pesos?|peso|dolares?|dollars?|euros?|yenes?|jpy|usd|dop|eur|mxn|cop|ars|ahorro|ahorros)\b/g,' ').replace(/\s+/g,' ').trim();
  const routeText=s.replace(amountMatches[0][0],' ').replace(/\b(pesos?|dolares?|dollars?|euros?|yenes?|jpy|usd|dop|eur|mxn|cop|ars|deposito|deposite|depositar|depositara|deposita|retirar|retira|retire|retiro|retirada|sacar|saca|saque|extraccion|extraer|transferencia|transferi|transferir|transfiere|pase|movi|mover|muevo|mueve|moviendo|movido|dinero|hoy|ayer)\b/g,' ').replace(/\s+/g,' ').trim();
  const direction=routeText.match(/\b(?:de|desde)\s+(.+?)\s+(?:a|hacia|para)\s+(?:mi\s+)?(?:la\s+)?(?:cuenta\s+)?(.+)$/);
  const destinationOnly=routeText.match(/\b(?:a|hacia|en)\s+(?:mi\s+)?(?:la\s+)?(?:cuenta\s+)?(.+)$/);
  const cleanHint=value=>String(value||'').replace(/\b(la|el|mi|mis|cuenta|de|desde|hacia|a|en)\b/g,' ').replace(/\s+/g,' ').trim();
  const sourceHint=direction?cleanHint(direction[1]):'';
  const destinationHint=direction?cleanHint(direction[2]):cleanHint(destinationOnly&&destinationOnly[1]);
  return {ok:true,draft:{type,operation,amount,currency,category:'',description,sourceHint,destinationHint,date:/\bayer\b/.test(s)?'yesterday':'today',accountId:null,toAccountId:null,transferTarget:savingsTarget?'savings':null},needs:['fromAccountId','toAccountId']};
 }
 const description=s.replace(amountMatches[0][0],' ').replace(/\b(registra|registrar|anota|anotar|gaste|gasto|recibi|dinero|pague|pago|compre|compra|ingreso|cobre|cobro|me pagaron|hoy|ayer|en|de|pesos?|dolares?|dollars?|euros?|yenes?|jpy|usd|dop|eur|mxn|cop|ars)\b/g,' ').replace(/\b[a-z]{3}\b/g,token=>C&&C.valid(token.toUpperCase())?' ':token).replace(/\s+/g,' ').trim();
 return {ok:true,draft:{type,amount,currency,category:category?category[0]:'',description,date:/\bayer\b/.test(s)?'yesterday':'today',accountId:null},needs:category?['accountId']:['category','accountId']};
}
root.MiSueldoVoiceCommand={parse,rankAccountMatches};
})(typeof window!=='undefined'?window:globalThis);
