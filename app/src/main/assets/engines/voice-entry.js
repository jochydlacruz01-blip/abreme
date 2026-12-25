/* Interpretación local y determinista de comandos de voz para ingresos y gastos. */
(function(root){
'use strict';
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9$.,\s-]/g,' ').replace(/\s+/g,' ').trim();
const categories=[
 {name:'Transporte',terms:['pasaje','transporte','taxi','uber','motoconcho','autobus','autobús','metro','combustible','gasolina','diesel','diésel']},
 {name:'Alimentación',terms:['comida','almuerzo','desayuno','cena','merienda','supermercado','alimentos','pan','restaurante']},
 {name:'Vivienda · Electricidad',terms:['electricidad','luz','energia','energía']},
 {name:'Vivienda · Agua',terms:['agua','acueducto']},
 {name:'Vivienda · Internet',terms:['internet','wifi']},
 {name:'Salud · Medicamentos',terms:['medicina','medicamento','farmacia']},
 {name:'Educación · Colegiatura y universidad',terms:['colegiatura','universidad','colegio','matricula','matrícula']},
 {name:'Personal · Compras personales',terms:['ropa','zapatos','compra personal']},
 {name:'Sueldo',terms:['sueldo','salario','nomina','nómina']},
 {name:'Trabajo independiente',terms:['trabajo','servicio','honorarios','freelance']},
 {name:'Ventas',terms:['venta','ventas']}
];
function parse(transcript,context={}){
 const raw=String(transcript||'').trim(),text=normalize(raw);
 if(!text)return {ok:false,transcript:raw,missing:['descripción'],message:'No pude escuchar una frase clara.'};
 const type=/\b(recibi|recibi dinero|cobre|me pagaron|ingreso|gane|depositaron)\b/.test(text)?'income':/\b(gaste|pague|compre|consumi|use|registre gasto|registra)\b/.test(text)?'expense':null;
 const amountMatch=text.match(/(?:\$\s*)?(\d+(?:[.,]\d{1,2})?)/);
 const amount=amountMatch?amountMatch[1].replace(',','.'):null;
 const currency=/\b(dolares|dolar|usd|us\$)\b|\$/.test(text)?'USD':/\b(euros|euro|eur)\b/.test(text)?'EUR':/\b(pesos dominicanos|peso dominicano|dop|rd\$)\b/.test(text)?'DOP':null;
 let category=null;
 for(const item of categories){if(item.terms.some(term=>text.includes(normalize(term)))){category=item.name;break;}}
 if(!category&&type==='income')category='Otros ingresos';
 if(!category&&type==='expense')category='Otros · Gastos varios';
 const missing=[];
 if(!type)missing.push('tipo');
 if(!amount)missing.push('importe');
 if(!category)missing.push('categoría');
 const accounts=Array.isArray(context.accounts)?context.accounts:[];
 if(!currency)missing.push('moneda principal');
 const matching=accounts.filter(a=>currency&&a.currency===currency);
 const account=matching.length===1?matching[0]:null;
 if(accounts.length&&matching.length!==1)missing.push('cuenta');
 if(!accounts.length)missing.push('cuenta');
 return {ok:missing.length===0,transcript:raw,type,amount,currency,category,accountId:account?.id||null,date:context.today||new Date().toISOString().slice(0,10),missing,message:missing.length?'Necesito confirmar algunos datos antes de preparar el registro.':'Revisa los datos antes de guardar.'};
}
const api={parse};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoVoiceParser=api;
})(typeof globalThis!=='undefined'?globalThis:this);
