/* Capa transaccional de la interfaz: todas las escrituras pasan por persistencia verificada. */
(function(root){
'use strict';
const fail=m=>{throw new Error(m)};
function deps(){const E=root.MiSueldoFinance,A=root.MiSueldoStorageAdapter;if(!E||!A)fail('Servicios financieros no disponibles');return {E,A};}
function read(storage){const {A}=deps();if(!storage||typeof storage.getItem!=='function')fail('Almacenamiento no disponible');const raw=storage.getItem(A.STORAGE_KEY);if(raw===null)fail('El espacio financiero aún no está activado');const envelope=A.importStorageBackup(raw);return {raw,envelope};}
function persist(storage,previousRaw,envelope){const {A}=deps(),serialized=A.exportStorageBackup(envelope);let attempted=false;try{attempted=true;storage.setItem(A.STORAGE_KEY,serialized);const check=storage.getItem(A.STORAGE_KEY);if(check!==serialized)fail('No se pudo verificar la persistencia financiera');A.importStorageBackup(check);return envelope.data;}catch(error){if(attempted){try{if(previousRaw===null){storage.removeItem(A.STORAGE_KEY);if(storage.getItem(A.STORAGE_KEY)!==null)fail('La limpieza del estado parcial no pudo verificarse');}else{storage.setItem(A.STORAGE_KEY,previousRaw);if(storage.getItem(A.STORAGE_KEY)!==previousRaw)fail('La restauración exacta del estado anterior no pudo verificarse');}}catch(rollbackError){fail('Falló la escritura y no se pudo verificar la restauración del estado anterior');}}throw error;}}
function update(storage,operation){const {E}=deps(),loaded=read(storage),next=operation(loaded.envelope.data);E.validateState(next);E.accountBalances(next);const envelope={...loaded.envelope,data:next};persist(storage,loaded.raw,envelope);return next;}
function activate(storage,preparedEnvelope){const {A}=deps();return A.commitPreparedMigration(storage,preparedEnvelope);}
function getState(storage){return read(storage).envelope.data;}
function mutate(storage,method,args){const {E}=deps();if(typeof E[method]!=='function')fail('Operación financiera no disponible: '+method);return update(storage,s=>E[method](s,...args));}
function setPrimaryCurrency(storage,currency){return mutate(storage,'setPrimaryCurrency',[currency]);}
function addAccount(storage,a){return mutate(storage,'addAccount',[a]);}
function renameAccount(storage,id,name,auditId,date){return mutate(storage,'renameAccount',[id,name,auditId,date]);}
function postTransaction(storage,t){return mutate(storage,'postTransaction',[t]);}
function adjustBalance(storage,id,target,txId,date,reason){return mutate(storage,'adjustAccountBalance',[id,target,txId,date,reason]);}
function reconcile(storage,statement){const {E}=deps();return E.reconcile(getState(storage),statement);}
function matchBankStatement(storage,statement){const {E}=deps();return E.matchBankStatement(getState(storage),statement);}
function recordBankStatementReconciliation(storage,statement,decisions,auditId){const {E}=deps();let result;const state=update(storage,s=>{result=E.recordBankStatementReconciliation(s,statement,decisions,auditId);return result.state;});return {state,record:result.record,analysis:result.analysis};}
function bankStatementHistory(storage,accountId){const {E}=deps();return E.bankStatementHistory(getState(storage),accountId);}
function recordReconciliation(storage,statement,auditId){const {E}=deps();let result;const state=update(storage,s=>{const out=E.recordReconciliation(s,statement,auditId);result=out.result;return out.state;});return {state,result};}
function exchange(storage,details){return mutate(storage,'postCurrencyExchange',[details]);}
function reverse(storage,transactionId,reversalId,date,note){return mutate(storage,'reverseTransaction',[transactionId,reversalId,date,note]);}
function reverseDebtPayment(storage,transactionId,reversalId,date,note){return mutate(storage,'reverseDebtPayment',[transactionId,reversalId,date,note]);}
function createDebt(storage,debt){return mutate(storage,'createDebt',[debt]);}
function debtSchedule(storage,debtId){const {E}=deps(),debt=getState(storage).debts.find(d=>d.id===debtId);if(!debt)fail('Deuda inexistente');return E.debtSchedule(debt);}
function payDebt(storage,debtId,accountId,principalAmount,interestAmount,txId,date){return mutate(storage,'payDebtFromAccount',[debtId,accountId,principalAmount,interestAmount,txId,date]);}
function updateDebt(storage,debtId,principal,auditId,date){return mutate(storage,'updateDebtPrincipal',[debtId,principal,auditId,date]);}
function createGoal(storage,goal){return mutate(storage,'createGoal',[goal]);}
function contribute(storage,goalId,accountId,amount,txId,date){return mutate(storage,'contributeFromAccount',[goalId,accountId,amount,txId,date]);}
function withdrawGoal(storage,goalId,accountId,amount,txId,date){return mutate(storage,'withdrawFromGoal',[goalId,accountId,amount,txId,date]);}
function updateGoal(storage,goalId,target,auditId,date){return mutate(storage,'updateGoalTarget',[goalId,target,auditId,date]);}
function setBudget(storage,budget,auditId,date){return mutate(storage,'setBudget',[budget,auditId,date]);}
function removeBudget(storage,category,month,auditId,date,currency){return mutate(storage,'removeBudget',[category,month,auditId,date,currency]);}
function addRecurrence(storage,rule,auditId,date){return mutate(storage,'addRecurrence',[rule,auditId,date]);}
function removeRecurrence(storage,id,auditId,date){return mutate(storage,'removeRecurrence',[id,auditId,date]);}
function generateRecurring(storage,month){const {E}=deps();let created=0;const state=update(storage,s=>{const out=E.generateRecurring(s,month);created=out.created;return out.state;});return {state,created};}
function prepareMonthlyClose(storage,month,currency){const {E}=deps();return E.prepareMonthlyClose(getState(storage),month,currency);}
function closeMonth(storage,month,currency,closeId,date){return mutate(storage,'closeMonth',[month,currency,closeId,date]);}
function reopenMonth(storage,closeId,reason,auditId,date){return mutate(storage,'reopenMonth',[closeId,reason,auditId,date]);}
function monthlyCloseHistory(storage,month){const {E}=deps();return E.monthlyCloseHistory(getState(storage),month);}
function report(storage,month,currency){const {E}=deps();return E.monthlyReport(getState(storage),month,currency);}
function reportByCategory(storage,month,currency){const {E}=deps();return E.monthlyReportByCategory(getState(storage),month,currency);}
function budgetStatus(storage,month){const {E}=deps();return E.budgetStatus(getState(storage),month);}
function balances(storage){const {E}=deps(),s=getState(storage);return {accounts:s.accounts,balances:E.accountBalances(s),totals:E.totalByCurrency(s)};}
function creditCardStatus(storage,accountId){const {E}=deps();return E.creditCardStatus(getState(storage),accountId);}
function creditCardStatement(storage,accountId,closingMonth){const {E}=deps();return E.creditCardStatement(getState(storage),accountId,closingMonth);}
function exportBackup(storage){const {A}=deps();return A.exportStorageBackup(read(storage).envelope);}
function restore(storage,raw){const {A}=deps();return A.restoreStorageBackup(storage,raw);}
function replaceBackup(storage,raw,expectedCurrentRaw){const {A}=deps();return A.replaceStorageBackup(storage,raw,expectedCurrentRaw);}
const api={activate,getState,prepareMonthlyClose,closeMonth,reopenMonth,monthlyCloseHistory,setPrimaryCurrency,addAccount,renameAccount,postTransaction,adjustBalance,reconcile,matchBankStatement,recordReconciliation,recordBankStatementReconciliation,bankStatementHistory,exchange,reverse,reverseDebtPayment,createDebt,debtSchedule,payDebt,updateDebt,createGoal,contribute,withdrawGoal,updateGoal,setBudget,removeBudget,addRecurrence,removeRecurrence,generateRecurring,report,budgetStatus,balances,creditCardStatus,creditCardStatement,reportByCategory,exportBackup,restore,replaceBackup};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoFinanceWorkspace=api;
})(typeof globalThis!=='undefined'?globalThis:this);
