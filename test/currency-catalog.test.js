const test=require('node:test');const assert=require('node:assert/strict');const C=require('../app/src/main/assets/engines/currency-catalog.js');
test('catálogo ofrece monedas actuales y conserva monedas retiradas solo para compatibilidad histórica',()=>{
 for(const code of ['DOP','USD','EUR','GBP','JPY','KRW','KWD','BHD','XOF','XCG','ZWG'])assert.equal(C.valid(code),true,code);
 for(const code of ['BGN','ANG','ZWL'])assert.equal(C.valid(code),true,code);
 for(const code of ['XAU','XTS','XXX'])assert.equal(C.valid(code),false,code);
 for(const code of ['BGN','ANG','ZWL'])assert.equal(C.list().some(x=>x.code===code),false,`no debe ofrecer ${code} para nuevas cuentas`);
 assert.equal(new Set(C.CODES).size,C.CODES.length);
});
test('precisión ISO respeta monedas sin decimales, con dos y tres',()=>{
 assert.equal(C.symbol('DOP'),'RD$');
 assert.match(C.format(123456,'DOP'),/RD\$/);
 assert.equal(C.digits('JPY'),0);assert.equal(C.digits('DOP'),2);assert.equal(C.digits('KWD'),3);assert.equal(C.valid('CLF'),false);assert.throws(()=>C.digits('XXX'),/no admitida/);
 assert.equal(C.toMinorUnits('1250','JPY'),1250);
 assert.equal(C.toMinorUnits('12.34','DOP'),1234);
 assert.equal(C.toMinorUnits('1.250','KWD'),1250);
 assert.throws(()=>C.toMinorUnits('1.01','JPY'),/admite 0 decimales/);
 assert.throws(()=>C.toMinorUnits('1.2345','KWD'),/admite 3 decimales/);
 assert.equal(C.fromMinorUnits(1250,'KWD'),'1.250');
 assert.equal(C.fromMinorUnits(1234,'DOP'),'12.34');
 assert.equal(C.fromMinorUnits(1250,'JPY'),'1250');
 // ISO codes are case-insensitive at every public catalog boundary.
 assert.equal(C.digits('jpy'),0);
 assert.equal(C.digits('kwd'),3);
 assert.equal(C.toMinorUnits('1250','jpy'),1250);
 assert.equal(C.toMinorUnits('1.250','kwd'),1250);
 assert.equal(C.fromMinorUnits(1250,'kwd'),'1.250');
 assert.equal(C.format(1250,'jpy'),C.format(1250,'JPY'));
});
test('búsqueda por código o nombre y formato conservan moneda explícita',()=>{
 assert.ok(C.search('jpy').some(x=>x.code==='JPY'));
 assert.ok(C.search('euro').some(x=>x.code==='EUR'));
 assert.ok(C.search('japón').some(x=>x.code==='JPY'));
 assert.throws(()=>C.toMinorUnits('1.00','XXX'),/no admitida/);
 assert.throws(()=>C.format(100,'XXX'),/no admitida/);
});

test('el formato monetario conserva cada unidad menor incluso cerca del límite entero seguro',()=>{
 assert.equal(C.format(Number.MAX_SAFE_INTEGER,'DOP','es'),'RD$90,071,992,547,409.91');
 assert.equal(C.fromMinorUnits(Number.MAX_SAFE_INTEGER,'DOP'),'90071992547409.91');
 assert.equal(C.fromMinorUnits(Number.MAX_SAFE_INTEGER,'KWD'),'9007199254740.991');
 assert.equal(C.format(Number.MAX_SAFE_INTEGER-1,'DOP','es'),'RD$90,071,992,547,409.90');
 assert.equal(C.format(-1,'DOP','es'),'-RD$0.01');
 assert.match(C.format(12345,'KWD','en-US'),/12\.345/);
 assert.equal(C.format(12345,'JPY','ja-JP'),'￥12,345');
});

test('la búsqueda por país incluye monedas supranacionales y zonas monetarias compartidas',()=>{
 const cases=[['Alemania','EUR'],['Bulgaria','EUR'],['Camerún','XAF'],['Senegal','XOF'],['Dominica','XCD'],['Polinesia Francesa','XPF'],['Curazao','XCG']];
 for(const [country,code] of cases)assert.ok(C.search(country,'es').some(x=>x.code===code),country+' debe encontrar '+code);
});

test('monedas históricas conservan precisión y conversión exacta de unidades menores',()=>{
 for(const code of ['BGN','ANG','ZWL']){
  assert.equal(C.toMinorUnits('1234.56',code),123456,code);
  assert.equal(C.fromMinorUnits(123456,code),'1234.56',code);
  assert.equal(C.toMinorUnits('0.01',code),1,code);
  assert.equal(C.fromMinorUnits(1,code),'0.01',code);
  assert.throws(()=>C.toMinorUnits('1.234',code),/admite 2 decimales/);
 }
});
