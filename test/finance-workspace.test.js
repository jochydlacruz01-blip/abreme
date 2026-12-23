const test=require('node:test');const assert=require('node:assert/strict');
const E=require('../app/src/main/assets/engines/finance-engine.js');
global.MiSueldoFinance=E;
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
