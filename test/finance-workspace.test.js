const test=require('node:test');const assert=require('node:assert/strict');
const E=require('../app/src/main/assets/engines/finance-engine.js');
const C=require('../app/src/main/assets/engines/currency-catalog.js');
global.MiSueldoFinance=E;
global.MiSueldoCurrencyCatalog=C;
const A=require('../app/src/main/assets/engines/storage-adapter.js');
global.MiSueldoStorageAdapter=A;
const W=require('../app/src/main/assets/engines/finance-workspace.js');
const legacy=()=>({movs:[{id:'w-income',tipo:'i',cat:'Sueldo',monto:100000,fecha:'2026-04-01',nota:'Pago'},{id:'w-expense',tipo:'g',cat:'Comida',monto:10000,fecha:'2026-04-02',nota:'Compra'}],fijos:[],pres:{Comida:20000}});
function memory(seed){const m=new Map(seed||[]);return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),map:m};}
function activated(){const db=legacy(),storage=memory();const preview=A.previewLegacyMigration(db,{currency:'DOP',migrationDate:'2026-04-03'});W.activate(storage,preview.envelope);return {db,storage};}
test('workspace conecta migración explícita, ajustes, conciliación, FX, reportes y respaldo',()=>{
 const {db,storage}=activated(),before=JSON.stringify(db);
 W.addAccount(storage,{id:'workspace-usd',name:'Cuenta USD',currency:'USD',openingBalance:0,createdAt:'2026-04-03'});
 W.exchange(storage,{id:'workspace-fx',fromAccountId:'legacy-cash',toAccountId:'workspace-usd',fromAmount:10000,toAmount:580,rateNumerator:29,rateDenominator:500,date:'2026-04-04'});
 let balances=E.accountBalances(W.getState(storage));
 assert.equal(balances['legacy-cash'],80000);
 assert.equal(balances['workspace-usd'],580);
 assert.equal(W.report(storage,'2026-04','DOP').income,100000);
 assert.equal(W.report(storage,'2026-04','DOP').expense,10000);
 assert.equal(W.report(storage,'2026-04','USD').income,0);
 assert.equal(W.report(storage,'2026-04','USD').expense,0);
 W.adjustBalance(storage,'legacy-cash',75000,'workspace-adjust','2026-04-05','Arqueo');
 const check=W.reconcile(storage,{accountId:'legacy-cash',reportedBalance:75000,date:'2026-04-05'});
 assert.equal(check.matches,true);
 const recorded=W.recordReconciliation(storage,{accountId:'legacy-cash',reportedBalance:74000,date:'2026-04-05'},'workspace-reconcile');
 assert.equal(recorded.result.difference,-1000);
 assert.equal(JSON.stringify(db),before);
 const backup=W.exportBackup(storage),restored=memory();
 W.restore(restored,backup);
 assert.deepEqual(W.getState(restored),W.getState(storage));
});
test('workspace no persiste operaciones inválidas y conserva el estado anterior',()=>{
 const {storage}=activated(),before=storage.map.get(A.STORAGE_KEY);
 assert.throws(()=>W.adjustBalance(storage,'legacy-cash',1,'bad-date-adjust','2026-02-30','Motivo'));
 assert.equal(storage.map.get(A.STORAGE_KEY),before);
 W.addAccount(storage,{id:'workspace-usd',name:'USD',currency:'USD',openingBalance:0,createdAt:'2026-04-03'});const afterAdd=storage.map.get(A.STORAGE_KEY);assert.throws(()=>W.addAccount(storage,{id:'workspace-usd',name:'USD',currency:'USD',openingBalance:0,createdAt:'2026-04-03'}));assert.equal(storage.map.get(A.STORAGE_KEY),afterAdd);
});
test('workspace restaura estado anterior si falla la verificación de escritura',()=>{
 const {storage}=activated(),before=storage.map.get(A.STORAGE_KEY);
 let writes=0;const broken={getItem:k=>storage.getItem(k),setItem:(k,v)=>{writes++;storage.setItem(k,writes===1?v+'x':v);},removeItem:k=>storage.removeItem(k)};
 assert.throws(()=>W.adjustBalance(broken,'legacy-cash',90000,'rollback-adjust','2026-04-06','Prueba'));
 assert.equal(storage.map.get(A.STORAGE_KEY),before);
});

