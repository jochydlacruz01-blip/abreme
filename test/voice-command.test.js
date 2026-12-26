const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app/src/main/assets/engines/voice-command.js'),'utf8');
const currencyCatalog=require('../app/src/main/assets/engines/currency-catalog.js');
function parser(primaryCurrency='DOP'){const context={MiSueldoCurrencyCatalog:currencyCatalog};vm.runInNewContext(source,context);return text=>context.MiSueldoVoiceCommand.parse(text,{primaryCurrency});}
test('interpreta gastos cotidianos por voz sin guardar movimientos',()=>{
 const parse=parser();
 const result=parse('Registra 50 pesos dominicanos de pasaje');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'expense');assert.equal(result.draft.amount,'50');assert.equal(result.draft.currency,'DOP');assert.equal(result.draft.category,'Transporte');assert.equal(result.draft.accountId,null);
});
test('reconoce ingresos y categorías sin cambiar la moneda elegida al iniciar',()=>{
 const result=parser('DOP')('Recibí 3,000 dólares de sueldo');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'income');assert.equal(result.draft.amount,'3000');assert.equal(result.draft.currency,'DOP');assert.equal(result.draft.category,'Sueldo');
});
test('interpreta separadores de miles y tipo según la categoría al usar registrar',()=>{
 const result=parser()('Registra 3,000 pesos dominicanos de sueldo');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'income');assert.equal(result.draft.amount,'3000');assert.equal(result.draft.currency,'DOP');
});
test('la voz usa la moneda principal del onboarding aunque se pronuncie otra moneda',()=>{
 const result=parser('DOP')('Gasté 250 JPY en transporte');
 assert.equal(result.ok,true);assert.equal(result.draft.currency,'DOP');assert.equal(result.draft.amount,'250');assert.equal(result.draft.category,'Transporte');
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

test('usa la moneda elegida al inicio sin pedir país aunque se diga pesos',()=>{
 const result=parser('USD')('Gasté 250 pesos en transporte');
 assert.equal(result.ok,true);assert.equal(result.draft.currency,'USD');assert.equal(result.draft.amount,'250');
});

test('no cambia la moneda principal por códigos ISO pronunciados',()=>{
 const result=parser('EUR')('Gasté 250 jpy en transporte');
 assert.equal(result.ok,true);assert.equal(result.draft.currency,'EUR');assert.equal(result.draft.amount,'250');
});

test('interpreta un depósito hablado a la cuenta de ahorro como transferencia interna',()=>{
 const result=parser('DOP')('Hice un depósito de 500 a mi cuenta de ahorro');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'transfer');assert.equal(result.draft.amount,'500');
 assert.equal(result.draft.currency,'DOP');assert.equal(result.draft.transferTarget,'savings');
});
test('reconoce transferencias por voz sin convertirlas en ingresos ni gastos',()=>{
 const result=parser('USD')('Transferí 125 dólares a mi cuenta de ahorro');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'transfer');assert.equal(result.draft.amount,'125');
 assert.equal(result.draft.currency,'USD');assert.equal(result.draft.transferTarget,'savings');
});

test('reconoce «deposita» como instrucción para mover dinero a la cuenta de ahorro',()=>{
 const result=parser('DOP')('Deposita 750 en mi cuenta de ahorro');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'transfer');assert.equal(result.draft.amount,'750');
 assert.equal(result.draft.currency,'DOP');assert.equal(result.draft.transferTarget,'savings');
});

test('registra por voz solo importe y concepto usando la moneda principal sin pedirla hablada',()=>{
 const expense=parser('EUR')('Gasté 18.50 en transporte');
 assert.equal(expense.ok,true);assert.equal(expense.draft.amount,'18.50');assert.equal(expense.draft.category,'Transporte');assert.equal(expense.draft.currency,'EUR');
 const income=parser('USD')('Recibí 900 de sueldo');
 assert.equal(income.ok,true);assert.equal(income.draft.amount,'900');assert.equal(income.draft.category,'Sueldo');assert.equal(income.draft.currency,'USD');
});

test('valida importes de voz con la precisión ISO 4217 sin redondear ni perder exactitud',()=>{
 // En la transcripción española, un separador seguido de tres dígitos se interpreta como agrupación de miles.
 const dop=parser('DOP')('Gasté 18.501 en transporte');assert.equal(dop.ok,true);assert.equal(dop.draft.amount,'18501');
 const jpy=parser('JPY')('Gasté 18.5 en transporte');assert.equal(jpy.ok,false);assert.equal(jpy.reason,'amount_invalid');
 const bhd=parser('BHD')('Gasté 18.5 en transporte');assert.equal(bhd.ok,true);assert.equal(bhd.draft.amount,'18.5');
 const zero=parser('DOP')('Gasté 0 en transporte');assert.equal(zero.ok,false);assert.equal(zero.reason,'amount_invalid');
 const huge=parser('USD')('Gasté 999999999999999999999 en transporte');assert.equal(huge.ok,false);assert.equal(huge.reason,'amount_invalid');
});

test('interpreta tres decimales según la precisión de la moneda principal',()=>{
 const bhdDot=parser('BHD')('Gasté 18.501 en transporte');
 assert.equal(bhdDot.ok,true);assert.equal(bhdDot.draft.amount,'18.501');assert.equal(bhdDot.draft.currency,'BHD');
 const bhdComma=parser('BHD')('Gasté 18,501 en transporte');
 assert.equal(bhdComma.ok,true);assert.equal(bhdComma.draft.amount,'18.501');
 const kwd=parser('KWD')('Gasté 1.250 en comida');
 assert.equal(kwd.ok,true);assert.equal(kwd.draft.amount,'1.250');
 const dop=parser('DOP')('Gasté 18.501 en transporte');
 assert.equal(dop.ok,true);assert.equal(dop.draft.amount,'18501');
});

