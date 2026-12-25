/* Adaptador de datos heredados. No escribe ni elimina la clave localStorage "db". */
(function(root){
'use strict';
const fail=m=>{throw new Error(m)};
const validDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s;};
const validMonth=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}$/.test(s))return false;const [y,m]=s.split('-').map(Number);return y>=1&&m>=1&&m<=12;};
function validateCurrencies(state){
 const C=root.MiSueldoCurrencyCatalog;
 if(!C||typeof C.valid!=='function')fail('Catálogo de monedas no disponible para validar los datos financieros');
 const check=code=>{if(code!==undefined&&code!==null&&!C.valid(code))fail('Código de moneda ISO 4217 no admitido: '+code);};
 check(state.settings?.primaryCurrency);
 (state.accounts||[]).forEach(x=>check(x.currency));
 (state.debts||[]).forEach(x=>check(x.currency));
 (state.goals||[]).forEach(x=>check(x.currency));
 (state.budgets||[]).forEach(x=>check(x.currency));
 (state.monthlyClosures||[]).forEach(x=>check(x.currency));
 (state.audit||[]).forEach(x=>{check(x.currency);check(x.budgetCurrency);});
}
function migrateLegacyDatabase(legacy,options={}){
 const E=root.MiSueldoFinance;
 if(!E)fail('Motor financiero no disponible');
 if(!legacy||typeof legacy!=='object'||!Array.isArray(legacy.movs)||!Array.isArray(legacy.fijos)||!legacy.pres||typeof legacy.pres!=='object'||Array.isArray(legacy.pres))fail('Base heredada inválida');
 if(options.migrationDate!==undefined&&!validDate(options.migrationDate))fail('Fecha de migración inválida');
 const currency=options.currency;
 const hasLegacyData=legacy.movs.length>0||legacy.fijos.length>0||Object.keys(legacy.pres).length>0;
 const legacyCurrency=options.legacyCurrency||(hasLegacyData?'DOP':currency);
 if(!root.MiSueldoCurrencyCatalog?.valid(currency)||!root.MiSueldoCurrencyCatalog?.valid(legacyCurrency))fail('Moneda ISO 4217 no admitida');
 for(const [category,limit] of Object.entries(legacy.pres)){
  if(typeof category!=='string'||!category.trim()||!Number.isSafeInteger(limit)||limit<=0)fail('Presupuesto heredado inválido');
 }
 const s=E.createState();s.settings.primaryCurrency=currency;
 const historicalDates=[...legacy.movs.filter(m=>m&&validDate(m.fecha)).map(m=>m.fecha),...legacy.fijos.filter(f=>f&&validMonth(f.desde)).map(f=>f.desde+'-01')].sort();
 const createdAt=historicalDates[0]||options.migrationDate||'1970-01-01';
 if(!validDate(createdAt))fail('Fecha de migración inválida');
 s.accounts.push({id:'legacy-cash',name:'Efectivo',currency:legacyCurrency,openingBalance:0,createdAt});
 const fixedById=new Map();
 for(const f of legacy.fijos){
  if(!f||typeof f.id!=='string'||!f.id||fixedById.has(f.id)||!['i','g'].includes(f.tipo)||!Number.isSafeInteger(f.monto)||f.monto<=0||typeof f.cat!=='string'||!f.cat.trim()||!Number.isInteger(f.dia)||f.dia<1||f.dia>31||!validMonth(f.desde)||(f.nota!==undefined&&typeof f.nota!=='string'))fail('Movimiento fijo heredado inválido');
  fixedById.set(f.id,f);
  s.recurrences.push({id:'legacy-fixed-'+f.id,type:f.tipo==='i'?'income':'expense',accountId:'legacy-cash',category:f.cat,amount:f.monto,day:f.dia,startDate:f.desde+'-01',name:f.nota||''});
 }
 const seen=new Set();
 for(const m of legacy.movs){
  if(!m||typeof m.id!=='string'||!m.id||seen.has(m.id)||!['i','g'].includes(m.tipo)||!Number.isSafeInteger(m.monto)||m.monto<=0||typeof m.cat!=='string'||!m.cat.trim()||!validDate(m.fecha)||(m.nota!==undefined&&typeof m.nota!=='string')||(m.fid!==undefined&&m.fid!==null&&(typeof m.fid!=='string'||!fixedById.has(m.fid))))fail('Movimiento heredado inválido');
  seen.add(m.id);
  const row={id:'legacy-mov-'+m.id,type:m.tipo==='i'?'income':'expense',accountId:'legacy-cash',category:m.cat,amount:m.monto,date:m.fecha,note:m.nota||'',legacyId:m.id};
  if(m.fid)row.recurrenceKey='legacy-fixed-'+m.fid+'@'+m.fecha.slice(0,7);
  s.transactions.push(row);
 }
 E.validateState(s);E.accountBalances(s);
 return {app:'MiSueldo',storageSchema:1,migratedFrom:'legacy-db-v1',data:s,legacyPreserved:{pres:JSON.parse(JSON.stringify(legacy.pres))}};
}
const STORAGE_KEY='misueldo.finance.v1';
function loadOrMigrate(storage,legacy,options={}){
 if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function')fail('Almacenamiento no disponible');
 const existing=storage.getItem(STORAGE_KEY);
 if(existing!==null){
  let envelope;try{envelope=JSON.parse(existing)}catch(e){fail('Los datos financieros nuevos están dañados; no se sobrescribirán');}
  if(!envelope||envelope.app!=='MiSueldo'||envelope.storageSchema!==1||!envelope.data)fail('Versión de almacenamiento no compatible');
  root.MiSueldoFinance.validateState(envelope.data);validateCurrencies(envelope.data);root.MiSueldoFinance.accountBalances(envelope.data);
  return {state:envelope.data,migrated:false};
 }
 const envelope=migrateLegacyDatabase(legacy,options),serialized=JSON.stringify(envelope);
 if(typeof storage.removeItem!=='function')fail('El almacenamiento no permite rollback seguro de la migración');
 try{
  storage.setItem(STORAGE_KEY,serialized);
  const verified=storage.getItem(STORAGE_KEY);
  if(verified!==serialized)fail('No se pudo verificar la escritura de la migración');
  const parsed=JSON.parse(verified);root.MiSueldoFinance.validateState(parsed.data);root.MiSueldoFinance.accountBalances(parsed.data);
  return {state:parsed.data,migrated:true,legacyPreserved:parsed.legacyPreserved};
 }catch(error){try{storage.removeItem(STORAGE_KEY);if(storage.getItem(STORAGE_KEY)!==null)fail('Falló la migración y el almacenamiento conservó una escritura parcial');}catch(rollbackError){fail('Falló la migración y no se pudo verificar la limpieza de la escritura parcial');}throw error;}
}
function previewLegacyMigration(legacy,options={}){
 const envelope=migrateLegacyDatabase(legacy,options);
 return {summary:{accounts:envelope.data.accounts.length,transactions:envelope.data.transactions.length,recurrences:envelope.data.recurrences.length,preservedBudgets:Object.keys(envelope.legacyPreserved.pres).length,currency:envelope.data.settings.primaryCurrency||envelope.data.accounts[0].currency,legacyCurrency:envelope.data.accounts[0].currency},envelope};
}
function commitPreparedMigration(storage,envelope){
 if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function')fail('Almacenamiento no disponible');
 if(storage.getItem(STORAGE_KEY)!==null)fail('Ya existen datos financieros; no se sobrescribirán');
 if(typeof storage.removeItem!=='function')fail('El almacenamiento no permite rollback seguro de la migración');
 const prepared=importStorageBackup(envelope),serialized=JSON.stringify(prepared);
 try{
  storage.setItem(STORAGE_KEY,serialized);
  const verified=storage.getItem(STORAGE_KEY);
  if(verified!==serialized)fail('No se pudo verificar la migración; los datos heredados se conservaron');
  const checked=importStorageBackup(verified);
  return {state:checked.data,legacyPreserved:checked.legacyPreserved,committed:true};
 }catch(error){try{storage.removeItem(STORAGE_KEY);if(storage.getItem(STORAGE_KEY)!==null)fail('Falló la migración y el almacenamiento conservó una escritura parcial');}catch(rollbackError){fail('Falló la migración y no se pudo verificar la limpieza de la escritura parcial');}throw error;}
}
function validatePreservedBudgets(preserved){
 if(!preserved||typeof preserved!=='object'||!preserved.pres||typeof preserved.pres!=='object'||Array.isArray(preserved.pres))fail('Presupuestos heredados inválidos');
 for(const [category,limit] of Object.entries(preserved.pres))if(typeof category!=='string'||!category.trim()||!Number.isSafeInteger(limit)||limit<=0)fail('Presupuesto heredado preservado inválido');
 return preserved;
}
function exportStorageBackup(envelope){
 if(!envelope||envelope.app!=='MiSueldo'||envelope.storageSchema!==1||!envelope.data)fail('Respaldo financiero inválido');
 root.MiSueldoFinance.validateState(envelope.data);validateCurrencies(envelope.data);root.MiSueldoFinance.accountBalances(envelope.data);
 const preserved=validatePreservedBudgets(envelope.legacyPreserved||{pres:{}});
 return JSON.stringify({app:'MiSueldo',storageSchema:1,migratedFrom:envelope.migratedFrom||'unknown',data:envelope.data,legacyPreserved:preserved});
}
function restoreStorageBackup(storage,raw){
 if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function'||typeof storage.removeItem!=='function')fail('Almacenamiento no disponible para restauración segura');
 if(storage.getItem(STORAGE_KEY)!==null)fail('Ya existen datos financieros; la restauración no sobrescribirá información');
 const envelope=importStorageBackup(raw),serialized=JSON.stringify(envelope);let attempted=false;
 try{
  attempted=true;storage.setItem(STORAGE_KEY,serialized);
  const verified=storage.getItem(STORAGE_KEY);
  if(verified!==serialized)fail('No se pudo verificar la restauración del respaldo');
  const restored=importStorageBackup(verified);
  return {state:restored.data,legacyPreserved:restored.legacyPreserved,restored:true};
 }catch(error){if(attempted){try{storage.removeItem(STORAGE_KEY);if(storage.getItem(STORAGE_KEY)!==null)fail('La restauración dejó una escritura parcial');}catch(rollbackError){fail('Falló la restauración y no se pudo verificar la limpieza de la escritura parcial');}}throw error;}
}
function replaceStorageBackup(storage,raw,expectedCurrentRaw){
 if(!storage||typeof storage.getItem!=='function'||typeof storage.setItem!=='function')fail('Almacenamiento no disponible');
 const current=storage.getItem(STORAGE_KEY);
 if(current===null||typeof expectedCurrentRaw!=='string'||current!==expectedCurrentRaw)fail('El estado actual cambió; no se reemplazará sin una confirmación vigente');
 const envelope=importStorageBackup(raw),serialized=JSON.stringify(envelope);
 try{storage.setItem(STORAGE_KEY,serialized);const verified=storage.getItem(STORAGE_KEY);if(verified!==serialized)fail('No se pudo verificar la recuperación del respaldo');const restored=importStorageBackup(verified);return {state:restored.data,legacyPreserved:restored.legacyPreserved,replaced:true};}
 catch(error){try{storage.setItem(STORAGE_KEY,current);if(storage.getItem(STORAGE_KEY)!==current)fail('La recuperación no restauró exactamente el respaldo anterior');}catch(rollbackError){fail('Falló la recuperación y no se pudo verificar la restauración del contenido anterior');}throw error;}
}
function prepareStorageBackup(raw,options={}){
 let parsed;try{parsed=typeof raw==='string'?JSON.parse(raw):raw}catch(e){fail('Respaldo ilegible');}
 if(parsed&&parsed.app==='MiSueldo'&&parsed.storageSchema===1)return exportStorageBackup(importStorageBackup(parsed));
 if(!parsed||!Array.isArray(parsed.movs)||!Array.isArray(parsed.fijos)||!parsed.pres||typeof parsed.pres!=='object'||Array.isArray(parsed.pres))fail('Respaldo incompatible: no contiene una copia financiera reconocida');
 const currency=options.currency||'DOP',migrationDate=options.migrationDate;
 const migrated=migrateLegacyDatabase(parsed,{currency,legacyCurrency:'DOP',migrationDate});
 return exportStorageBackup(migrated);
}
function importStorageBackup(raw){
 let envelope;try{envelope=typeof raw==='string'?JSON.parse(raw):raw}catch(e){fail('Respaldo ilegible');}
 if(!envelope||envelope.app!=='MiSueldo'||envelope.storageSchema!==1||!envelope.data)fail('Respaldo incompatible');
 root.MiSueldoFinance.validateState(envelope.data);validateCurrencies(envelope.data);root.MiSueldoFinance.accountBalances(envelope.data);
 const preserved=validatePreservedBudgets(envelope.legacyPreserved||{pres:{}});
 return JSON.parse(JSON.stringify({app:'MiSueldo',storageSchema:1,migratedFrom:envelope.migratedFrom||'unknown',data:envelope.data,legacyPreserved:preserved}));
}
const api={STORAGE_KEY,migrateLegacyDatabase,previewLegacyMigration,commitPreparedMigration,loadOrMigrate,exportStorageBackup,prepareStorageBackup,importStorageBackup,restoreStorageBackup,replaceStorageBackup};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoStorageAdapter=api;
})(typeof globalThis!=='undefined'?globalThis:this);