test('workspace integra deudas, metas, presupuestos y reglas recurrentes con persistencia verificada',()=>{
 const {storage}=activated();
 W.createDebt(storage,{id:'debt-ui-1',name:'Préstamo personal',principal:20000,createdAt:'2026-04-03'});
 W.payDebt(storage,'debt-ui-1','legacy-cash',4500,500,'debt-pay-ui-1','2026-04-04');
 W.createGoal(storage,{id:'goal-ui-1',name:'Fondo emergencia',target:10000,createdAt:'2026-04-03'});
 W.contribute(storage,'goal-ui-1','legacy-cash',2000,'goal-add-ui-1','2026-04-05');
 W.setBudget(storage,{id:'budget-ui-1',category:'Comida',month:'2026-04',limit:15000});
 W.addRecurrence(storage,{id:'rule-ui-1',type:'expense',accountId:'legacy-cash',category:'Internet',amount:3000,day:10,startDate:'2026-04-01',name:'Internet'});
 const generated=W.generateRecurring(storage,'2026-04');
 assert.equal(generated.created,1);
 assert.equal(W.generateRecurring(storage,'2026-04').created,0);
 const state=W.getState(storage);
 assert.equal(state.debts[0].paid,4500);
 assert.equal(state.goals[0].saved,2000);
 assert.equal(W.budgetStatus(storage,'2026-04')[0].spent,10000);
 assert.equal(state.transactions.filter(t=>t.recurrenceKey==='rule-ui-1@2026-04').length,1);
 assert.equal(W.report(storage,'2026-04','DOP').expense,13500); // Capital no es gasto; solo intereses, gasto original e Internet.
 assert.equal(W.balances(storage).balances['legacy-cash'],80000);
});
test('workspace no altera datos ante pagos, aportes o reglas inválidas',()=>{
 const {storage}=activated(),before=storage.map.get(A.STORAGE_KEY);
 W.createDebt(storage,{id:'debt-ui-invalid',name:'Deuda',principal:1000,createdAt:'2026-04-03'});
 const after=storage.map.get(A.STORAGE_KEY);
 assert.throws(()=>W.payDebt(storage,'debt-ui-invalid','legacy-cash',2000,0,'debt-pay-invalid','2026-04-04'));
 assert.equal(storage.map.get(A.STORAGE_KEY),after);
 W.createGoal(storage,{id:'goal-ui-invalid',name:'Meta',target:1000,createdAt:'2026-04-03'});
 const goalState=storage.map.get(A.STORAGE_KEY);
 assert.throws(()=>W.contribute(storage,'goal-ui-invalid','legacy-cash',2000,'goal-pay-invalid','2026-04-04'));
 assert.equal(storage.map.get(A.STORAGE_KEY),goalState);
 assert.notEqual(after,before);
});

test('workspace registra transferencias internas y rechaza cruces de moneda sin FX',()=>{
 const {storage}=activated();
 W.addAccount(storage,{id:'workspace-bank',name:'Banco DOP',currency:'DOP',openingBalance:0,createdAt:'2026-04-03'});
 W.addAccount(storage,{id:'workspace-usd-transfer',name:'Cuenta USD',currency:'USD',openingBalance:0,createdAt:'2026-04-03'});
 W.postTransaction(storage,{id:'workspace-transfer',type:'transfer',accountId:'legacy-cash',toAccountId:'workspace-bank',amount:12000,date:'2026-04-04'});
 const before=storage.map.get(A.STORAGE_KEY);
 assert.throws(()=>W.postTransaction(storage,{id:'workspace-cross',type:'transfer',accountId:'legacy-cash',toAccountId:'workspace-usd-transfer',amount:1000,date:'2026-04-05'}),/monedas distintas/);
 assert.equal(storage.map.get(A.STORAGE_KEY),before);
 const balances=W.balances(storage).balances;
 assert.equal(balances['legacy-cash'],78000);
 assert.equal(balances['workspace-bank'],12000);
});


test('workspace expone el estado de cuenta de tarjeta sin contabilizar el pago como gasto',()=>{
 const {storage}=activated();
 W.addAccount(storage,{id:'workspace-card',name:'Tarjeta DOP',currency:'DOP',openingBalance:0,createdAt:'2026-04-03',kind:'credit_card',creditLimit:50000,statementClosingDay:25,paymentDueDay:10});
 W.postTransaction(storage,{id:'workspace-card-purchase',type:'expense',accountId:'workspace-card',category:'Compras',amount:2500,date:'2026-04-04'});
 W.postTransaction(storage,{id:'workspace-card-payment',type:'transfer',accountId:'legacy-cash',toAccountId:'workspace-card',amount:500,date:'2026-04-10'});
 const statement=W.creditCardStatement(storage,'workspace-card','2026-04');
 assert.equal(statement.periodStart,'2026-03-26');
 assert.equal(statement.closingDate,'2026-04-25');
 assert.equal(statement.previousBalance,0);
 assert.equal(statement.purchases,2500);
 assert.equal(statement.payments,500);
 assert.equal(statement.closingBalance,2000);
 assert.equal(statement.paymentDueDate,'2026-05-10');
 assert.equal(W.report(storage,'2026-04','DOP').expense,12500);
});

