/* Interpretación local de frases para preparar movimientos; nunca guarda datos. */
(function(root){
'use strict';
const C=root.MiSueldoCurrencyCatalog;
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const currencies=[
 ['dop',['dop','peso dominicano','pesos dominicanos','rd$']],
 ['usd',['usd','dolar','dolares','dollar','dollars']],
 ['eur',['eur','euro','euros']],
 ['mxn',['mxn','peso mexicano','pesos mexicanos']],
 ['cop',['cop','peso colombiano','pesos colombianos']],
 ['ars',['ars','peso argentino','pesos argentinos']]
];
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
 if(!s) return {ok:false,reason:'empty'};
 if(/\b(cancelar|cancela|olvidalo|olvidalo|anular)\b/.test(s))return {ok:false,cancel:true,reason:'cancelled'};
 const amountMatch=s.match(/(?:^|\s)(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)(?=\s|$)/);
 if(!amountMatch)return {ok:false,reason:'amount_missing',message:'¿Qué importe quieres registrar?'};
 let amount=amountMatch[1];
 if(amount.includes(',')&&amount.includes('.'))amount=amount.lastIndexOf(',')>amount.lastIndexOf('.')?amount.replace(/\./g,'').replace(',','.'):amount.replace(/,/g,'');
 else if((amount.match(/[.,]/g)||[]).length>1)amount=amount.replace(/[.,]/g,'');
 else amount=amount.replace(',','.');
 if(!/^\d+(?:\.\d{1,3})?$/.test(amount)||Number(amount)<=0)return {ok:false,reason:'amount_invalid'};
 const isIncome=/\b(recibi|recibi dinero|ingreso|cobre|cobro|me pagaron|gane|ganancia)\b/.test(s);
 const isExpense=/\b(gaste|gasto|pague|pago|compre|compra|registre|registrar|anota|anotar)\b/.test(s);
 if(isIncome===isExpense)return {ok:false,reason:'type_ambiguous',message:'¿Es un ingreso o un gasto?'};
 let currency=null;
 for(const [code,aliases] of currencies){if(aliases.some(a=>s.includes(normalize(a)))){if(currency&&currency!==code)return {ok:false,reason:'currency_ambiguous'};currency=code.toUpperCase();}}
 if(!currency)currency=options&&options.primaryCurrency&&C&&C.valid(options.primaryCurrency)?options.primaryCurrency:null;
 if(!currency)return {ok:false,reason:'currency_missing',message:'¿En qué moneda fue el movimiento?'};
 const category=categories.find(([,words])=>words.some(w=>new RegExp('\\b'+normalize(w)+'\\b').test(s)));
 const description=raw.replace(amountMatch[0], ' ').replace(/\b(registra|registrar|anota|anotar|gaste|gasto|recibi|recibí|dinero|pague|pagué|pago|compre|compré|compra|ingreso|cobre|cobro|me pagaron|hoy|ayer)\b/ig,' ').replace(/\s+/g,' ').trim();
 return {ok:true,draft:{type:isIncome?'income':'expense',amount,currency,category:category?category[0]:'',description,date:/\bayer\b/.test(s)?'yesterday':'today',accountId:null},needs:category?['accountId']:['category','accountId']};
}
root.MiSueldoVoiceCommand={parse};
})(typeof window!=='undefined'?window:globalThis);
