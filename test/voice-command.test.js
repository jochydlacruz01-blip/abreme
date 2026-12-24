const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app/src/main/assets/engines/voice-command.js'),'utf8');
function parser(primaryCurrency='DOP'){const context={MiSueldoCurrencyCatalog:{valid:x=>/^[A-Z]{3}$/.test(String(x).toUpperCase())}};vm.runInNewContext(source,context);return text=>context.MiSueldoVoiceCommand.parse(text,{primaryCurrency});}
test('interpreta gastos cotidianos por voz sin guardar movimientos',()=>{
 const parse=parser();
 const result=parse('Registra 50 pesos dominicanos de pasaje');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'expense');assert.equal(result.draft.amount,'50');assert.equal(result.draft.currency,'DOP');assert.equal(result.draft.category,'Transporte');assert.equal(result.draft.accountId,null);
});
test('reconoce ingresos, moneda explícita y categorías',()=>{
 const result=parser()('Recibí 3,000 dólares de sueldo');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'income');assert.equal(result.draft.amount,'3000');assert.equal(result.draft.currency,'USD');assert.equal(result.draft.category,'Sueldo');
});
test('interpreta separadores de miles y tipo según la categoría al usar registrar',()=>{
 const result=parser()('Registra 3,000 pesos dominicanos de sueldo');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'income');assert.equal(result.draft.amount,'3000');assert.equal(result.draft.currency,'DOP');
});
test('reconoce códigos ISO 4217 explícitos fuera de los alias comunes',()=>{
 const result=parser()('Gasté 250 JPY en transporte');
 assert.equal(result.ok,true);assert.equal(result.draft.currency,'JPY');assert.equal(result.draft.amount,'250');assert.equal(result.draft.description,'en transporte');
});
test('pide aclaración si faltan importe, tipo o moneda principal',()=>{
 assert.equal(parser()('Gasté en comida').reason,'amount_missing');
 assert.equal(parser()('50 pesos de pasaje').reason,'type_ambiguous');
 assert.equal(parser(null)('Gasté 50 de pasaje').reason,'currency_missing');
});
test('no inventa categorías ni cuentas y reconoce cancelación',()=>{
 const result=parser()('Gasté 125 pesos dominicanos en algo');
 assert.equal(result.ok,true);assert.equal(result.draft.category,'');assert.equal(result.draft.accountId,null);assert.deepEqual(Array.from(result.needs),['category','accountId']);
 assert.equal(parser()('cancela el registro').cancel,true);
});

test('solicita aclaración cuando solo se mencionan pesos sin país ni código',()=>{
 const result=parser('USD')('Gasté 250 pesos en transporte');
 assert.equal(result.ok,false);
 assert.equal(result.reason,'currency_ambiguous');
 assert.match(result.message,/país son los pesos/);
});

test('reconoce códigos ISO pronunciados en minúsculas sin usar la moneda principal',()=>{
 const result=parser('DOP')('Gasté 250 jpy en transporte');
 assert.equal(result.ok,true);assert.equal(result.draft.currency,'JPY');assert.equal(result.draft.amount,'250');
});
