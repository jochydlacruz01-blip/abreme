/* Capa de integración transaccional entre UI, motor financiero y almacenamiento versionado. */
(function(root){
'use strict';
const fail=m=>{throw new Error(m)};
function deps(){const E=root.MiSueldoFinance,A=root.MiSueldoStorageAdapter;if(!E||!A)fail('Servicios financieros no disponibles');return {E,A};}
function read(storage){const {A}=deps();if(!storage||typeof storage.getItem!=='function')fail('Almacenamiento no disponible');const raw=storage.getItem(A.STORAGE_KEY);if(raw===null)fail('El espacio financiero aún no está activado');const envelope=A.importStorageBackup(raw);return {raw,envelope};}
function persist(storage,previousRaw,envelope){const {A}=deps(),serialized=A.exportStorageBackup(envelope);let attempted=false;try{attempted=true;storage.setItem(A.STORAGE_KEY,serialized);const check=storage.getItem(A.STORAGE_KEY);if(check!==serialized)fail('No se pudo verificar la persistencia financiera');A.importStorageBackup(check);return envelope.data;}catch(error){if(attempted){try{if(previousRaw===null)storage.removeItem(A.STORAGE_KEY);else storage.setItem(A.STORAGE_KEY,previousRaw);}catch(rollbackError){fail('Falló la escritura y no se pudo restaurar el estado anterior');}}throw error;}}
function update(storage,operation){const {E}=deps(),loaded=read(storage),next=operation(loaded.envelope.data);E.validateState(next);const envelope={...loaded.envelope,data:next};persist(storage,loaded.raw,envelope);return next;}
function activate(storage,preparedEnvelope){const {A}=deps();return A.commitPreparedMigration(storage,preparedEnvelope);}
function getState(storage){return read(storage).envelope.data;}
function addAccount(storage,account){const {E}=deps();return update(storage,s=>E.addAccount(s,account));}
function adjustBalance(storage,accountId,targetBalance,transactionId,date,reason){const {E}=deps();return update(storage,s=>E.adjustAccountBalance(s,accountId,targetBalance,transactionId,date,reason));}
function reconcile(storage,statement){const {E}=deps();return E.reconcile(getState(storage),statement);}
function recordReconciliation(storage,statement,auditId){const {E}=deps();let result;const state=update(storage,s=>{const out=E.recordReconciliation(s,statement,auditId);result=out.result;return out.state;});return {state,result};}
function exchange(storage,details){const {E}=deps();return update(storage,s=>E.postCurrencyExchange(s,details));}
function reverse(storage,transactionId,reversalId,date,note){const {E}=deps();return update(storage,s=>E.reverseTransaction(s,transactionId,reversalId,date,note));}
function report(storage,month,currency){const {E}=deps();return E.monthlyReport(getState(storage),month,currency);}
function exportBackup(storage){const {A}=deps();return A.exportStorageBackup(read(storage).envelope);}
function restore(storage,raw){const {A}=deps();return A.restoreStorageBackup(storage,raw);}
function replaceBackup(storage,raw,expectedCurrentRaw){const {A}=deps();return A.replaceStorageBackup(storage,raw,expectedCurrentRaw);}
const api={activate,getState,addAccount,adjustBalance,reconcile,recordReconciliation,exchange,reverse,report,exportBackup,restore,replaceBackup};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoFinanceWorkspace=api;
})(typeof globalThis!=='undefined'?globalThis:this);
