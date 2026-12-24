const test=require('node:test');const assert=require('node:assert/strict');
const {parse}=require('../app/src/main/assets/engines/voice-entry.js');
const accounts=[{id:'cash',currency:'DOP'},{id:'bank',currency:'DOP'}];
test('interpreta gastos cotidianos por voz sin guardar automáticamente',()=>{
 const out=parse('Registra 50 pesos de pasaje',{accounts:[accounts[0]],today:'2026-12-24'});
 assert.equal(out.type,'expense');assert.equal(out.amount,'50');assert.equal(out.currency,null);
 assert.equal(out.category,'Transporte');assert.equal(out.accountId,'cash');assert.equal(out.ok,true);
});
test('reconoce ingresos y categorías frecuentes',()=>{
 const out=parse('Recibí 3000 pesos de sueldo',{accounts:[accounts[0]]});
 assert.equal(out.type,'income');assert.equal(out.category,'Sueldo');assert.equal(out.amount,'3000');
});
test('pide elegir cuenta si hay varias y no asume moneda ni cuenta',()=>{
 const out=parse('Gasté 200 dólares en comida',{accounts});
 assert.equal(out.type,'expense');assert.equal(out.currency,'USD');assert.equal(out.category,'Alimentación');
 assert.equal(out.accountId,null);assert.ok(out.missing.includes('cuenta'));assert.equal(out.ok,false);
});
test('no inventa tipo ni importe cuando faltan',()=>{
 const out=parse('Pasaje de hoy',{accounts:[accounts[0]]});
 assert.equal(out.ok,false);assert.ok(out.missing.includes('tipo'));assert.ok(out.missing.includes('importe'));
});
