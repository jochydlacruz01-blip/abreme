const test=require('node:test'),assert=require('node:assert');
const c=require('../app/src/main/assets/calc.js');
test('montos',()=>{
  assert.equal(c.aCentavos('1,500.5'),150050);
  assert.equal(c.aCentavos('1500.50'),150050);
  assert.equal(c.aCentavos('999,999,999.99'),99999999999);
  assert.equal(c.aCentavos('0.1')+c.aCentavos('0.2'),30);
  for(const x of ['','0','-5','1.234','abc','1,50','12,34.56','1234,567.89','1,000,00','1.'])assert.equal(c.aCentavos(x),null, String(x));
  assert.equal(c.dinero(-123456789),'-RD$ 1,234,567.89');
  assert.equal(c.dinero(5),'RD$ 0.05');
});
test('saldo',()=>{
  const m=(tipo,monto,fecha)=>({tipo,monto,fecha,cat:'x'});
  const r=c.resumen([m('i',1000,'2026-11-30'),m('g',300,'2026-11-01'),m('i',5000,'2026-12-01'),m('g',1250,'2026-12-31'),m('g',999,'2027-01-01')],'2026-12');
  assert.deepEqual([r.anterior,r.ingresos,r.gastos,r.disponible,r.cat.x],[700,5000,1250,4450,1250]);
});
test('fechas',()=>{
  assert.equal(c.porDia(1100,'2026-12-21'),100);
  assert.equal(c.porDia(500,'2026-12-31'),500);
  assert.equal(c.porDia(-10,'2026-12-01'),0);
  assert.equal(c.fechaFija('2027-02',31),'2027-02-28');
  assert.equal(c.fechaFija('2028-02',30),'2028-02-29');
});

test('valida respaldos heredados completos antes de restaurar',()=>{
  const cats={i:['Sueldo'],g:['Comida']};
  const good={movs:[{id:'m1',tipo:'g',cat:'Comida',monto:2500,fecha:'2026-02-28',nota:'Compra',fid:'f1'}],fijos:[{id:'f1',tipo:'g',cat:'Comida',monto:2500,dia:28,nota:'Compra',desde:'2026-02'}],pres:{Comida:10000}};
  assert.equal(c.validarRespaldoHeredado(good,cats),true);
  for(const bad of [
    {...good,movs:[{...good.movs[0],fecha:'2026-02-30'}]},
    {...good,movs:[{...good.movs[0],id:'m1'},{...good.movs[0]}]},
    {...good,fijos:[{...good.fijos[0],dia:32}]},
    {...good,pres:{Comida:-1}},
    {...good,pres:{Otra:1000}},
    {...good,movs:[{...good.movs[0],fid:'missing'}]}
  ])assert.equal(c.validarRespaldoHeredado(bad,cats),false);
});
