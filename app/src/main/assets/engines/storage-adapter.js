/* Adaptador de datos heredados. No escribe ni elimina la clave localStorage "db". */
(function(root){
'use strict';
const fail=m=>{throw new Error(m)};
function migrateLegacyDatabase(legacy,options={}){
 const E=root.MiSueldoFinance;
 if(!E)fail('Motor financiero no disponible');
 if(!legacy||typeof legacy!=='object'||!Array.isArray(legacy.movs)||!Array.isArray(legacy.fijos)||!legacy.pres||typeof legacy.pres!=='object'||Array.isArray(legacy.pres))fail('Base heredada inválida');
 const currency=options.currency||'DOP';
 if(!/^[A-Z]{3}$/.test(currency))fail('Moneda inválida');
 const s=E.createState();
 s.accounts.push({id:'legacy-cash',name:'Efectivo',currency,openingBalance:0,createdAt:options.migrationDate||'2026-01-01'});
 const fixedById=new Map();
 for(const f of legacy.fijos){
  if(!f||typeof f.id!=='string'||fixedById.has(f.id)||!['i','g'].includes(f.tipo)||!Number.isSafeInteger(f.monto)||f.monto<=0||typeof f.cat!=='string'||!f.cat.trim()||!Number.isInteger(f.dia)||f.dia<1||f.dia>31||typeof f.desde!=='string'||!/^\\d{4}-\\d{2}$/.test(f.desde))fail('Movimiento fijo heredado inválido');
  fixedById.set(f.id,f);
  s.recurrences.push({id:'legacy-fixed-'+f.id,type:f.tipo==='i'?'income':'expense',accountId:'legacy-cash',category:f.cat,amount:f.monto,day:f.dia,startDate:f.desde+'-01',name:f.nota||''});
 }
 const seen=new Set();
 for(const m of legacy.movs){
  if(!m||typeof m.id!=='string'||!m.id||seen.has(m.id)||!['i','g'].includes(m.tipo)||!Number.isSafeInteger(m.monto)||m.monto<=0||typeof m.cat!=='string'||!m.cat.trim()||typeof m.fecha!=='string'||!/^\\d{4}-\\d{2}-\\d{2}$/.test(m.fecha))fail('Movimiento heredado inválido');
  seen.add(m.id);
  if(m.fid&&!fixedById.has(m.fid))fail('Movimiento vinculado a un fijo inexistente');
  const row={id:'legacy-mov-'+m.id,type:m.tipo==='i'?'income':'expense',accountId:'legacy-cash',category:m.cat,amount:m.monto,date:m.fecha,note:typeof m.nota==='string'?m.nota:'',legacyId:m.id};
  if(m.fid)row.recurrenceKey='legacy-fixed-'+m.fid+'@'+m.fecha.slice(0,7);
  s.transactions.push(row);
 }
 for(const [category,limit] of Object.entries(legacy.pres)){
  if(typeof category!=='string'||!category.trim()||!Number.isSafeInteger(limit)||limit<=0)fail('Presupuesto heredado inválido');
  s.budgets.push({id:'legacy-budget-'+s.budgets.length,category,month:options.budgetMonth||'2026-01',limit});
 }
 E.validateState(s);
 return {app:'MiSueldo',storageSchema:1,migratedFrom:'legacy-db-v1',data:s};
}
const api={migrateLegacyDatabase};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoStorageAdapter=api;
})(typeof globalThis!=='undefined'?globalThis:this);
