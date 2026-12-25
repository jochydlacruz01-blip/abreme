const test=require('node:test');const assert=require('node:assert/strict');
const {parse}=require('../app/src/main/assets/engines/voice-entry.js');
const accounts=[{id:'cash',currency:'DOP'},{id:'bank',currency:'DOP'}];
test('interpreta gastos cotidianos por voz sin guardar automáticamente',()=>{
 const out=parse('Registra 50 pesos de pasaje',{accounts:[accounts[0]],primaryCurrency:'DOP',today:'2026-12-24'});
 assert.equal(out.type,'expense');assert.equal(out.amount,'50');assert.equal(out.currency,'DOP');
 assert.equal(out.category,'Transporte');assert.equal(out.accountId,'cash');assert.equal(out.ok,true);
});
test('reconoce ingresos y categorías frecuentes sin inferir moneda hablada',()=>{
 const out=parse('Recibí 3000 pesos de sueldo',{accounts:[accounts[0]],primaryCurrency:'USD'});
 assert.equal(out.type,'income');assert.equal(out.category,'Sueldo');assert.equal(out.amount,'3000');
 assert.equal(out.currency,'USD');assert.equal(out.accountId,null);assert.ok(out.missing.includes('cuenta'));
});
test('ignora la moneda mencionada y usa exclusivamente la moneda principal configurada',()=>{
 const out=parse('Gasté 200 dólares en comida',{accounts,primaryCurrency:'DOP'});
 assert.equal(out.type,'expense');assert.equal(out.currency,'DOP');assert.equal(out.category,'Alimentación');
 assert.equal(out.accountId,null);assert.ok(out.missing.includes('cuenta'));assert.equal(out.ok,false);
});
test('no inventa tipo, importe ni moneda principal cuando faltan',()=>{
 const out=parse('Pasaje de hoy',{accounts:[accounts[0]]});
 assert.equal(out.ok,false);assert.ok(out.missing.includes('tipo'));assert.ok(out.missing.includes('importe'));assert.ok(out.missing.includes('moneda principal'));
});
