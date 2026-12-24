const test=require('node:test');const assert=require('node:assert/strict');const C=require('../app/src/main/assets/engines/currency-catalog.js');
test('catálogo incluye monedas internacionales y excluye códigos históricos o de prueba',()=>{
 for(const code of ['DOP','USD','EUR','GBP','JPY','KRW','KWD','BHD','XOF','XCG','ZWG'])assert.equal(C.valid(code),true,code);
 for(const code of ['BGN','ANG','ZWL','XAU','XTS','XXX'])assert.equal(C.valid(code),false,code);
 assert.equal(new Set(C.CODES).size,C.CODES.length);
});
test('precisión ISO respeta monedas sin decimales, con dos y tres',()=>{
 assert.equal(C.symbol('DOP'),'RD$');
 assert.ok(C.format(123456,'DOP').includes('RD
 assert.equal(C.digits('JPY'),0);assert.equal(C.digits('DOP'),2);assert.equal(C.digits('KWD'),3);assert.equal(C.valid('CLF'),false);
 assert.equal(C.toMinorUnits('1250','JPY'),1250);
 assert.equal(C.toMinorUnits('12.34','DOP'),1234);
 assert.equal(C.toMinorUnits('1.250','KWD'),1250);
 assert.throws(()=>C.toMinorUnits('1.01','JPY'),/admite 0 decimales/);
 assert.throws(()=>C.toMinorUnits('1.2345','KWD'),/admite 3 decimales/);
 assert.equal(C.fromMinorUnits(1250,'KWD'),'1.250');
 assert.equal(C.fromMinorUnits(1234,'DOP'),'12.34');
 assert.equal(C.fromMinorUnits(1250,'JPY'),'1250');
});
test('búsqueda por código o nombre y formato conservan moneda explícita',()=>{
 assert.ok(C.search('jpy').some(x=>x.code==='JPY'));
 assert.ok(C.search('euro').some(x=>x.code==='EUR'));
 assert.ok(C.search('japón').some(x=>x.code==='JPY'));
 assert.throws(()=>C.toMinorUnits('1.00','XXX'),/no admitida/);
 assert.throws(()=>C.format(100,'XXX'),/no admitida/);
});
));
 assert.equal(C.digits('JPY'),0);assert.equal(C.digits('DOP'),2);assert.equal(C.digits('KWD'),3);assert.equal(C.valid('CLF'),false);
 assert.equal(C.toMinorUnits('1250','JPY'),1250);
 assert.equal(C.toMinorUnits('12.34','DOP'),1234);
 assert.equal(C.toMinorUnits('1.250','KWD'),1250);
 assert.throws(()=>C.toMinorUnits('1.01','JPY'),/admite 0 decimales/);
 assert.throws(()=>C.toMinorUnits('1.2345','KWD'),/admite 3 decimales/);
 assert.equal(C.fromMinorUnits(1250,'KWD'),'1.250');
 assert.equal(C.fromMinorUnits(1234,'DOP'),'12.34');
 assert.equal(C.fromMinorUnits(1250,'JPY'),'1250');
});
test('búsqueda por código o nombre y formato conservan moneda explícita',()=>{
 assert.ok(C.search('jpy').some(x=>x.code==='JPY'));
 assert.ok(C.search('euro').some(x=>x.code==='EUR'));
 assert.ok(C.search('japón').some(x=>x.code==='JPY'));
 assert.throws(()=>C.toMinorUnits('1.00','XXX'),/no admitida/);
 assert.throws(()=>C.format(100,'XXX'),/no admitida/);
});