test('workspace conserva presupuestos separados por moneda y entrega reportes por categoría',()=>{
 const {storage}=activated();
 W.addAccount(storage,{id:'workspace-usd-budget',name:'Cuenta USD',currency:'USD',openingBalance:20000,createdAt:'2026-04-03'});
 W.postTransaction(storage,{id:'budget-dop-expense',type:'expense',accountId:'legacy-cash',category:'Pruebas',amount:5000,date:'2026-04-04'});
 W.postTransaction(storage,{id:'budget-usd-expense',type:'expense',accountId:'workspace-usd-budget',category:'Pruebas',amount:3000,date:'2026-04-04'});
 W.setBudget(storage,{id:'budget-test-dop',category:'Pruebas',month:'2026-04',currency:'DOP',limit:10000});
 W.setBudget(storage,{id:'budget-test-usd',category:'Pruebas',month:'2026-04',currency:'USD',limit:4000});
 const budgets=W.budgetStatus(storage,'2026-04').filter(x=>x.category==='Pruebas').sort((a,b)=>a.currency.localeCompare(b.currency));
 assert.deepEqual(budgets.map(x=>[x.currency,x.spent,x.remaining]),[['DOP',5000,5000],['USD',3000,1000]]);
 const report=W.reportByCategory(storage,'2026-04','DOP');
 assert.equal(report.expense,15000);
 assert.ok(report.expenseCategories.some(x=>x.category==='Pruebas'&&x.amount===5000));
 W.removeBudget(storage,'Pruebas','2026-04','audit-remove-usd','2026-04-05','USD');
 const remaining=W.budgetStatus(storage,'2026-04').filter(x=>x.category==='Pruebas');
 assert.deepEqual(remaining.map(x=>x.currency),['DOP']);
});


test('workspace solo restaura en un espacio vacío y rechaza archivos inválidos sin alterar datos',()=>{
 const {storage:source}=activated(),backup=W.exportBackup(source),empty=memory();
 const restored=W.restore(empty,backup);
 assert.equal(restored.restored,true);
 assert.deepEqual(W.getState(empty),W.getState(source));
 const occupied=activated(),before=occupied.storage.map.get(A.STORAGE_KEY);
 assert.throws(()=>W.restore(occupied.storage,backup),/no sobrescribirá información/);
 assert.equal(occupied.storage.map.get(A.STORAGE_KEY),before);
 assert.throws(()=>W.restore(memory(),'{"app":"MiSueldo","storageSchema":99}'),/incompatible/);
});

test('workspace reemplaza solo con confirmación vigente y revierte si falla la escritura',()=>{
 const current=activated(),replacement=activated();
 W.addAccount(replacement.storage,{id:'replacement-only',name:'Cuenta nueva',currency:'DOP',openingBalance:0,createdAt:'2026-04-03'});
 const raw=W.exportBackup(replacement.storage),before=current.storage.map.get(A.STORAGE_KEY);
 assert.throws(()=>W.replaceBackup(current.storage,raw,'contenido-obsoleto'),/estado actual cambió/);
 assert.equal(current.storage.map.get(A.STORAGE_KEY),before);
 const result=W.replaceBackup(current.storage,raw,before);
 assert.equal(result.replaced,true);
 assert.ok(W.getState(current.storage).accounts.some(a=>a.id==='replacement-only'));
 const rollback=activated(),rollbackBefore=rollback.storage.map.get(A.STORAGE_KEY);
 let first=true;
 const unstable={getItem:k=>rollback.storage.getItem(k),setItem:(k,v)=>{if(first){first=false;rollback.storage.setItem(k,v+'corrupto');}else rollback.storage.setItem(k,v);},removeItem:k=>rollback.storage.removeItem(k)};
 assert.throws(()=>W.replaceBackup(unstable,raw,rollbackBefore),/no se pudo verificar/i);
 assert.equal(rollback.storage.map.get(A.STORAGE_KEY),rollbackBefore);
});


test('workspace detecta rollback silencioso que no restaura el estado financiero anterior',()=>{
 const {storage}=activated(),before=storage.map.get(A.STORAGE_KEY);
 let writes=0;
 const unstable={getItem:k=>storage.getItem(k),setItem:(k,v)=>{writes++;if(writes===1)storage.setItem(k,v+'contenido-corrupto');},removeItem:k=>storage.removeItem(k)};
 assert.throws(()=>W.adjustBalance(unstable,'legacy-cash',90000,'rollback-silent','2026-04-06','Prueba'),/no se pudo verificar la restauración/i);
 assert.notEqual(storage.map.get(A.STORAGE_KEY),before);
 assert.equal(writes,2);
});
