const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('../app/src/main/assets/engines/finance-engine.js');

function fixture(){
  let state=E.createState();
  state=E.addAccount(state,{id:'checking',name:'Cuenta principal',currency:'DOP',openingBalance:100000,createdAt:'2026-01-01'});
  state=E.createGoal(state,{id:'emergency',name:'Fondo de emergencia',target:50000,createdAt:'2026-01-01'});
  return state;
}

test('aportar a una meta transfiere fondos y no crea un gasto',()=>{
  const original=fixture();
  const next=E.contributeFromAccount(original,'emergency','checking',15000,'contribution-1','2026-01-02');
  const balances=E.accountBalances(next);
  const goal=next.goals.find(g=>g.id==='emergency');
  assert.equal(balances.checking,85000);
  assert.equal(balances[goal.savingsAccountId],15000);
  assert.equal(goal.saved,15000);
  assert.equal(next.transactions.length,1);
  assert.equal(next.transactions[0].type,'transfer');
  assert.equal(E.monthlyReport(next,'2026-01','DOP').expense,0);
  assert.equal(E.monthlyReport(next,'2026-01','DOP').income,0);
  assert.equal(original.accounts.length,1);
  assert.equal(original.transactions.length,0);
});

test('retirar de una meta devuelve fondos mediante transferencia y reduce el ahorro',()=>{
  let state=E.contributeFromAccount(fixture(),'emergency','checking',15000,'contribution-1','2026-01-02');
  state=E.withdrawFromGoal(state,'emergency','checking',5000,'withdrawal-1','2026-01-03');
  const goal=state.goals.find(g=>g.id==='emergency');
  const balances=E.accountBalances(state);
  assert.equal(goal.saved,10000);
  assert.equal(balances.checking,90000);
  assert.equal(balances[goal.savingsAccountId],10000);
  assert.deepEqual(state.transactions.map(t=>t.type),['transfer','transfer']);
  assert.equal(E.monthlyReport(state,'2026-01','DOP').expense,0);
});

test('rechaza aportes superiores al objetivo o al saldo sin alterar el estado',()=>{
  const state=fixture();
  assert.throws(()=>E.contributeFromAccount(state,'emergency','checking',50001,'bad-1','2026-01-02'),/supera/);
  assert.throws(()=>E.contributeFromAccount(state,'emergency','checking',100001,'bad-2','2026-01-02'),/supera|Fondos insuficientes/);
  assert.equal(state.transactions.length,0);
  assert.equal(state.accounts.length,1);
});

test('no permite retirar más de lo ahorrado ni transferir entre monedas distintas',()=>{
  const state=E.contributeFromAccount(fixture(),'emergency','checking',10000,'contribution-1','2026-01-02');
  assert.throws(()=>E.withdrawFromGoal(state,'emergency','checking',10001,'bad-withdraw','2026-01-03'),/supera/);
  let multi=E.addAccount(state,{id:'usd',name:'Cuenta USD',currency:'USD',openingBalance:100000,createdAt:'2026-01-01'});
  assert.throws(()=>E.withdrawFromGoal(multi,'emergency','usd',1000,'bad-currency','2026-01-03'),/moneda diferente/);
  assert.equal(state.transactions.length,1);
});
