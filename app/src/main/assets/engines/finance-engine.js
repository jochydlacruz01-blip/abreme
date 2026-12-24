/* MiSueldo Finance Engine v1
 * Dominio financiero puro. No accede a DOM, red ni almacenamiento.
 * Todos los importes son enteros en unidades monetarias menores según ISO 4217.
 */
(function(root){
'use strict';
const SCHEMA=1;
const fail=m=>{throw new Error(m)};
const money=n=>{if(!Number.isSafeInteger(n)||n<0)fail('Importe inválido');return n};
const safeAdd=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail('El cálculo supera el límite seguro de unidades monetarias menores');return n};
const date=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s};
const validMonth=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}$/.test(s))return false;const [y,m]=s.split('-').map(Number);return y>=1&&m>=1&&m<=12;};
const id=s=>typeof s==='string'&&s.length>0&&s.length<=80;
const clone=s=>JSON.parse(JSON.stringify(s));
function createState(){return {schema:SCHEMA,settings:{primaryCurrency:null},accounts:[],transactions:[],debts:[],goals:[],budgets:[],recurrences:[],audit:[],monthlyClosures:[]};}
function unique(list,key='id'){const seen=new Set();for(const x of list){if(!id(x[key])||seen.has(x[key]))fail('Identificador duplicado o inválido');seen.add(x[key]);}}
function validateState(s){
 if(!s||s.schema!==SCHEMA)fail('Versión de datos no compatible');if(s.settings!==undefined&&(!s.settings||typeof s.settings!=='object'||Array.isArray(s.settings)||s.settings.primaryCurrency!==undefined&&s.settings.primaryCurrency!==null&&(typeof s.settings.primaryCurrency!=='string'||!/^[A-Z]{3}$/.test(s.settings.primaryCurrency))))fail('Preferencias financieras inválidas');
 for(const k of ['accounts','transactions','debts','goals','budgets','recurrences','audit'])if(!Array.isArray(s[k]))fail('Colección inválida: '+k);if(s.monthlyClosures!==undefined&&!Array.isArray(s.monthlyClosures))fail('Historial de cierres inválido');
 for(const k of ['accounts','transactions','debts','goals','budgets','recurrences','audit'])unique(s[k]);if(s.monthlyClosures)unique(s.monthlyClosures);
 const accounts=new Set(s.accounts.map(a=>a.id));
 s.accounts.forEach(a=>{if(typeof a.name!=='string'||!a.name.trim()||typeof a.currency!=='string'||!/^[A-Z]{3}$/.test(a.currency))fail('Cuenta inválida');money(a.openingBalance);if(!date(a.createdAt))fail('Fecha de cuenta inválida');if(a.kind!==undefined&&!['cash','bank','savings','credit_card'].includes(a.kind))fail('Tipo de cuenta inválido');if(a.kind==='credit_card'){money(a.creditLimit);money(a.openingDebt??0);if(!a.creditLimit||!Number.isInteger(a.statementClosingDay)||a.statementClosingDay<1||a.statementClosingDay>31||!Number.isInteger(a.paymentDueDay)||a.paymentDueDay<1||a.paymentDueDay>31)fail('Configuración de tarjeta inválida');}});
 s.transactions.forEach(t=>{if(!['income','expense','transfer','exchange','debt_payment','debt_payment_reversal'].includes(t.type)||!date(t.date)||!id(t.accountId)||!accounts.has(t.accountId))fail('Movimiento inválido');const sourceAccount=s.accounts.find(a=>a.id===t.accountId);if(t.date<sourceAccount.createdAt)fail('El movimiento precede a la apertura de la cuenta de origen');if(['transfer','exchange'].includes(t.type)){const destinationAccount=s.accounts.find(a=>a.id===t.toAccountId);if(destinationAccount&&t.date<destinationAccount.createdAt)fail('El movimiento precede a la apertura de la cuenta de destino');}money(t.amount);if(t.amount===0)fail('El importe debe ser mayor que cero');if(['transfer','exchange'].includes(t.type)&&(!accounts.has(t.toAccountId)||t.toAccountId===t.accountId))fail('Transferencia inválida');if(t.type==='exchange'){money(t.toAmount);if(!t.toAmount||typeof t.rateNumerator!=='string'||typeof t.rateDenominator!=='string'||!/^\d{1,16}$/.test(t.rateNumerator)||!/^\d{1,16}$/.test(t.rateDenominator)||BigInt(t.rateNumerator)<=0n||BigInt(t.rateDenominator)<=0n||BigInt(t.rateNumerator)>BigInt(Number.MAX_SAFE_INTEGER)||BigInt(t.rateDenominator)>BigInt(Number.MAX_SAFE_INTEGER))fail('Conversión inválida');const from=s.accounts.find(a=>a.id===t.accountId),to=s.accounts.find(a=>a.id===t.toAccountId);if(from.currency===to.currency)fail('La conversión requiere monedas distintas');if(!t.reversalOf){const numerator=BigInt(t.amount)*BigInt(t.rateNumerator),denominator=BigInt(t.rateDenominator),rounded=(numerator*2n+denominator)/(2n*denominator);if(rounded!==BigInt(t.toAmount))fail('Importe convertido no coincide con la tasa explícita');}}if(t.type==='transfer'&&s.accounts.find(a=>a.id===t.accountId).currency!==s.accounts.find(a=>a.id===t.toAccountId).currency)fail('Transferencia entre monedas distintas');if(!['transfer','exchange'].includes(t.type)&&typeof t.category!=='string')fail('Categoría inválida');if(t.type==='debt_payment'||t.type==='debt_payment_reversal'){money(t.principalAmount);money(t.interestAmount);const debt=s.debts.find(d=>d.id===t.debtId);if(!id(t.debtId)||!debt||debt.currency&&sourceAccount.currency!==debt.currency||t.date<debt.createdAt||safeAdd(t.principalAmount,t.interestAmount)!==t.amount||t.amount===0||t.category!=='Intereses de deuda')fail('Pago de deuda inválido o anterior a su creación');if(t.type==='debt_payment_reversal'&&!id(t.reversalOf))fail('Reversión de pago de deuda sin origen');}if(t.adjustment!==undefined&&t.adjustment!==true)fail('Marca de ajuste inválida');if(t.adjustment&&(t.type!=='income'&&t.type!=='expense'||t.category!=='Ajuste de saldo'))fail('Ajuste de saldo inválido');});
 const reversed=new Set();s.transactions.forEach(t=>{if(!t.reversalOf)return;const original=s.transactions.find(x=>x.id===t.reversalOf);if(!original||original.reversalOf||reversed.has(original.id)||t.date<original.date)fail('Referencia de reversión inválida');reversed.add(original.id);if(original.type==='debt_payment'){if(t.type!=='debt_payment_reversal'||t.accountId!==original.accountId||t.debtId!==original.debtId||t.amount!==original.amount||t.principalAmount!==original.principalAmount||t.interestAmount!==original.interestAmount)fail('Reversión de pago de deuda inconsistente');}else if(t.type==='debt_payment_reversal')fail('La reversión no corresponde a un pago de deuda');else if(['transfer','exchange'].includes(original.type)){if(t.type!==original.type||t.accountId!==original.toAccountId||t.toAccountId!==original.accountId||t.amount!==(t.type==='exchange'?original.toAmount:original.amount)||(t.type==='exchange'&&(t.toAmount!==original.amount||t.rateNumerator!==original.rateDenominator||t.rateDenominator!==original.rateNumerator)))fail('Importes, tasas o cuentas de reversión inconsistentes');}else if(t.accountId!==original.accountId||t.amount!==original.amount||t.type===(original.type==='income'?'income':'expense'))fail('Movimiento compensatorio inconsistente');});
 const running={};s.accounts.forEach(a=>running[a.id]=a.openingBalance);const chronological=[...s.transactions].sort((a,b)=>a.date.localeCompare(b.date));for(const t of chronological){if(t.type==='transfer'||t.type==='exchange'){const source=s.accounts.find(a=>a.id===t.accountId);if(source.kind==='credit_card'){if(running[source.id]-t.amount < -source.creditLimit)fail('Movimiento excede el límite de crédito disponible');}else if(running[source.id]<t.amount)fail('Transferencia o reversión deja fondos insuficientes en la cuenta de origen');}if(t.type==='income')running[t.accountId]=safeAdd(running[t.accountId],t.amount);else if(t.type==='expense'||t.type==='debt_payment')running[t.accountId]=safeAdd(running[t.accountId],-t.amount);else if(t.type==='debt_payment_reversal')running[t.accountId]=safeAdd(running[t.accountId],t.amount);else{running[t.accountId]=safeAdd(running[t.accountId],-t.amount);running[t.toAccountId]=safeAdd(running[t.toAccountId],t.type==='exchange'?t.toAmount:t.amount);}}
 s.debts.forEach(d=>{if(typeof d.name!=='string'||!d.name.trim()||!date(d.createdAt)||d.currency!==undefined&&(typeof d.currency!=='string'||!/^[A-Z]{3}$/.test(d.currency)))fail('Deuda inválida');money(d.principal);money(d.paid);if(d.principal===0||d.paid>d.principal)fail('Pagos superan el principal o principal inválido');const ledgerPaid=s.transactions.filter(t=>t.debtId===d.id).reduce((total,t)=>t.type==='debt_payment'?safeAdd(total,t.principalAmount):t.type==='debt_payment_reversal'?safeAdd(total,-t.principalAmount):total,0),legacyPaid=s.audit.filter(a=>a.action==='debt.payment'&&a.entityId===d.id&&a.principalAmount===undefined).reduce((total,a)=>safeAdd(total,a.amount||0),0);if(safeAdd(ledgerPaid,legacyPaid)!==d.paid)fail('El capital pagado de la deuda no coincide con su historial');const hasSchedule=d.annualRateBps!==undefined||d.installments!==undefined||d.firstDueDate!==undefined;if(hasSchedule&&(!Number.isSafeInteger(d.annualRateBps)||d.annualRateBps<0||d.annualRateBps>100000||!Number.isInteger(d.installments)||d.installments<1||d.installments>600||!date(d.firstDueDate)))fail('Calendario de deuda inválido');});
 s.goals.forEach(g=>{if(typeof g.name!=='string'||!g.name.trim()||!date(g.createdAt)||g.currency!==undefined&&(typeof g.currency!=='string'||!/^[A-Z]{3}$/.test(g.currency)))fail('Meta inválida');money(g.target);money(g.saved);if(g.target===0||g.saved>g.target)fail('Ahorro supera el objetivo o meta inválida');if(g.savingsAccountId!==undefined&&(!accounts.has(g.savingsAccountId)||s.accounts.find(a=>a.id===g.savingsAccountId).name!=='Ahorro: '+g.name||g.currency&&s.accounts.find(a=>a.id===g.savingsAccountId).currency!==g.currency))fail('Cuenta vinculada a la meta inválida');});
 s.budgets.forEach(b=>{if(typeof b.category!=='string'||!validMonth(b.month)||b.currency!==undefined&&(typeof b.currency!=='string'||!/^[A-Z]{3}$/.test(b.currency)))fail('Presupuesto inválido');money(b.limit);if(b.limit===0)fail('Límite de presupuesto inválido');});
 s.recurrences.forEach(r=>{if(!['income','expense'].includes(r.type)||!date(r.startDate)||!Number.isInteger(r.day)||r.day<1||r.day>31||!accounts.has(r.accountId)||typeof r.category!=='string'||!r.category)fail('Regla recurrente inválida');money(r.amount);if(r.amount===0)fail('Importe recurrente inválido');});
 (s.monthlyClosures||[]).forEach(c=>{if(!validMonth(c.month)||typeof c.currency!=='string'||!/^[A-Z]{3}$/.test(c.currency)||!['closed','reopened'].includes(c.status)||!date(c.date)||!c.snapshot||typeof c.snapshot!=='object'||!id(c.id))fail('Cierre mensual inválido');if(c.status==='reopened'&&(!c.reopenReason||!c.reopenedAt||!date(c.reopenedAt)))fail('Reapertura mensual sin auditoría');});
 (s.monthlyClosures||[]).filter(c=>c.status==='closed').forEach(c=>{const ids=new Set(s.accounts.filter(a=>a.currency===c.currency).map(a=>a.id));const snapshotIds=new Set(c.snapshot.transactionIds||[]);if(s.transactions.some(t=>(ids.has(t.accountId)||ids.has(t.toAccountId))&&t.date.slice(0,7)===c.month&&!snapshotIds.has(t.id)))fail('El periodo está cerrado; requiere reapertura auditada');});
 s.audit.forEach(a=>{if(typeof a.action!=='string'||!a.action||!id(a.entityId)||!date(a.date))fail('Registro de auditoría inválido');if(a.amount!==undefined)money(a.amount);if(a.previousLimit!==undefined&&a.previousLimit!==null)money(a.previousLimit);if(a.action==='debt.payment'){const debt=s.debts.find(d=>d.id===a.entityId);if(!debt||a.date<debt.createdAt)fail('El pago de deuda precede a su creación o referencia una deuda inexistente');}});
 return true;
}
function setPrimaryCurrency(state,currency){if(typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency))fail('Moneda principal inválida');const s=clone(state);s.settings=s.settings||{};s.settings.primaryCurrency=currency;validateState(s);return s;}
function addAccount(state,a){const s=clone(state),isCard=a.kind==='credit_card',row={id:a.id,name:a.name.trim(),currency:a.currency,openingBalance:money(isCard?0:(a.openingBalance??0)),createdAt:a.createdAt};if(a.kind!==undefined)row.kind=a.kind;if(isCard){row.openingDebt=money(a.openingDebt??0);row.creditLimit=money(a.creditLimit);row.statementClosingDay=a.statementClosingDay;row.paymentDueDay=a.paymentDueDay;}s.accounts.push(row);validateState(s);return s;}
function postTransaction(state,t){
 const s=clone(state);const row={...t};const affectedCurrencies=s.accounts.filter(a=>a.id===row.accountId||a.id===row.toAccountId).map(a=>a.currency);if((s.monthlyClosures||[]).some(c=>c.month===String(row.date||'').slice(0,7)&&c.status==='closed'&&affectedCurrencies.includes(c.currency)))fail('El periodo está cerrado; requiere reapertura auditada');if(!id(row.id)||s.transactions.some(x=>x.id===row.id))fail('Movimiento duplicado');row.amount=money(row.amount);if(!row.amount||!date(row.date))fail('Importe o fecha inválidos');
 if(!['income','expense','transfer','exchange','debt_payment','debt_payment_reversal'].includes(row.type))fail('Tipo inválido');
 if(!s.accounts.some(a=>a.id===row.accountId))fail('Cuenta origen inexistente');
 if(['transfer','exchange'].includes(row.type)&&(!s.accounts.some(a=>a.id===row.toAccountId)||row.toAccountId===row.accountId))fail('Cuenta destino inválida');
 if(row.type==='transfer'&&s.accounts.find(a=>a.id===row.accountId).currency!==s.accounts.find(a=>a.id===row.toAccountId).currency)fail('No se permiten transferencias entre monedas distintas sin conversión explícita');
 if(['transfer','exchange'].includes(row.type)){const source=s.accounts.find(a=>a.id===row.accountId),balance=accountBalances(state)[row.accountId];if(source.kind==='credit_card'){if(balance-row.amount < -source.creditLimit)fail('La reversión supera el límite de crédito disponible');}else if(balance<row.amount)fail('Fondos insuficientes en la cuenta de origen');}
 if(row.type==='exchange'){const from=s.accounts.find(a=>a.id===row.accountId),to=s.accounts.find(a=>a.id===row.toAccountId);money(row.toAmount);if(!row.toAmount||from.currency===to.currency||typeof row.rateNumerator!=='string'||typeof row.rateDenominator!=='string'||!/^\d{1,16}$/.test(row.rateNumerator)||!/^\d{1,16}$/.test(row.rateDenominator)||BigInt(row.rateNumerator)<=0n||BigInt(row.rateDenominator)<=0n||BigInt(row.rateNumerator)>BigInt(Number.MAX_SAFE_INTEGER)||BigInt(row.rateDenominator)>BigInt(Number.MAX_SAFE_INTEGER))fail('Conversión explícita inválida');if(!row.reversalOf){const n=BigInt(row.amount)*BigInt(row.rateNumerator),d=BigInt(row.rateDenominator),rounded=(n*2n+d)/(2n*d);if(rounded!==BigInt(row.toAmount))fail('Importe recibido no coincide con la tasa y el redondeo');}}
 if(!['transfer','exchange'].includes(row.type)&&(!row.category||typeof row.category!=='string'))fail('Categoría requerida');
 if(row.type==='debt_payment'){money(row.principalAmount);money(row.interestAmount);if(!id(row.debtId)||!s.debts.some(d=>d.id===row.debtId)||safeAdd(row.principalAmount,row.interestAmount)!==row.amount||row.amount===0)fail('Desglose de pago de deuda inválido');}
 s.transactions.push(row);s.audit.push({id:'audit-'+row.id,action:'transaction.posted',entityId:row.id,date:row.date});validateState(s);const balances=accountBalances(s),source=s.accounts.find(a=>a.id===row.accountId);if(row.type==='expense'&&source.kind==='credit_card'&&balances[source.id]<-source.creditLimit)fail('La compra supera el crédito disponible de la tarjeta');return s;
}
function reverseTransaction(state,transactionId,reversalId,dateValue,note='Reversión de movimiento'){
 validateState(state);
 const original=state.transactions.find(t=>t.id===transactionId);
 if(!original)fail('Movimiento original inexistente');
 const originalCurrencies=state.accounts.filter(a=>a.id===original.accountId||a.id===original.toAccountId).map(a=>a.currency);if((state.monthlyClosures||[]).some(c=>c.status==='closed'&&c.month===original.date.slice(0,7)&&originalCurrencies.includes(c.currency)))fail('El movimiento pertenece a un periodo cerrado; reabre el mes con auditoría antes de revertirlo');
 if(original.type==='debt_payment')return reverseDebtPayment(state,transactionId,reversalId,dateValue,note);
 if(original.reversalOf)fail('No se puede revertir una reversión');
 if(state.transactions.some(t=>t.reversalOf===transactionId))fail('El movimiento ya fue revertido');
 if(!id(reversalId)||state.transactions.some(t=>t.id===reversalId)||!date(dateValue))fail('Identificador o fecha de reversión inválidos');
 const reversal=original.type==='exchange'
  ? {id:reversalId,type:'exchange',accountId:original.toAccountId,toAccountId:original.accountId,amount:original.toAmount,toAmount:original.amount,rateNumerator:original.rateDenominator,rateDenominator:original.rateNumerator,date:dateValue,note,reversalOf:transactionId}
  : original.type==='transfer'
  ? {id:reversalId,type:'transfer',accountId:original.toAccountId,toAccountId:original.accountId,amount:original.amount,date:dateValue,note,reversalOf:transactionId}
  : {id:reversalId,type:original.type==='income'?'expense':'income',accountId:original.accountId,category:original.category,amount:original.amount,date:dateValue,note,reversalOf:transactionId,...(original.adjustment?{adjustment:true}:{})};
 const next=postTransaction(state,reversal);
 const contribution=state.audit.find(a=>a.id==='audit-goal-contribution-'+transactionId&&a.action==='goal.contribution.transferred'),withdrawal=state.audit.find(a=>a.id==='audit-goal-withdrawal-'+transactionId&&a.action==='goal.withdrawal.transferred');
 if(contribution){const goal=next.goals.find(g=>g.id===contribution.entityId);if(!goal||goal.saved<contribution.amount)fail('No se puede revertir el aporte: esos fondos ya no están disponibles en la meta.');goal.saved=safeAdd(goal.saved,-contribution.amount);next.audit.push({id:'audit-goal-contribution-reversed-'+reversalId,action:'goal.contribution.reversed',entityId:goal.id,amount:contribution.amount,date:dateValue});}
 if(withdrawal){const goal=next.goals.find(g=>g.id===withdrawal.entityId);if(!goal||safeAdd(goal.saved,withdrawal.amount)>goal.target)fail('La reversión del retiro superaría el objetivo actual de la meta.');goal.saved=safeAdd(goal.saved,withdrawal.amount);next.audit.push({id:'audit-goal-withdrawal-reversed-'+reversalId,action:'goal.withdrawal.reversed',entityId:goal.id,amount:withdrawal.amount,date:dateValue});}
 next.audit.push({id:'audit-reversal-'+reversalId,action:'transaction.reversed',entityId:transactionId,amount:original.amount,date:dateValue});
 validateState(next);return next;
}
function accountBalances(s){
 validateState(s);const out={};s.accounts.forEach(a=>out[a.id]=a.kind==='credit_card'?safeAdd(a.openingBalance,-(a.openingDebt||0)):a.openingBalance);
 for(const t of s.transactions){if(t.type==='income')out[t.accountId]=safeAdd(out[t.accountId],t.amount);else if(t.type==='debt_payment'||t.type==='expense')out[t.accountId]=safeAdd(out[t.accountId],-t.amount);else if(t.type==='debt_payment_reversal')out[t.accountId]=safeAdd(out[t.accountId],t.amount);else{out[t.accountId]=safeAdd(out[t.accountId],-t.amount);out[t.toAccountId]=safeAdd(out[t.toAccountId],t.type==='exchange'?t.toAmount:t.amount);}}
 return out;
}
function accountBalancesAsOf(s,asOf){if(!date(asOf))fail('Fecha de corte inválida');const out={};s.accounts.forEach(a=>out[a.id]=a.kind==='credit_card'?safeAdd(a.openingBalance,-(a.openingDebt||0)):a.openingBalance);for(const t of s.transactions.filter(t=>t.date<=asOf)){if(t.type==='income')out[t.accountId]=safeAdd(out[t.accountId],t.amount);else if(t.type==='debt_payment'||t.type==='expense')out[t.accountId]=safeAdd(out[t.accountId],-t.amount);else if(t.type==='debt_payment_reversal')out[t.accountId]=safeAdd(out[t.accountId],t.amount);else{out[t.accountId]=safeAdd(out[t.accountId],-t.amount);out[t.toAccountId]=safeAdd(out[t.toAccountId],t.type==='exchange'?t.toAmount:t.amount);}}return out;}
function totalByCurrency(s){const b=accountBalances(s),r={};s.accounts.forEach(a=>r[a.currency]=safeAdd(r[a.currency]||0,b[a.id]));return r;}
function createDebt(state,debt){
 const s=clone(state),row={id:debt.id,name:typeof debt.name==='string'?debt.name.trim():'',principal:money(debt.principal),paid:0,createdAt:debt.createdAt,currency:debt.currency||s.accounts[0]?.currency};if(debt.annualRateBps!==undefined||debt.installments!==undefined||debt.firstDueDate!==undefined){row.annualRateBps=debt.annualRateBps;row.installments=debt.installments;row.firstDueDate=debt.firstDueDate;}
 if(!row.principal||!/^[A-Z]{3}$/.test(row.currency||'')||s.debts.some(x=>x.id===row.id))fail('Deuda inválida o duplicada; selecciona su moneda');
 s.debts.push(row);s.audit.push({id:'audit-debt-'+row.id,action:'debt.created',entityId:row.id,date:row.createdAt,amount:row.principal});validateState(s);return s;
}
function addMonthsClamped(dateValue,offset){const [y,m,d]=dateValue.split('-').map(Number),index=y*12+(m-1)+offset,ny=Math.floor(index/12),nm=index%12+1,last=new Date(Date.UTC(ny,nm,0)).getUTCDate();return String(ny).padStart(4,'0')+'-'+String(nm).padStart(2,'0')+'-'+String(Math.min(d,last)).padStart(2,'0');}
function addDays(dateValue,offset){const d=new Date(dateValue+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);}
function debtSchedule(debt){if(!debt||!Number.isSafeInteger(debt.principal)||debt.principal<=0||!Number.isSafeInteger(debt.paid)||debt.paid<0||debt.paid>debt.principal||!Number.isSafeInteger(debt.annualRateBps)||debt.annualRateBps<0||debt.annualRateBps>100000||!Number.isInteger(debt.installments)||debt.installments<1||debt.installments>600||!date(debt.firstDueDate))fail('Datos de calendario de deuda inválidos');let balance=debt.principal-debt.paid;const principalBase=Math.floor(debt.principal/debt.installments),rows=[];for(let i=0;i<debt.installments&&balance>0;i++){const principal=i===debt.installments-1?balance:Math.min(balance,principalBase),interest=Number((BigInt(balance)*BigInt(debt.annualRateBps)+60000n)/120000n),payment=safeAdd(principal,interest);balance-=principal;rows.push({number:i+1,dueDate:addMonthsClamped(debt.firstDueDate,i),principal,interest,payment,balanceAfter:balance});}return {debtId:debt.id||null,currency:debt.currency||null,annualRateBps:debt.annualRateBps,installments:rows.length,totalPrincipal:rows.reduce((n,r)=>safeAdd(n,r.principal),0),totalInterest:rows.reduce((n,r)=>safeAdd(n,r.interest),0),totalPayment:rows.reduce((n,r)=>safeAdd(n,r.payment),0),remainingBalance:balance,rows};}
function createGoal(state,goal){
 const s=clone(state),row={id:goal.id,name:typeof goal.name==='string'?goal.name.trim():'',target:money(goal.target),saved:0,createdAt:goal.createdAt,currency:goal.currency||s.accounts[0]?.currency};
 if(!row.target||!/^[A-Z]{3}$/.test(row.currency||'')||s.goals.some(x=>x.id===row.id))fail('Meta inválida o duplicada; selecciona su moneda');
 s.goals.push(row);s.audit.push({id:'audit-goal-'+row.id,action:'goal.created',entityId:row.id,date:row.createdAt,amount:row.target});validateState(s);return s;
}
function setBudget(state,budget,auditId,dateValue){
 const s=clone(state);if((s.monthlyClosures||[]).some(c=>c.month===budget.month&&c.currency===String(budget.currency||s.accounts[0]?.currency||'').toUpperCase()&&c.status==='closed'))fail('El periodo está cerrado; requiere reapertura auditada');const row={id:budget.id,category:typeof budget.category==='string'?budget.category.trim():'',month:budget.month,currency:typeof budget.currency==='string'?budget.currency.toUpperCase():(s.accounts[0]?.currency||''),limit:money(budget.limit)};
 if(!row.category||!validMonth(row.month)||!row.limit||!/^[A-Z]{3}$/.test(row.currency))fail('Presupuesto inválido');
 const index=s.budgets.findIndex(x=>x.category===row.category&&x.month===row.month&&(x.currency||s.accounts[0]?.currency)===row.currency),previousLimit=index>=0?s.budgets[index].limit:null;
 if(index>=0){row.id=s.budgets[index].id;s.budgets[index]=row;}else{s.budgets.push(row);}
 if(auditId!==undefined||dateValue!==undefined){if(!id(auditId)||s.audit.some(a=>a.id===auditId)||!date(dateValue))fail('Auditoría de presupuesto inválida');s.audit.push({id:auditId,action:'budget.updated',entityId:JSON.stringify([row.currency,row.month,row.category]),amount:row.limit,previousLimit,date:dateValue});}
 validateState(s);return s;
}
function addRecurrence(state,recurrence){
 const s=clone(state),row={...recurrence};
 if(s.recurrences.some(x=>x.id===row.id))fail('Regla recurrente duplicada');
 s.recurrences.push(row);validateState(s);return s;
}
function renameAccount(state,accountId,name,auditId,dateValue){
 const s=clone(state),account=s.accounts.find(a=>a.id===accountId);
 if(!account)fail('Cuenta inexistente');
 if(typeof name!=='string'||!name.trim()||!id(auditId)||s.audit.some(a=>a.id===auditId)||!date(dateValue))fail('Nombre o auditoría de cuenta inválidos');
 account.name=name.trim();s.audit.push({id:auditId,action:'account.renamed',entityId:accountId,date:dateValue});validateState(s);return s;
}
function updateDebtPrincipal(state,debtId,principal,auditId,dateValue){
 const s=clone(state),debt=s.debts.find(d=>d.id===debtId);
 if(!debt)fail('Deuda inexistente');money(principal);
 if(!principal||principal<debt.paid||!id(auditId)||s.audit.some(a=>a.id===auditId)||!date(dateValue))fail('Principal inválido o inferior a lo ya pagado');
 const previousPrincipal=debt.principal;debt.principal=principal;s.audit.push({id:auditId,action:'debt.principal.updated',entityId:debtId,amount:principal,previousPrincipal,date:dateValue});validateState(s);return s;
}
function updateGoalTarget(state,goalId,target,auditId,dateValue){
 const s=clone(state),goal=s.goals.find(g=>g.id===goalId);
 if(!goal)fail('Meta inexistente');money(target);
 if(!target||target<goal.saved||!id(auditId)||s.audit.some(a=>a.id===auditId)||!date(dateValue))fail('Objetivo inválido o inferior a lo ahorrado');
 const previousTarget=goal.target;goal.target=target;s.audit.push({id:auditId,action:'goal.target.updated',entityId:goalId,amount:target,previousTarget,date:dateValue});validateState(s);return s;
}
function removeBudget(state,category,month,auditId,dateValue,currency){
 const s=clone(state);if((s.monthlyClosures||[]).some(c=>c.month===month&&c.currency===String(currency||s.accounts[0]?.currency||'').toUpperCase()&&c.status==='closed'))fail('El periodo está cerrado; requiere reapertura auditada');const index=s.budgets.findIndex(b=>b.category===category&&b.month===month&&(b.currency||s.accounts[0]?.currency)===String(currency||s.accounts[0]?.currency||'').toUpperCase());
 if(index<0)fail('Presupuesto inexistente');
 if(!id(auditId)||s.audit.some(a=>a.id===auditId)||!date(dateValue))fail('Auditoría de presupuesto inválida');
 const removed=s.budgets[index];s.budgets.splice(index,1);s.audit.push({id:auditId,action:'budget.removed',entityId:JSON.stringify([removed.currency||s.accounts[0]?.currency,removed.month,removed.category]),amount:removed.limit,previousLimit:removed.limit,date:dateValue});validateState(s);return s;
}
function removeRecurrence(state,recurrenceId,auditId,dateValue){
 const s=clone(state),index=s.recurrences.findIndex(r=>r.id===recurrenceId);
 if(index<0)fail('Regla recurrente inexistente');
 if(!id(auditId)||s.audit.some(a=>a.id===auditId)||!date(dateValue))fail('Auditoría de regla recurrente inválida');
 s.recurrences.splice(index,1);s.audit.push({id:auditId,action:'recurrence.removed',entityId:recurrenceId,date:dateValue});validateState(s);return s;
}
function addDebtPayment(state,debtId,amount,txId,dateValue){const s=clone(state),d=s.debts.find(x=>x.id===debtId);if(!d)fail('Deuda inexistente');money(amount);if(!id(txId)||s.audit.some(a=>a.id==='audit-'+txId)||!date(dateValue)||!amount||safeAdd(d.paid,amount)>d.principal)fail('Pago inválido o supera saldo pendiente');d.paid+=amount;s.audit.push({id:'audit-'+txId,action:'debt.payment',entityId:debtId,amount,date:dateValue});validateState(s);return s;}
function payDebtFromAccount(state,debtId,accountId,principalAmount,interestAmount,txId,dateValue){
 const current=state.debts.find(x=>x.id===debtId),payingAccount=state.accounts.find(a=>a.id===accountId);if(!current)fail('Deuda inexistente');if(!payingAccount||current.currency&&payingAccount.currency!==current.currency)fail('La cuenta de pago debe usar la misma moneda que la deuda');
 money(principalAmount);money(interestAmount);const amount=safeAdd(principalAmount,interestAmount);
 if(!amount||safeAdd(current.paid,principalAmount)>current.principal)fail('El capital pagado supera el saldo pendiente');
 const prepared=clone(state),preparedDebt=prepared.debts.find(x=>x.id===debtId);preparedDebt.paid=safeAdd(preparedDebt.paid,principalAmount);
 const next=postTransaction(prepared,{id:txId,type:'debt_payment',debtId,accountId,category:'Intereses de deuda',principalAmount,interestAmount,amount,date:dateValue,note:'Pago de deuda: '+current.name});
 next.audit.push({id:'audit-debt-payment-'+txId,action:'debt.payment',entityId:debtId,amount,principalAmount,interestAmount,date:dateValue});
 validateState(next);accountBalances(next);return next;
}
function reverseDebtPayment(state,transactionId,reversalId,dateValue,note='Reversión de pago de deuda'){
 validateState(state);const original=state.transactions.find(t=>t.id===transactionId);if(!original||original.type!=='debt_payment')fail('Pago de deuda original inexistente');if((state.monthlyClosures||[]).some(c=>c.status==='closed'&&c.month===original.date.slice(0,7)&&c.currency===state.accounts.find(a=>a.id===original.accountId)?.currency))fail('El pago pertenece a un periodo cerrado; reabre el mes con auditoría antes de revertirlo');if(original.reversalOf)fail('No se puede revertir una reversión');if(state.transactions.some(t=>t.reversalOf===transactionId))fail('El pago de deuda ya fue revertido');if(!id(reversalId)||state.transactions.some(t=>t.id===reversalId)||!date(dateValue)||dateValue<original.date)fail('Identificador o fecha de reversión inválidos');const debt=state.debts.find(d=>d.id===original.debtId);if(!debt||debt.paid<original.principalAmount)fail('El capital pendiente no permite revertir este pago');const prepared=clone(state),preparedDebt=prepared.debts.find(d=>d.id===original.debtId);preparedDebt.paid-=original.principalAmount;const next=postTransaction(prepared,{id:reversalId,type:'debt_payment_reversal',debtId:original.debtId,accountId:original.accountId,category:'Intereses de deuda',principalAmount:original.principalAmount,interestAmount:original.interestAmount,amount:original.amount,date:dateValue,note,reversalOf:transactionId});next.audit.push({id:'audit-reversal-'+reversalId,action:'debt.payment.reversed',entityId:transactionId,amount:original.amount,principalAmount:original.principalAmount,interestAmount:original.interestAmount,date:dateValue});validateState(next);accountBalances(next);return next;
}
function contributeFromAccount(state,goalId,accountId,amount,txId,dateValue){
 const current=state.goals.find(x=>x.id===goalId),source=state.accounts.find(a=>a.id===accountId);if(!current)fail('Meta inexistente');if(!source)fail('Cuenta de origen inexistente');
 money(amount);if(!amount||safeAdd(current.saved,amount)>current.target)fail('El aporte supera lo que falta para la meta');
 let prepared=clone(state),goal=prepared.goals.find(x=>x.id===goalId),savingsId=goal.savingsAccountId||('goal-savings-'+goalId);if(goal.currency&&goal.currency!==source.currency)fail('La cuenta de aporte debe usar la misma moneda que la meta');if(!goal.currency)goal.currency=source.currency;
 if(!goal.savingsAccountId){if(prepared.accounts.some(a=>a.id===savingsId))fail('Identificador de cuenta de ahorro ocupado');prepared.accounts.push({id:savingsId,name:'Ahorro: '+goal.name,currency:source.currency,openingBalance:0,createdAt:dateValue});goal.savingsAccountId=savingsId;}
 const savings=prepared.accounts.find(a=>a.id===savingsId);if(!savings||savings.currency!==source.currency)fail('La cuenta de origen y la cuenta de ahorro deben usar la misma moneda');
 const next=postTransaction(prepared,{id:txId,type:'transfer',accountId,toAccountId:savingsId,amount,date:dateValue,note:'Aporte a meta: '+current.name});
 const updated=next.goals.find(x=>x.id===goalId);updated.saved=safeAdd(updated.saved,amount);
 next.audit.push({id:'audit-goal-contribution-'+txId,action:'goal.contribution.transferred',entityId:goalId,amount,date:dateValue});
 validateState(next);return next;
}
function withdrawFromGoal(state,goalId,accountId,amount,txId,dateValue){
 const current=state.goals.find(x=>x.id===goalId);if(!current||!current.savingsAccountId)fail('La meta todavía no tiene fondos en una cuenta de ahorro');
 money(amount);if(!amount||amount>current.saved)fail('El retiro supera el ahorro disponible de la meta');
 const destination=state.accounts.find(a=>a.id===accountId),savings=state.accounts.find(a=>a.id===current.savingsAccountId);if(!destination||!savings||destination.currency!==savings.currency||destination.id===savings.id)fail('Cuenta de destino inválida o moneda diferente');
 const next=postTransaction(state,{id:txId,type:'transfer',accountId:savings.id,toAccountId:destination.id,amount,date:dateValue,note:'Retiro de meta: '+current.name});
 const goal=next.goals.find(x=>x.id===goalId);goal.saved-=amount;
 next.audit.push({id:'audit-goal-withdrawal-'+txId,action:'goal.withdrawal.transferred',entityId:goalId,amount,date:dateValue});
 validateState(next);return next;
}
function contribute(state,goalId,amount,entryId,dateValue){const s=clone(state),g=s.goals.find(x=>x.id===goalId);if(!g)fail('Meta inexistente');money(amount);if(!id(entryId)||s.audit.some(a=>a.id==='audit-'+entryId)||!date(dateValue)||!amount||safeAdd(g.saved,amount)>g.target)fail('Aporte inválido o supera objetivo');g.saved+=amount;s.audit.push({id:'audit-'+entryId,action:'goal.contribution',entityId:goalId,amount,date:dateValue});validateState(s);return s;}
function budgetSpent(s,month,category,currency){
 let spent=0;for(const t of s.transactions){if(t.date.slice(0,7)!==month||t.category!==category)continue;const account=s.accounts.find(a=>a.id===t.accountId);if(!account||account.currency!==currency)continue;if(t.type==='expense'&&!t.adjustment){const original=t.reversalOf&&s.transactions.find(x=>x.id===t.reversalOf);if(original&&original.type==='income')continue;spent=safeAdd(spent,t.reversalOf?-t.amount:t.amount);}else if(t.type==='income'&&t.reversalOf){const original=s.transactions.find(x=>x.id===t.reversalOf);if(original&&original.type==='expense')spent=safeAdd(spent,-t.amount);}else if(t.type==='debt_payment')spent=safeAdd(spent,t.interestAmount);else if(t.type==='debt_payment_reversal')spent=safeAdd(spent,-t.interestAmount);}return spent;
}
function budgetStatus(s,month){
 validateState(s);if(!validMonth(month))fail('Mes inválido');
 return s.budgets.filter(b=>b.month===month).map(b=>{const currency=b.currency||s.accounts[0]?.currency;if(!currency)return null;const spent=budgetSpent(s,month,b.category,currency);return {...b,currency,spent,remaining:safeAdd(b.limit,-spent),over:spent>b.limit};}).filter(Boolean);
}
function dueDate(month,day){const [y,m]=month.split('-').map(Number),last=new Date(y,m,0).getDate();return month+'-'+String(Math.min(day,last)).padStart(2,'0');}
function generateRecurring(state,month){const s=clone(state);if(!validMonth(month))fail('Mes inválido');let created=0;for(const r of s.recurrences){if(month<r.startDate.slice(0,7))continue;const dateValue=dueDate(month,r.day),key=r.id+'@'+month;if(dateValue<r.startDate||s.transactions.some(t=>t.recurrenceKey===key))continue;s.transactions.push({id:'rec-'+key,type:r.type,accountId:r.accountId,category:r.category,amount:r.amount,date:dateValue,note:r.name||'',recurrenceKey:key});created++;}validateState(s);return {state:s,created};}
function normalizeMatchText(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
function dayDistance(a,b){return Math.abs((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);}
function matchBankStatement(state,statement){
 validateState(state);if(!statement||typeof statement!=='object'||!id(statement.accountId)||!date(statement.date)||!Array.isArray(statement.movements))fail('Extracto bancario inválido');
 const account=state.accounts.find(a=>a.id===statement.accountId);if(!account||(account.kind!==undefined&&account.kind!=='bank'))fail('Selecciona una cuenta bancaria válida');if(statement.movements.length===0)fail('El extracto debe contener al menos un movimiento válido');
 const seenIds=new Set();statement.movements.forEach(m=>{if(!m||!id(m.id)||seenIds.has(m.id)||!date(m.date)||m.date>statement.date||!Number.isSafeInteger(m.amount)||m.amount<=0||!['debit','credit'].includes(m.direction))fail('Movimiento del extracto inválido o posterior a la fecha de corte');if(m.currency!==undefined&&m.currency!==account.currency)fail('La moneda del extracto no coincide con la cuenta');seenIds.add(m.id);});
 const ledger=state.transactions.filter(t=>t.date<=statement.date&&(t.accountId===account.id||((t.type==='transfer'||t.type==='exchange')&&t.toAccountId===account.id))).map(t=>{let signed;if(t.accountId===account.id)signed=['income','debt_payment_reversal'].includes(t.type)?t.amount:-t.amount;else signed=t.type==='exchange'?t.toAmount:t.amount;return {transaction:t,signed};});
 const used=new Set(),statementKeys=new Set(),results=[];
 for(const movement of statement.movements){const signed=movement.direction==='credit'?movement.amount:-movement.amount;const key=[movement.date,signed,normalizeMatchText(movement.reference),normalizeMatchText(movement.description)].join('|');if(statementKeys.has(key)){results.push({statementId:movement.id,status:'duplicate',candidates:[],reason:'Movimiento repetido dentro del extracto'});continue;}statementKeys.add(key);
  const ref=normalizeMatchText(movement.reference),desc=normalizeMatchText(movement.description);
  const candidates=ledger.filter(x=>!used.has(x.transaction.id)).map(x=>{const t=x.transaction,amountMatch=x.signed===signed,days=dayDistance(t.date,movement.date),txRef=normalizeMatchText(t.reference),txDesc=normalizeMatchText(t.note||t.description||t.category),referenceMatch=!!ref&&!!txRef&&ref===txRef,descriptionMatch=!!desc&&!!txDesc&&(desc===txDesc||desc.includes(txDesc)||txDesc.includes(desc));let score=0;if(amountMatch)score+=50;if(days===0)score+=25;else if(days<=3)score+=Math.max(0,15-days*4);if(referenceMatch)score+=30;if(descriptionMatch)score+=15;return {id:t.id,date:t.date,amount:x.signed,score,amountMatch,days,referenceMatch,descriptionMatch};}).filter(x=>x.amountMatch&&x.days<=3&&(x.referenceMatch||x.descriptionMatch||x.days===0)).sort((a,b)=>b.score-a.score||a.days-b.days||a.id.localeCompare(b.id));
  if(candidates.length){const best=candidates[0],ambiguous=candidates.length>1&&candidates[1].score===best.score;const status=ambiguous?'probable':best.days===0&&(best.referenceMatch||best.descriptionMatch)?'exact':'probable';if(!ambiguous)used.add(best.id);results.push({statementId:movement.id,status,candidates:candidates.slice(0,5),reason:ambiguous?'Hay más de un movimiento posible':status==='exact'?'Importe, fecha y referencia o descripción coinciden':'Coincidencia por importe y proximidad de fecha'});}
  else results.push({statementId:movement.id,status:'unmatched_bank',candidates:[],reason:'El movimiento del banco no tiene correspondencia registrada'});
 }
 const unmatchedLedger=ledger.filter(x=>!used.has(x.transaction.id)).map(x=>({transactionId:x.transaction.id,date:x.transaction.date,amount:x.signed,description:x.transaction.note||x.transaction.category||''}));
 return {accountId:account.id,currency:account.currency,statementDate:statement.date,results,unmatchedLedger,summary:{exact:results.filter(x=>x.status==='exact').length,probable:results.filter(x=>x.status==='probable').length,duplicates:results.filter(x=>x.status==='duplicate').length,unmatchedBank:results.filter(x=>x.status==='unmatched_bank').length,unmatchedLedger:unmatchedLedger.length},requiresReview:results.some(x=>x.status!=='exact')||unmatchedLedger.length>0};
}

function bankStatementFingerprint(statement){
 const rows=statement.movements.map(m=>[m.date,m.amount,m.direction,m.currency||'',normalizeMatchText(m.reference),normalizeMatchText(m.description)].join('|')).sort();
 return JSON.stringify([statement.accountId,statement.date,rows]);
}
function recordBankStatementReconciliation(state,statement,decisions,auditId){
 const analysis=matchBankStatement(state,statement);
 if(!Array.isArray(decisions)||!id(auditId))fail('Confirmación de conciliación inválida');
 if(state.audit.some(a=>a.id===auditId))fail('Identificador de conciliación duplicado o inválido');
 const fingerprint=bankStatementFingerprint(statement);
 if(state.audit.some(a=>a.action==='bank.statement.reconciled'&&a.fingerprint===fingerprint))fail('Este extracto ya fue registrado para esta cuenta y fecha');
 const byId=new Map(analysis.results.map(r=>[r.statementId,r]));
 const decisionMap=new Map();
 for(const d of decisions){if(!d||!id(d.statementId)||decisionMap.has(d.statementId)||!['confirm','ignore','pending'].includes(d.action))fail('Decisión de conciliación inválida');decisionMap.set(d.statementId,d);}
 if(decisionMap.size!==analysis.results.length||analysis.results.some(r=>!decisionMap.has(r.statementId)))fail('Debes indicar una decisión para cada movimiento del extracto');
 const confirmed=[],confirmedTransactions=new Set();
 for(const row of analysis.results){
  const d=decisionMap.get(row.statementId);
  if(d.action==='confirm'){
   if(row.status==='duplicate'||row.status==='unmatched_bank')fail('No se puede confirmar un duplicado o movimiento sin correspondencia');
   const candidate=row.candidates.find(x=>x.id===d.transactionId);
   if(!candidate)fail('Selecciona una transacción candidata válida');
   if(confirmedTransactions.has(candidate.id))fail('Una transacción no puede confirmarse para más de una fila del extracto');
   confirmedTransactions.add(candidate.id);
   if(row.status==='exact'&&row.candidates[0].id!==candidate.id)fail('La coincidencia exacta ya no corresponde a la selección');
   confirmed.push({statementId:row.statementId,transactionId:candidate.id,status:row.status,amount:candidate.amount,date:candidate.date});
  }else if(d.action==='ignore'&&row.status==='exact')fail('Una coincidencia exacta requiere confirmación o dejarse pendiente');
  if(row.status==='probable'&&d.action==='confirm'&&!d.transactionId)fail('La coincidencia probable requiere selección manual');
 }
 const s=clone(state);
 const record={id:auditId,action:'bank.statement.reconciled',entityId:analysis.accountId,date:analysis.statementDate,amount:confirmed.length,fingerprint,currency:analysis.currency,statementDate:analysis.statementDate,summary:analysis.summary,confirmed,pending:analysis.results.filter(r=>decisionMap.get(r.statementId).action==='pending').map(r=>({statementId:r.statementId,status:r.status})),ignored:analysis.results.filter(r=>decisionMap.get(r.statementId).action==='ignore').map(r=>r.statementId),unmatchedLedger:analysis.unmatchedLedger.map(x=>x.transactionId)};
 s.audit.push(record);validateState(s);return {state:s,record,analysis};
}
function bankStatementHistory(state,accountId){
 validateState(state);if(accountId!==undefined&&!id(accountId))fail('Cuenta de historial inválida');
 return state.audit.filter(a=>a.action==='bank.statement.reconciled'&&(!accountId||a.entityId===accountId)).map(a=>clone(a)).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
}
function reconcile(s,statement){validateState(s);if(!statement||typeof statement!=='object')fail('Datos de conciliación inválidos');const account=s.accounts.find(a=>a.id===statement.accountId);if(!account)fail('Cuenta inexistente');money(statement.reportedBalance);const asOf=statement.date;if(asOf!==undefined&&!date(asOf))fail('Fecha de conciliación inválida');if(asOf&&asOf<account.createdAt)fail('La conciliación no puede preceder a la apertura de la cuenta');let ledgerBalance=account.openingBalance;const history=[...s.transactions].filter(t=>!asOf||t.date<=asOf).sort((a,b)=>a.date.localeCompare(b.date));for(const t of history){if(t.accountId===account.id){if(t.type==='income')ledgerBalance=safeAdd(ledgerBalance,t.amount);else if(t.type==='expense'||t.type==='debt_payment')ledgerBalance=safeAdd(ledgerBalance,-t.amount);else if(t.type==='debt_payment_reversal')ledgerBalance=safeAdd(ledgerBalance,t.amount);else ledgerBalance=safeAdd(ledgerBalance,-t.amount);}if((t.type==='transfer'||t.type==='exchange')&&t.toAccountId===account.id)ledgerBalance=safeAdd(ledgerBalance,t.type==='exchange'?t.toAmount:t.amount);}const calculated=account.kind==='credit_card'?-ledgerBalance:ledgerBalance,difference=statement.reportedBalance-calculated;if(!Number.isSafeInteger(difference))fail('Diferencia fuera del límite seguro');const result={calculated,reported:statement.reportedBalance,difference,matches:difference===0};if(asOf){result.accountId=account.id;result.date=asOf;}return result;}
function recordReconciliation(state,statement,auditId){if(!statement||!date(statement.date))fail('La fecha de conciliación es obligatoria');const result=reconcile(state,statement),s=clone(state);if(!id(auditId)||s.audit.some(a=>a.id===auditId))fail('Identificador de conciliación duplicado o inválido');s.audit.push({id:auditId,action:'account.reconciled',entityId:result.accountId,amount:result.reported,date:result.date,difference:result.difference});validateState(s);return {state:s,result};}
function adjustAccountBalance(state,accountId,targetBalance,transactionId,dateValue,reason){validateState(state);money(targetBalance);const account=state.accounts.find(a=>a.id===accountId);if(!account)fail('Cuenta inexistente');if(typeof reason!=='string'||!reason.trim()||!id(transactionId)||state.transactions.some(t=>t.id===transactionId)||!date(dateValue))fail('Motivo, identificador o fecha de ajuste inválidos');const current=accountBalances(state)[accountId],desired=account.kind==='credit_card'?-targetBalance:targetBalance,latest=state.transactions.filter(t=>t.accountId===accountId||t.toAccountId===accountId).reduce((v,t)=>t.date>v?t.date:v,account.createdAt),delta=desired-current;if(dateValue<latest)fail('La fecha del ajuste no puede preceder al último movimiento de la cuenta');if(delta===0)fail('El saldo ya coincide; no se requiere ajuste');if(targetBalance<0)fail('El saldo ajustado no puede ser negativo');return postTransaction(state,{id:transactionId,type:delta>0?'income':'expense',accountId,category:'Ajuste de saldo',amount:Math.abs(delta),date:dateValue,note:reason.trim(),adjustment:true});}
function postCurrencyExchange(state,exchange){const row={id:exchange.id,type:'exchange',accountId:exchange.fromAccountId,toAccountId:exchange.toAccountId,amount:exchange.fromAmount,toAmount:exchange.toAmount,rateNumerator:String(exchange.rateNumerator),rateDenominator:String(exchange.rateDenominator),date:exchange.date,note:exchange.note||''};return postTransaction(state,row);}
function monthlyReport(s,month,currency){
 validateState(s);if(!validMonth(month)||typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency))fail('Mes o moneda inválidos');
 const ids=new Set(s.accounts.filter(a=>a.currency===currency).map(a=>a.id));let income=0,expense=0;
 for(const t of s.transactions){
  if(!ids.has(t.accountId)||t.date.slice(0,7)!==month)continue;
  if(t.type==='income'&&!t.adjustment){
   const original=t.reversalOf&&s.transactions.find(x=>x.id===t.reversalOf);
   if(original&&original.type==='expense')expense=safeAdd(expense,-t.amount);
   else if(!original)income=safeAdd(income,t.amount);
  }
  if(t.type==='expense'&&!t.adjustment){
   const original=t.reversalOf&&s.transactions.find(x=>x.id===t.reversalOf);
   if(original&&original.type==='income')income=safeAdd(income,-t.amount);
   else if(!original)expense=safeAdd(expense,t.amount);
  }
  if(t.type==='debt_payment')expense=safeAdd(expense,t.interestAmount);
  if(t.type==='debt_payment_reversal')expense=safeAdd(expense,-t.interestAmount);
 }
 return {month,currency,income,expense,net:safeAdd(income,-expense)};
}
function monthlyReportByCategory(s,month,currency){
 const totals=monthlyReport(s,month,currency),ids=new Set(s.accounts.filter(a=>a.currency===currency).map(a=>a.id)),income={},expense={};
 const add=(map,key,amount)=>{const label=key||'Sin categoría';map[label]=safeAdd(map[label]||0,amount);};
 for(const t of s.transactions){
  if(!ids.has(t.accountId)||t.date.slice(0,7)!==month)continue;
  if((t.type==='income'||t.type==='expense')&&!t.adjustment){
   const original=t.reversalOf&&s.transactions.find(x=>x.id===t.reversalOf);
   if(t.type==='income'&&original&&original.type==='expense')add(expense,t.category,-t.amount);
   else if(t.type==='expense'&&original&&original.type==='income')add(income,t.category,-t.amount);
   else if(!original&&t.type==='income')add(income,t.category,t.amount);
   else if(!original&&t.type==='expense')add(expense,t.category,t.amount);
  }else if(t.type==='debt_payment')add(expense,t.category,t.interestAmount);
  else if(t.type==='debt_payment_reversal')add(expense,t.category,-t.interestAmount);
 }
 const rows=map=>Object.entries(map).filter(([,amount])=>amount!==0).map(([category,amount])=>({category,amount})).sort((a,b)=>Math.abs(b.amount)-Math.abs(a.amount)||a.category.localeCompare(b.category));
 return {...totals,incomeCategories:rows(income),expenseCategories:rows(expense)};
}
function prepareMonthlyClose(s,month,currency){
 validateState(s);if(!validMonth(month)||typeof currency!=='string'||!/^[A-Z]{3}$/.test(currency)||!s.accounts.some(a=>a.currency===currency))fail('Mes o moneda del cierre inválidos');
 const existing=(s.monthlyClosures||[]).find(c=>c.month===month&&c.currency===currency&&c.status==='closed');if(existing)fail('El periodo ya está cerrado');
 const cutoff=dueDate(month,31),report=monthlyReport(s,month,currency),categories=monthlyReportByCategory(s,month,currency),currencyAccounts=s.accounts.filter(a=>a.currency===currency&&a.createdAt<=cutoff),accountIds=new Set(currencyAccounts.map(a=>a.id)),balances=accountBalancesAsOf(s,cutoff),historicalWarnings=[];
 const budgetKeys=new Set(s.budgets.filter(b=>b.month===month&&(b.currency||s.accounts[0]?.currency)===currency).map(b=>JSON.stringify([currency,b.month,b.category])));
 (s.audit||[]).filter(a=>['budget.updated','budget.removed'].includes(a.action)&&a.date>cutoff).forEach(a=>{try{const key=JSON.parse(a.entityId);if(Array.isArray(key)&&key[0]===currency&&key[1]===month)budgetKeys.add(a.entityId);}catch{}});
 const budgets=[...budgetKeys].map(key=>{const [budgetCurrency,budgetMonth,category]=JSON.parse(key),current=s.budgets.find(b=>b.month===budgetMonth&&b.category===category&&(b.currency||s.accounts[0]?.currency)===budgetCurrency);let limit=current?current.limit:null;const events=(s.audit||[]).map((a,index)=>({...a,_index:index})).filter(a=>['budget.updated','budget.removed'].includes(a.action)&&a.entityId===key&&a.date>cutoff).sort((a,b)=>b.date.localeCompare(a.date)||b._index-a._index);for(const event of events)limit=event.previousLimit===null?null:event.previousLimit;if(limit===null)return null;if(!events.length&&current&&!(s.audit||[]).some(a=>['budget.updated','budget.removed'].includes(a.action)&&a.entityId===key))historicalWarnings.push('El presupuesto '+category+' no tiene historial de cambios auditado; se usa el límite disponible.');const spent=budgetSpent(s,budgetMonth,category,budgetCurrency);return {id:current?.id||'historical-'+key,category,month:budgetMonth,currency:budgetCurrency,limit,spent,remaining:safeAdd(limit,-spent),over:spent>limit};}).filter(Boolean);
 const accounts=currencyAccounts.map(a=>({id:a.id,name:a.name,kind:a.kind||'cash',openingBalance:a.openingBalance,openingDebt:a.openingDebt||0,currentBalance:balances[a.id]}));
 const debts=s.debts.filter(d=>d.currency===currency&&d.createdAt<=cutoff).map(d=>{let principal=d.principal,historyComplete=true;const updates=s.audit.map((a,i)=>({...a,_index:i})).filter(a=>a.action==='debt.principal.updated'&&a.entityId===d.id&&a.date>cutoff).sort((a,b)=>b.date.localeCompare(a.date)||b._index-a._index);for(const a of updates){if(!Number.isSafeInteger(a.previousPrincipal)){historyComplete=false;break;}principal=a.previousPrincipal;}if(!historyComplete)historicalWarnings.push('No se pudo reconstruir el principal histórico de la deuda '+d.name+' con la auditoría disponible.');const ledgerPaid=s.transactions.filter(t=>t.debtId===d.id&&t.date<=cutoff).reduce((n,t)=>t.type==='debt_payment'?safeAdd(n,t.principalAmount):t.type==='debt_payment_reversal'?safeAdd(n,-t.principalAmount):n,0),legacyPaid=s.audit.filter(a=>a.action==='debt.payment'&&a.entityId===d.id&&a.date<=cutoff&&a.principalAmount===undefined).reduce((n,a)=>safeAdd(n,a.amount||0),0),paid=safeAdd(ledgerPaid,legacyPaid);return {id:d.id,name:d.name,principal,paid,remaining:principal-paid,historicalDataComplete:historyComplete};});
 const goals=s.goals.filter(g=>g.currency===currency&&g.createdAt<=cutoff).map(g=>{let target=g.target,historyComplete=true;const updates=s.audit.map((a,i)=>({...a,_index:i})).filter(a=>a.action==='goal.target.updated'&&a.entityId===g.id&&a.date>cutoff).sort((a,b)=>b.date.localeCompare(a.date)||b._index-a._index);for(const a of updates){if(!Number.isSafeInteger(a.previousTarget)){historyComplete=false;break;}target=a.previousTarget;}if(!historyComplete)historicalWarnings.push('No se pudo reconstruir el objetivo histórico de la meta '+g.name+' con la auditoría disponible.');const saved=s.audit.filter(a=>a.entityId===g.id&&a.date<=cutoff&&['goal.contribution.transferred','goal.contribution','goal.withdrawal.reversed'].includes(a.action)).reduce((n,a)=>safeAdd(n,a.amount||0),0)-s.audit.filter(a=>a.entityId===g.id&&a.date<=cutoff&&['goal.withdrawal.transferred','goal.contribution.reversed'].includes(a.action)).reduce((n,a)=>safeAdd(n,a.amount||0),0);return {id:g.id,name:g.name,target,saved,historicalDataComplete:historyComplete};});
 const cardStatements=currencyAccounts.filter(a=>a.kind==='credit_card'&&a.createdAt<=cutoff).map(a=>creditCardStatement(s,a.id,month));
 const reconciliationRecords=(s.audit||[]).filter(a=>a.action==='bank.statement.reconciled'&&accountIds.has(a.entityId)&&a.date.slice(0,7)===month).map(a=>({id:a.id,accountId:a.entityId,date:a.date,confirmed:(a.confirmed||[]).length,pending:(a.pending||[]).length,ignored:(a.ignored||[]).length,unmatchedLedger:(a.unmatchedLedger||[]).length,unmatchedBank:(a.pending||[]).filter(x=>x.status==='unmatched_bank'||x.status==='duplicate').length}));
 const bankAccounts=currencyAccounts.filter(a=>a.kind==='bank').map(a=>{const records=reconciliationRecords.filter(r=>r.accountId===a.id),summary=records.reduce((v,r)=>({statements:v.statements+1,confirmed:v.confirmed+r.confirmed,pending:v.pending+r.pending,ignored:v.ignored+r.ignored,unmatchedLedger:v.unmatchedLedger+r.unmatchedLedger,unmatchedBank:v.unmatchedBank+r.unmatchedBank}),{statements:0,confirmed:0,pending:0,ignored:0,unmatchedLedger:0,unmatchedBank:0});return {id:a.id,name:a.name,status:!records.length?'not_checked':summary.pending||summary.ignored||summary.unmatchedLedger||summary.unmatchedBank?'needs_review':'reviewed',...summary};});
 const reconciliationStatus={accounts:bankAccounts,notChecked:bankAccounts.filter(a=>a.status==='not_checked').length,needsReview:bankAccounts.filter(a=>a.status==='needs_review').length};
 return {month,currency,cutoff,report,categories,budgets,accounts,debts,goals,cardStatements,reconciliationRecords,reconciliationStatus,historicalWarnings,transactionIds:s.transactions.filter(t=>(accountIds.has(t.accountId)||accountIds.has(t.toAccountId))&&t.date.slice(0,7)===month).map(t=>t.id).sort(),capturedAt:new Date().toISOString().slice(0,10)};
}
function closeMonth(s,month,currency,closeId,dateValue){if(!id(closeId)||!date(dateValue)||(s.monthlyClosures||[]).some(c=>c.id===closeId))fail('Identificador o fecha de cierre inválidos');const snapshot=prepareMonthlyClose(s,month,currency),next=clone(s);next.monthlyClosures=next.monthlyClosures||[];next.monthlyClosures.push({id:closeId,month,currency,status:'closed',date:dateValue,snapshot});next.audit.push({id:'audit-'+closeId,action:'month.closed',entityId:closeId,date:dateValue,month,currency});validateState(next);return next;}
function reopenMonth(s,closeId,reason,auditId,dateValue){const next=clone(s),record=(next.monthlyClosures||[]).find(c=>c.id===closeId&&c.status==='closed');if(!record||!id(auditId)||next.audit.some(a=>a.id===auditId)||typeof reason!=='string'||!reason.trim()||!date(dateValue)||dateValue<record.date)fail('Reapertura inválida: requiere cierre activo, motivo y fecha');record.status='reopened';record.reopenReason=reason.trim();record.reopenedAt=dateValue;record.reopenAuditId=auditId;next.audit.push({id:auditId,action:'month.reopened',entityId:closeId,date:dateValue,reason:reason.trim()});validateState(next);return next;}
function monthlyCloseHistory(s,month){validateState(s);if(month!==undefined&&!validMonth(month))fail('Mes inválido');return (s.monthlyClosures||[]).filter(c=>month===undefined||c.month===month).map(clone);}
function exportBackup(s){validateState(s);return JSON.stringify({app:'MiSueldo',schema:SCHEMA,data:s});}
function importBackup(raw){const x=typeof raw==='string'?JSON.parse(raw):raw;if(!x||x.app!=='MiSueldo'||x.schema!==SCHEMA)fail('Respaldo incompatible');validateState(x.data);accountBalances(x.data);return clone(x.data);}
function creditCardStatus(s,accountId){validateState(s);const a=s.accounts.find(x=>x.id===accountId);if(!a||a.kind!=='credit_card')fail('Tarjeta de crédito inexistente');const balance=accountBalances(s)[accountId],owed=Math.max(0,-balance),available=Math.max(0,a.creditLimit-owed);const utilizationBps=Number((BigInt(owed)*10000n+BigInt(a.creditLimit)/2n)/BigInt(a.creditLimit));return {accountId,creditLimit:a.creditLimit,owed,available,statementClosingDay:a.statementClosingDay,paymentDueDay:a.paymentDueDay,utilizationBps};}
function creditCardStatement(s,accountId,closingMonth){
 validateState(s);if(!validMonth(closingMonth))fail('Mes de corte inválido');
 const a=s.accounts.find(x=>x.id===accountId);if(!a||a.kind!=='credit_card')fail('Tarjeta de crédito inexistente');
 const closingDate=dueDate(closingMonth,a.statementClosingDay),previousMonth=addMonthsClamped(closingMonth+'-01',-1).slice(0,7),previousClosingDate=dueDate(previousMonth,a.statementClosingDay),periodStart=addDays(previousClosingDate,1);
 if(closingDate<a.createdAt)fail('El corte precede a la apertura de la tarjeta');
 const balanceAt=asOf=>{if(asOf<a.createdAt)return 0;let balance=safeAdd(a.openingBalance,-(a.openingDebt||0));for(const t of s.transactions){if(t.date<a.createdAt||t.date>asOf)continue;if(t.accountId===accountId){if(t.type==='income')balance=safeAdd(balance,t.amount);else if(t.type==='expense'||t.type==='debt_payment')balance=safeAdd(balance,-t.amount);else if(t.type==='debt_payment_reversal')balance=safeAdd(balance,t.amount);else if(t.type==='transfer'||t.type==='exchange')balance=safeAdd(balance,-t.amount);}if((t.type==='transfer'||t.type==='exchange')&&t.toAccountId===accountId)balance=safeAdd(balance,t.type==='exchange'?t.toAmount:t.amount);}return balance;};
 const inCycle=t=>t.date>=a.createdAt&&t.date>=periodStart&&t.date<=closingDate;
 let purchases=0,credits=0,payments=0;
 for(const t of s.transactions){if(!inCycle(t))continue;if(t.accountId===accountId&&t.type==='expense'&&!t.adjustment)purchases=safeAdd(purchases,t.amount);if(t.accountId===accountId&&t.type==='income'&&!t.adjustment)credits=safeAdd(credits,t.amount);if(t.type==='transfer'&&t.toAccountId===accountId)payments=safeAdd(payments,t.amount);else if(t.type==='transfer'&&t.accountId===accountId&&t.reversalOf){const original=s.transactions.find(x=>x.id===t.reversalOf);if(original&&original.type==='transfer'&&original.toAccountId===accountId)payments=safeAdd(payments,-t.amount);}}
 const previousBalance=Math.max(0,-balanceAt(previousClosingDate)),closingBalance=Math.max(0,-balanceAt(closingDate));
 const closingDay=Number(closingDate.slice(-2)),dueMonth=a.paymentDueDay>closingDay?closingMonth:addMonthsClamped(closingMonth+'-01',1).slice(0,7),paymentDueDate=dueDate(dueMonth,a.paymentDueDay);
 return {accountId,currency:a.currency,closingMonth,periodStart,closingDate,paymentDueDate,previousBalance,purchases,credits,payments,closingBalance};
}
const api={SCHEMA,createState,validateState,prepareMonthlyClose,closeMonth,reopenMonth,monthlyCloseHistory,setPrimaryCurrency,addAccount,creditCardStatus,creditCardStatement,renameAccount,postTransaction,postCurrencyExchange,adjustAccountBalance,recordReconciliation,reconcile,matchBankStatement,recordBankStatementReconciliation,bankStatementHistory,reverseTransaction,accountBalances,totalByCurrency,createDebt,debtSchedule,createGoal,updateDebtPrincipal,updateGoalTarget,setBudget,removeBudget,addRecurrence,removeRecurrence,addDebtPayment,payDebtFromAccount,reverseDebtPayment,contribute,contributeFromAccount,withdrawFromGoal,budgetStatus,generateRecurring,reconcile,monthlyReport,monthlyReportByCategory,exportBackup,importBackup};
if(typeof module!=='undefined'&&module.exports)module.exports=api;root.MiSueldoFinance=api;
})(typeof globalThis!=='undefined'?globalThis:this);
