/* Interpretación local de frases para preparar movimientos; nunca guarda datos. */
(function(root){
'use strict';
const C=root.MiSueldoCurrencyCatalog;
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
const currencies=[
 ['DOP',['dop','peso dominicano','pesos dominicanos','rd$']],
 ['USD',['usd','dolar','dolares','dollar','dollars']],
 ['EUR',['eur','euro','euros']],
 ['MXN',['mxn','peso mexicano','pesos mexicanos']],
 ['COP',['cop','peso colombiano','pesos colombianos']],
 ['ARS',['ars','peso argentino','pesos argentinos']]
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
 if(!s)return {ok:false,reason:'empty'};
 if(/\b(cancelar|cancela|olvidalo|anular)\b/.test(s))return {ok:false,cancel:true,reason:'cancelled'};
 const amountMatch=s.match(/(?:^|\s)(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,3})?|\d+(?:[.,]\d{1,3})?)(?=\s|$)/);
 if(!amountMatch)return {ok:false,reason:'amount_missing',message:'¿Qué importe quieres registrar?'};
 let amount=amountMatch[1];
 if(amount.includes(',')&&amount.includes('.'))amount=amount.lastIndexOf(',')>amount.lastIndexOf('.')?amount.replace(/\./g,'').replace(',','.'):amount.replace(/,/g,'');
 else if((amount.match(/[.,]/g)||[]).length>1)amount=amount.replace(/[.,]/g,'');
 else if(/[.,]\d{3}$/.test(amount))amount=amount.replace(/[.,]/g,'');
 else amount=amount.replace(',','.');
 if(!/^\d+(?:\.\d{1,3})?$/.test(amount)||Number(amount)<=0)return {ok:false,reason:'amount_invalid'};
 const category=categories.find(([,words])=>words.some(w=>new RegExp('\\b'+normalize(w)+'\\b').test(s)));
 const explicitIncome=/\b(recibi|ingreso|cobre|cobro|me pagaron|gane|ganancia)\b/.test(s);
 const explicitExpense=/\b(gaste|gasto|pague|pago|compre|compra)\b/.test(s);
 const genericRegistration=/\b(registra|registrar|anota|anotar)\b/.test(s);
 let type=explicitIncome&&!explicitExpense?'income':explicitExpense&&!explicitIncome?'expense':null;
 if(!type&&explicitIncome===explicitExpense&&genericRegistration&&category)type=category[0]==='Sueldo'||category[0]==='Trabajo independiente'?'income':'expense';
 if(!type)return {ok:false,reason:'type_ambiguous',message:'¿Es un ingreso o un gasto?'};
 let currency=null;
 for(const [code,aliases] of currencies){if(aliases.some(a=>s.includes(normalize(a)))){if(currency&&currency!==code)return {ok:false,reason:'currency_ambiguous'};currency=code;}}
 // También admite cualquier código ISO 4217 pronunciado o dictado en mayúsculas.
 for(const match of raw.matchAll(/\b([a-z]{3})\b/gi)){const code=match[1].toUpperCase();if(C&&C.valid(code)){if(currency&&currency!==code)return {ok:false,reason:'currency_ambiguous'};currency=code;}}
 if(!currency&&/\b(peso|pesos)\b/.test(s))return {ok:false,reason:'currency_ambiguous',message:'¿De qué país son los pesos? Indica la moneda para evitar registrar el movimiento en una moneda equivocada.'};
 if(!currency)currency=options&&options.primaryCurrency&&C&&C.valid(options.primaryCurrency)?options.primaryCurrency:null;
 if(!currency)return {ok:false,reason:'currency_missing',message:'¿En qué moneda fue el movimiento?'};
 const description=s.replace(amountMatch[0],' ').replace(/\b(registra|registrar|anota|anotar|gaste|gasto|recibi|dinero|pague|pago|compre|compra|ingreso|cobre|cobro|me pagaron|hoy|ayer)\b/g,' ').replace(/\b[a-z]{3}\b/g,token=>C&&C.valid(token.toUpperCase())?' ':token).replace(/\s+/g,' ').trim();
 return {ok:true,draft:{type,amount,currency,category:category?category[0]:'',description,date:/\bayer\b/.test(s)?'yesterday':'today',accountId:null},needs:category?['accountId']:['category','accountId']};
}
root.MiSueldoVoiceCommand={parse};
})(typeof window!=='undefined'?window:globalThis);