test('no elige automáticamente entre varios importes mencionados en una frase',()=>{
 const result=parser('DOP')('Gasté 200 en comida y 50 en transporte');
 assert.equal(result.ok,false);
 assert.equal(result.reason,'amount_ambiguous');
 assert.match(result.message,/un solo importe/);
 const punctuated=parser('DOP')('Gasté 200, y 50 en transporte');
 assert.equal(punctuated.reason,'amount_ambiguous');
});

test('reconoce depósito hablado desde efectivo hacia una cuenta nómina por su nombre',()=>{
 const result=parser('DOP')('Que se depositara de efectivo a cuenta nomina 3000 peso');
 assert.equal(result.ok,true);
 assert.equal(result.draft.type,'transfer');
 assert.equal(result.draft.amount,'3000');
 assert.equal(result.draft.currency,'DOP');
 assert.match(result.draft.description,/efectivo/);
 assert.match(result.draft.description,/nomina/);
 assert.equal(result.draft.operation,'deposit');
 assert.equal(result.draft.sourceHint,'efectivo');
 assert.equal(result.draft.destinationHint,'nomina');
});

test('distingue depósito desde efectivo hacia una cuenta personalizada de transferencia entre cuentas',()=>{
 const deposit=parser('DOP')('Deposita 3000 desde efectivo a cuenta Nómina');
 assert.equal(deposit.ok,true);assert.equal(deposit.draft.type,'transfer');assert.equal(deposit.draft.operation,'deposit');
 assert.equal(deposit.draft.sourceHint,'efectivo');assert.equal(deposit.draft.destinationHint,'nomina');
 const transfer=parser('DOP')('Transfiere 1200 desde Nómina a Ahorros');
 assert.equal(transfer.ok,true);assert.equal(transfer.draft.operation,'transfer');
 assert.equal(transfer.draft.sourceHint,'nomina');assert.equal(transfer.draft.destinationHint,'ahorros');
});
test('reconoce retiros hablados desde una cuenta bancaria hacia efectivo',()=>{
 const result=parser('DOP')('Retira 3000 de Banco a Efectivo');
 assert.equal(result.ok,true);assert.equal(result.draft.type,'transfer');
 assert.equal(result.draft.operation,'withdraw');assert.equal(result.draft.amount,'3000');
 assert.equal(result.draft.currency,'DOP');assert.equal(result.draft.sourceHint,'banco');
 assert.equal(result.draft.destinationHint,'efectivo');
 const alternate=parser('DOP')('Saca 750 de cuenta Nómina para efectivo');
 assert.equal(alternate.ok,true);assert.equal(alternate.draft.operation,'withdraw');
 assert.equal(alternate.draft.sourceHint,'nomina');assert.equal(alternate.draft.destinationHint,'efectivo');
});

test('reconoce el pago de una tarjeta de crédito como transferencia hacia la tarjeta',()=>{
 const result=parser('DOP')('Realizar pago de tarjeta de crédito 2500');
 assert.equal(result.ok,true);
 assert.equal(result.draft.type,'transfer');
 assert.equal(result.draft.operation,'card_payment');
 assert.equal(result.draft.amount,'2500');
 assert.equal(result.draft.currency,'DOP');
});

test('reconoce la frase natural «estoy moviendo dinero de efectivo a mi cuenta de nómina» como transferencia',()=>{
 const result=parser('DOP')('Estoy moviendo dinero de efectivo a mi cuenta de nómina 3000');
 assert.equal(result.ok,true);
 assert.equal(result.draft.type,'transfer');
 assert.equal(result.draft.operation,'transfer');
 assert.equal(result.draft.amount,'3000');
 assert.equal(result.draft.sourceHint,'efectivo');
 assert.equal(result.draft.destinationHint,'nomina');
});

test('el reconocimiento de cuentas por voz prioriza el nombre más específico',()=>{
 const context={MiSueldoCurrencyCatalog:currencyCatalog};
 vm.runInNewContext(source,context);
 const rank=context.MiSueldoVoiceCommand.rankAccountMatches;
 const accounts=[
  {id:'cash',name:'Efectivo principal',kind:'cash'},
  {id:'payroll',name:'Cuenta Nómina Principal',kind:'bank'},
  {id:'current',name:'Cuenta Corriente de Negocio',kind:'bank'}
 ];
 assert.deepEqual(Array.from(rank(accounts,'nomina principal'),a=>a.id),['payroll']);
 assert.deepEqual(Array.from(rank(accounts,'corriente negocio'),a=>a.id),['current']);
});

test('el reconocimiento por voz conserva la ambigüedad cuando dos cuentas empatan',()=>{
 const context={MiSueldoCurrencyCatalog:currencyCatalog};
 vm.runInNewContext(source,context);
 const rank=context.MiSueldoVoiceCommand.rankAccountMatches;
 const accounts=[
  {id:'cash',name:'Efectivo principal'},
  {id:'bank',name:'Banco principal'}
 ];
 assert.deepEqual(Array.from(rank(accounts,'principal'),a=>a.id),['cash','bank']);
 assert.deepEqual(Array.from(rank(accounts,'cuenta inexistente'),a=>a.id),[]);
});

test('el reconocimiento por voz ignora acentos y diferencias entre mayúsculas y minúsculas',()=>{
 const context={MiSueldoCurrencyCatalog:currencyCatalog};
 vm.runInNewContext(source,context);
 const rank=context.MiSueldoVoiceCommand.rankAccountMatches;
 const accounts=[{id:'payroll',name:'Cuenta Nómina'}];
 assert.deepEqual(Array.from(rank(accounts,'NOMINA'),a=>a.id),['payroll']);
});
