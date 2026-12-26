const test=require('node:test');const assert=require('node:assert/strict');const E=require('../app/src/main/assets/engines/finance-engine.js');
const base=()=>{let s=E.createState();s=E.addAccount(s,{id:'cash',name:'Efectivo',currency:'DOP',openingBalance:100000,createdAt:'2026-01-01',kind:'cash'});s=E.addAccount(s,{id:'bank',name:'Banco',currency:'DOP',openingBalance:50000,createdAt:'2026-01-01',kind:'bank'});return s;};
test('cuentas separadas y total por moneda',()=>{const s=base();assert.deepEqual(E.accountBalances(s),{cash:100000,bank:50000});assert.deepEqual(E.totalByCurrency(s),{DOP:150000});});
test('ingreso, gasto y transferencia conservan el total',()=>{let s=base();s=E.postTransaction(s,{id:'i1',type:'income',accountId:'cash',category:'Sueldo',amount:25000,date:'2026-02-01'});s=E.postTransaction(s,{id:'g1',type:'expense',accountId:'cash',category:'Comida',amount:5000,date:'2026-02-02'});s=E.postTransaction(s,{id:'tr1',type:'transfer',accountId:'cash',toAccountId:'bank',amount:10000,date:'2026-02-03'});assert.deepEqual(E.accountBalances(s),{cash:110000,bank:60000});});
test('audita saldos de efectivo, banco, tarjeta y moneda extranjera tras pagos y reversiones',()=>{
 let s=base();
 s=E.addAccount(s,{id:'audit-usd',name:'Cuenta USD',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 s=E.addAccount(s,{id:'audit-card',name:'Tarjeta',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:20000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'audit-income',type:'income',accountId:'cash',category:'Sueldo',amount:20000,date:'2026-02-01'});
 s=E.postTransaction(s,{id:'audit-expense',type:'expense',accountId:'cash',category:'Comida',amount:5000,date:'2026-02-02'});
 s=E.postTransaction(s,{id:'audit-transfer',type:'transfer',accountId:'cash',toAccountId:'bank',amount:10000,date:'2026-02-03'});
 s=E.postCurrencyExchange(s,{id:'audit-fx',fromAccountId:'cash',toAccountId:'audit-usd',fromAmount:5000,toAmount:290,rateNumerator:29,rateDenominator:500,date:'2026-02-04'});
 s=E.postTransaction(s,{id:'audit-card-buy',type:'expense',accountId:'audit-card',category:'Compras',amount:7000,date:'2026-02-05'});
 s=E.postTransaction(s,{id:'audit-card-pay',type:'transfer',accountId:'cash',toAccountId:'audit-card',amount:2000,date:'2026-02-06'});
 s=E.createDebt(s,{id:'audit-loan',name:'Préstamo',principal:10000,createdAt:'2026-02-01'});
 s=E.payDebtFromAccount(s,'audit-loan','cash',1000,100,'audit-loan-pay','2026-02-07');
 s=E.reverseDebtPayment(s,'audit-loan-pay','audit-loan-reversal','2026-02-08');
 s=E.reverseTransaction(s,'audit-fx','audit-fx-reversal','2026-02-09');
 assert.deepEqual(E.accountBalances(s),{cash:103000,bank:60000,'audit-usd':0,'audit-card':-5000});
 assert.deepEqual(E.totalByCurrency(s),{DOP:158000,USD:0});
 assert.equal(s.debts[0].paid,0);
 assert.equal(E.creditCardStatus(s,'audit-card').owed,5000);
});
test('rechaza reversiones retroactivas para preservar saldos historicos y cierres',()=>{let s=base();s=E.postTransaction(s,{id:'income-to-reverse',type:'income',accountId:'cash',category:'Ventas',amount:2500,date:'2026-02-10'});const before=E.accountBalances(s);assert.throws(()=>E.reverseTransaction(s,'income-to-reverse','income-backdated-reversal','2026-02-09'),/no puede preceder/);assert.deepEqual(E.accountBalances(s),before);assert.equal(s.transactions.some(t=>t.id==='income-backdated-reversal'),false);});
test('rechaza importe inseguro, fecha imposible y transferencia a misma cuenta',()=>{const s=base();assert.throws(()=>E.postTransaction(s,{id:'x',type:'expense',accountId:'cash',category:'x',amount:Number.MAX_SAFE_INTEGER+1,date:'2026-01-01'}));assert.throws(()=>E.postTransaction(s,{id:'x',type:'income',accountId:'cash',category:'x',amount:100,date:'2026-02-30'}));assert.throws(()=>E.postTransaction(s,{id:'x',type:'transfer',accountId:'cash',toAccountId:'cash',amount:100,date:'2026-01-01'}));});
test('impide sobregiros en efectivo y banco al registrar gastos y pagos de deuda',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'cash-low',name:'Efectivo',currency:'DOP',openingBalance:1000,createdAt:'2026-01-01',kind:'cash'});
 assert.throws(()=>E.postTransaction(s,{id:'over-expense',type:'expense',accountId:'cash-low',category:'Comida',amount:1001,date:'2026-02-01'}),/Fondos insuficientes/);
 s=E.createDebt(s,{id:'loan-low',name:'Préstamo',principal:5000,createdAt:'2026-01-01',currency:'DOP'});
 assert.throws(()=>E.payDebtFromAccount(s,'loan-low','cash-low',900,200,'over-debt','2026-02-02'),/Fondos insuficientes/);
 assert.equal(E.accountBalances(s)['cash-low'],1000);
 assert.equal(s.debts[0].paid,0);
});
test('la generación recurrente no puede saltarse el control de fondos ni guardar parcialmente',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'cash-rec',name:'Efectivo',currency:'DOP',openingBalance:1000,createdAt:'2026-01-01',kind:'cash'});
 s=E.addRecurrence(s,{id:'rent-rec',type:'expense',accountId:'cash-rec',category:'Alquiler',amount:700,day:5,startDate:'2026-01-01'});
 s=E.addRecurrence(s,{id:'service-rec',type:'expense',accountId:'cash-rec',category:'Servicios',amount:500,day:6,startDate:'2026-01-01'});
 assert.throws(()=>E.generateRecurring(s,'2026-02'),/Fondos insuficientes/);
 assert.equal(s.transactions.length,0);
 assert.equal(E.accountBalances(s)['cash-rec'],1000);
});
test('la validación del estado y los respaldos rechaza gastos históricos sin fondos',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'cash-history',name:'Efectivo histórico',currency:'DOP',openingBalance:1000,createdAt:'2026-01-01',kind:'cash'});
 const corrupt=structuredClone(s);
 corrupt.transactions.push({id:'historical-overdraft',type:'expense',accountId:'cash-history',category:'Comida',amount:1500,date:'2026-02-01'});
 corrupt.audit.push({id:'audit-historical-overdraft',action:'transaction.posted',entityId:'historical-overdraft',date:'2026-02-01'});
 assert.throws(()=>E.validateState(corrupt),/fondos insuficientes/);
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:corrupt}),/fondos insuficientes/);
});
test('evalúa los fondos en la fecha del gasto y no usa ingresos futuros',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'cash-time',name:'Efectivo',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'cash'});
 s=E.postTransaction(s,{id:'future-income',type:'income',accountId:'cash-time',category:'Sueldo',amount:5000,date:'2026-03-10'});
 assert.throws(()=>E.postTransaction(s,{id:'past-expense',type:'expense',accountId:'cash-time',category:'Comida',amount:1000,date:'2026-03-01'}),/Fondos insuficientes/);
});
test('presupuesto reporta exceso sin alterar movimientos',()=>{let s=base();s.budgets.push({id:'b1',category:'Comida',month:'2026-02',limit:1000});s=E.postTransaction(s,{id:'g',type:'expense',accountId:'cash',category:'Comida',amount:1500,date:'2026-02-02'});assert.equal(E.budgetStatus(s,'2026-02')[0].over,true);assert.equal(E.budgetStatus(s,'2026-02')[0].remaining,-500);});
test('deuda y meta controlan límites',()=>{let s=base();s.debts.push({id:'d1',name:'Préstamo',principal:10000,paid:0,createdAt:'2026-01-01'});s.goals.push({id:'g1',name:'Ahorro',target:5000,saved:0,createdAt:'2026-01-01'});s=E.addDebtPayment(s,'d1',2000,'p1','2026-02-01');s=E.contribute(s,'g1',1500,'a1','2026-02-01');assert.equal(s.debts[0].paid,2000);assert.equal(s.goals[0].saved,1500);assert.throws(()=>E.addDebtPayment(s,'d1',9000,'p2','2026-02-02'));});
test('recurrentes no duplican y ajustan fin de mes',()=>{let s=base();s.recurrences.push({id:'r1',type:'expense',accountId:'cash',category:'Alquiler',amount:25000,day:31,startDate:'2026-01-01'});let a=E.generateRecurring(s,'2026-02');assert.equal(a.created,1);assert.equal(a.state.transactions[0].date,'2026-02-28');let b=E.generateRecurring(a.state,'2026-02');assert.equal(b.created,0);});
test('conciliación y reporte',()=>{let s=base();s=E.postTransaction(s,{id:'i',type:'income',accountId:'bank',category:'Sueldo',amount:5000,date:'2026-02-01'});assert.deepEqual(E.reconcile(s,{accountId:'bank',reportedBalance:55000}),{calculated:55000,reported:55000,difference:0,matches:true});assert.deepEqual(E.monthlyReport(s,'2026-02','DOP'),{month:'2026-02',currency:'DOP',income:5000,expense:0,net:5000});});
test('respaldo valida envoltura y datos',()=>{const s=base(),raw=E.exportBackup(s);assert.deepEqual(E.importBackup(raw),s);assert.throws(()=>E.importBackup('{"app":"otro","schema":1,"data":{}}'));});

test('rechaza transferencias entre monedas sin conversión explícita',()=>{let s=base();s=E.addAccount(s,{id:'usd',name:'Cuenta USD',currency:'USD',openingBalance:1000,createdAt:'2026-01-01'});assert.throws(()=>E.postTransaction(s,{id:'fx1',type:'transfer',accountId:'cash',toAccountId:'usd',amount:100,date:'2026-02-01'}),/monedas distintas/);});
test('rechaza pagos y aportes duplicados o con fecha inválida',()=>{let s=base();s.debts.push({id:'d1',name:'Préstamo',principal:10000,paid:0,createdAt:'2026-01-01'});s.goals.push({id:'g1',name:'Ahorro',target:5000,saved:0,createdAt:'2026-01-01'});s=E.addDebtPayment(s,'d1',1000,'same','2026-02-01');assert.throws(()=>E.addDebtPayment(s,'d1',1000,'same','2026-02-02'));assert.throws(()=>E.contribute(s,'g1',1000,'entry','2026-02-30'));});
test('rechaza reglas recurrentes asociadas a cuentas inexistentes',()=>{let s=base();s.recurrences.push({id:'bad',type:'expense',accountId:'missing',category:'Renta',amount:1000,day:5,startDate:'2026-01-01'});assert.throws(()=>E.validateState(s));});

test('rechaza desbordamiento al acumular saldos y reportes',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'huge',name:'Cuenta',currency:'DOP',openingBalance:Number.MAX_SAFE_INTEGER,createdAt:'2026-01-01'});
 assert.throws(()=>E.postTransaction(s,{id:'overflow',type:'income',accountId:'huge',category:'Ingreso',amount:1,date:'2026-01-02'}));
 let t=base();
 t.transactions.push({id:'big1',type:'income',accountId:'cash',category:'Sueldo',amount:Number.MAX_SAFE_INTEGER,date:'2026-02-01'});
 t.transactions.push({id:'big2',type:'income',accountId:'cash',category:'Sueldo',amount:1,date:'2026-02-02'});
 assert.throws(()=>E.monthlyReport(t,'2026-02','DOP'));
});

test('rechaza mes o moneda inválidos en reportes y presupuestos',()=>{
 const s=base();
 assert.throws(()=>E.budgetStatus(s,'2026-13'),/Mes/);
 assert.throws(()=>E.budgetStatus(s,'2026-00'),/Mes/);
 assert.throws(()=>E.monthlyReport(s,'2026-02-30','DOP'),/Mes/);
 assert.throws(()=>E.monthlyReport(s,'2026-02','DOP$'),/moneda/);
});

test('valida límites internos de deudas, metas, presupuestos y recurrentes',()=>{
 const debt=base();debt.debts.push({id:'d-zero',name:'Deuda',principal:0,paid:0,createdAt:'2026-01-01'});
 assert.throws(()=>E.validateState(debt),/principal inválido/);
 const goal=base();goal.goals.push({id:'g-over',name:'Meta',target:100,saved:101,createdAt:'2026-01-01'});
 assert.throws(()=>E.validateState(goal),/objetivo/);
 const budget=base();budget.budgets.push({id:'b-zero',category:'Comida',month:'2026-02',limit:0});
 assert.throws(()=>E.validateState(budget),/presupuesto/);
 const recurring=base();recurring.recurrences.push({id:'r-zero',type:'expense',accountId:'cash',category:'Renta',amount:0,day:5,startDate:'2026-01-01'});
 assert.throws(()=>E.validateState(recurring),/recurrente/);
});

test('crea deudas y metas con auditoría y sin mutar el estado original',()=>{
 const original=base();
 const withDebt=E.createDebt(original,{id:'debt-new',name:'Préstamo personal',principal:250000,createdAt:'2026-03-01'});
 assert.equal(original.debts.length,0);
 assert.equal(withDebt.debts[0].paid,0);
 assert.equal(withDebt.audit[0].action,'debt.created');
 const withGoal=E.createGoal(withDebt,{id:'goal-new',name:'Fondo emergencia',target:500000,createdAt:'2026-03-02'});
 assert.equal(withGoal.goals[0].saved,0);
 assert.equal(withGoal.audit[1].action,'goal.created');
 assert.throws(()=>E.createDebt(withGoal,{id:'debt-new',name:'Duplicada',principal:100,createdAt:'2026-03-03'}));
 assert.throws(()=>E.createGoal(withGoal,{id:'goal-zero',name:'Cero',target:0,createdAt:'2026-03-03'}));
 assert.throws(()=>E.createDebt(withGoal,{id:'debt-bad',name:'Fecha',principal:100,createdAt:'2026-02-30'}));
});
test('crea y actualiza presupuestos por categoría y mes sin duplicarlos',()=>{
 const original=base();
 const first=E.setBudget(original,{id:'budget-food',category:'Comida',month:'2026-03',limit:50000});
 assert.equal(first.budgets.length,1);
 const updated=E.setBudget(first,{id:'ignored-new-id',category:'Comida',month:'2026-03',limit:60000});
 assert.equal(updated.budgets.length,1);
 assert.equal(updated.budgets[0].id,'budget-food');
 assert.equal(updated.budgets[0].limit,60000);
 assert.equal(original.budgets.length,0);
 assert.throws(()=>E.setBudget(updated,{id:'bad-budget',category:'',month:'2026-03',limit:100}));
 assert.throws(()=>E.setBudget(updated,{id:'bad-budget',category:'Transporte',month:'2026-13',limit:100}));
});
test('registra reglas recurrentes solo si son válidas y no duplica IDs',()=>{
 const original=base();
 const recurrence={id:'rent-monthly',type:'expense',accountId:'cash',category:'Alquiler',amount:45000,day:5,startDate:'2026-03-01'};
 const next=E.addRecurrence(original,recurrence);
 assert.equal(original.recurrences.length,0);
 assert.equal(next.recurrences.length,1);
 assert.throws(()=>E.addRecurrence(next,recurrence));
 assert.throws(()=>E.addRecurrence(next,{...recurrence,id:'bad-day',day:32}));
 assert.throws(()=>E.addRecurrence(next,{...recurrence,id:'bad-account',accountId:'missing'}));
});

test('pago de deuda desde cuenta separa capital e intereses y actualiza deuda atómicamente',()=>{
 let s=base();s=E.createDebt(s,{id:'loan',name:'Préstamo',principal:30000,createdAt:'2026-01-01'});
 const before=E.accountBalances(s);
 const paid=E.payDebtFromAccount(s,'loan','cash',7000,500,'loan-pay-1','2026-03-10');
 assert.equal(E.accountBalances(paid).cash,before.cash-7500);
 assert.equal(paid.debts[0].paid,7000);
 assert.equal(paid.transactions.length,1);
 assert.equal(paid.audit.filter(x=>x.action==='debt.payment').length,1);
 assert.equal(s.debts[0].paid,0);
 assert.throws(()=>E.payDebtFromAccount(paid,'loan','cash',25000,0,'loan-pay-2','2026-03-11'),/supera/);
 assert.throws(()=>E.payDebtFromAccount(paid,'loan','missing',100,0,'loan-pay-3','2026-03-11'));
 assert.equal(paid.debts[0].paid,7000);
});
test('aporte a meta transfiere fondos a cuenta de ahorro y no se contabiliza como gasto',()=>{
 let s=base();s=E.createGoal(s,{id:'emergency',name:'Emergencia',target:20000,createdAt:'2026-01-01'});
 const saved=E.contributeFromAccount(s,'emergency','cash',4000,'goal-save-1','2026-03-12');
 const savingsId='goal-savings-emergency';
 assert.equal(E.accountBalances(saved).cash,96000);
 assert.equal(E.accountBalances(saved)[savingsId],4000);
 assert.equal(saved.goals[0].saved,4000);
 assert.equal(saved.goals[0].savingsAccountId,savingsId);
 assert.equal(saved.accounts.find(a=>a.id===savingsId).kind,'savings');
 assert.equal(saved.transactions[0].type,'transfer');
 assert.equal(saved.transactions[0].toAccountId,savingsId);
 assert.equal(E.monthlyReport(saved,'2026-03','DOP').expense,0);
 assert.equal(E.monthlyReport(saved,'2026-03','DOP').income,0);
 assert.equal(s.goals[0].saved,0);
 assert.equal(s.accounts.length,2);
 assert.throws(()=>E.contributeFromAccount(saved,'emergency','cash',17000,'goal-save-2','2026-03-13'),/supera/);
 assert.throws(()=>E.contributeFromAccount(saved,'emergency','cash',100,'goal-save-1','2026-03-13'));
});

test('revierte ingreso y gasto mediante movimiento compensatorio auditable',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'income-original',type:'income',accountId:'cash',category:'Sueldo',amount:12000,date:'2026-03-01'});
 const reversed=E.reverseTransaction(s,'income-original','income-reversal','2026-03-02','Ingreso duplicado');
 assert.equal(E.accountBalances(reversed).cash,100000);
 assert.equal(reversed.transactions[1].type,'expense');
 assert.equal(reversed.transactions[1].reversalOf,'income-original');
 assert.equal(reversed.audit.at(-1).action,'transaction.reversed');
 assert.throws(()=>E.reverseTransaction(reversed,'income-original','second-reversal','2026-03-03'),/ya fue revertido/);
 assert.equal(s.transactions.length,1);
});
test('revierte transferencia invirtiendo origen y destino',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'transfer-original',type:'transfer',accountId:'cash',toAccountId:'bank',amount:8000,date:'2026-03-01'});
 const reversed=E.reverseTransaction(s,'transfer-original','transfer-reversal','2026-03-02');
 assert.deepEqual(E.accountBalances(reversed),{cash:100000,bank:50000});
 assert.equal(reversed.transactions[1].accountId,'bank');
 assert.equal(reversed.transactions[1].toAccountId,'cash');
 assert.throws(()=>E.reverseTransaction(s,'missing','bad-reversal','2026-03-02'),/inexistente/);
 assert.throws(()=>E.reverseTransaction(s,'transfer-original','bad-date','2026-02-30'));
});

test('impide revertir una reversión y evita duplicar el efecto contable',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'expense-original',type:'expense',accountId:'cash',category:'Comida',amount:2300,date:'2026-03-01'});
 const once=E.reverseTransaction(s,'expense-original','expense-reversal','2026-03-02');
 assert.throws(()=>E.reverseTransaction(once,'expense-reversal','double-reversal','2026-03-03'),/reversión/);
 assert.equal(E.accountBalances(once).cash,100000);
 assert.equal(once.transactions.length,2);
});

test('renombra cuenta conservando identidad, moneda, saldo e historial',()=>{
 const s=base(),renamed=E.renameAccount(s,'cash','Efectivo principal','audit-rename-1','2026-03-01');
 assert.equal(renamed.accounts[0].name,'Efectivo principal');
 assert.equal(renamed.accounts[0].currency,'DOP');
 assert.equal(E.accountBalances(renamed).cash,100000);
 assert.equal(s.accounts[0].name,'Efectivo');
 assert.equal(renamed.audit[0].action,'account.renamed');
 assert.throws(()=>E.renameAccount(renamed,'cash',' ','audit-rename-2','2026-03-02'));
});
test('actualiza principal de deuda y objetivo sin reducirlos por debajo de lo pagado o ahorrado',()=>{
 let s=base();
 s=E.createDebt(s,{id:'loan-edit',name:'Préstamo',principal:20000,createdAt:'2026-01-01'});
 s=E.addDebtPayment(s,'loan-edit',5000,'loan-paid','2026-02-01');
 const debt=E.updateDebtPrincipal(s,'loan-edit',25000,'audit-debt-edit','2026-03-01');
 assert.equal(debt.debts[0].principal,25000);
 assert.equal(debt.debts[0].paid,5000);
 assert.throws(()=>E.updateDebtPrincipal(debt,'loan-edit',4000,'audit-debt-bad','2026-03-02'));
 s=E.createGoal(s,{id:'goal-edit',name:'Viaje',target:10000,createdAt:'2026-01-01'});
 s=E.contribute(s,'goal-edit',3000,'goal-paid','2026-02-01');
 const goal=E.updateGoalTarget(s,'goal-edit',15000,'audit-goal-edit','2026-03-01');
 assert.equal(goal.goals[0].target,15000);
 assert.equal(goal.goals[0].saved,3000);
 assert.throws(()=>E.updateGoalTarget(goal,'goal-edit',2000,'audit-goal-bad','2026-03-02'));
});
test('eliminar presupuesto y regla recurrente conserva transacciones e historial',()=>{
 let s=base();
 s=E.setBudget(s,{id:'food-budget',category:'Comida',month:'2026-03',limit:10000});
 s=E.addRecurrence(s,{id:'rent-rule',type:'expense',accountId:'cash',category:'Alquiler',amount:5000,day:5,startDate:'2026-01-01'});
 s=E.postTransaction(s,{id:'old-rent',type:'expense',accountId:'cash',category:'Alquiler',amount:5000,date:'2026-03-05'});
 const removedBudget=E.removeBudget(s,'Comida','2026-03','audit-budget-remove','2026-03-06');
 assert.equal(removedBudget.budgets.length,0);
 const removedRule=E.removeRecurrence(removedBudget,'rent-rule','audit-rule-remove','2026-03-06');
 assert.equal(removedRule.recurrences.length,0);
 assert.equal(removedRule.transactions.length,1);
 assert.equal(E.accountBalances(removedRule).cash,95000);
 assert.throws(()=>E.removeBudget(removedRule,'Comida','2026-03','audit-budget-again','2026-03-07'));
 assert.throws(()=>E.removeRecurrence(removedRule,'rent-rule','audit-rule-again','2026-03-07'));
});


test('ajuste de saldo registra diferencia como movimiento y no muta el estado previo',()=>{
 let s=base();s=E.postTransaction(s,{id:'before-adjust',type:'expense',accountId:'cash',category:'Comida',amount:2500,date:'2026-04-01'});
 const adjusted=E.adjustAccountBalance(s,'cash',105000,'adjust-1','2026-04-02','Conteo físico de efectivo');
 assert.equal(E.accountBalances(adjusted).cash,105000);
 assert.equal(adjusted.transactions.at(-1).category,'Ajuste de saldo');
 assert.equal(adjusted.transactions.at(-1).note,'Conteo físico de efectivo');
 assert.equal(E.accountBalances(s).cash,97500);
 assert.throws(()=>E.adjustAccountBalance(adjusted,'cash',105000,'adjust-2','2026-04-03','Sin diferencia'),/ya coincide/);
 assert.throws(()=>E.adjustAccountBalance(adjusted,'cash',-1,'adjust-3','2026-04-03','Saldo negativo'));
 assert.throws(()=>E.adjustAccountBalance(adjusted,'cash',100,'adjust-4','2026-02-30','Fecha inválida'));
 assert.throws(()=>E.adjustAccountBalance(adjusted,'cash',100,'adjust-1','2026-04-03','Duplicado'));
});
test('conciliación de tarjeta compara deuda positiva del emisor con saldo contable negativo',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'reconcile-card',name:'Tarjeta',currency:'DOP',openingBalance:0,createdAt:'2026-04-01',kind:'credit_card',creditLimit:50000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'reconcile-card-buy',type:'expense',accountId:'reconcile-card',category:'Compras',amount:25000,date:'2026-04-02'});
 assert.deepEqual(E.reconcile(s,{accountId:'reconcile-card',reportedBalance:25000,date:'2026-04-03'}),{calculated:25000,reported:25000,difference:0,matches:true,accountId:'reconcile-card',date:'2026-04-03'});
 const mismatch=E.recordReconciliation(s,{accountId:'reconcile-card',reportedBalance:27000,date:'2026-04-03'},'audit-card-reconcile');
 assert.equal(mismatch.result.calculated,25000);
 assert.equal(mismatch.result.difference,2000);
 assert.equal(E.accountBalances(mismatch.state)['reconcile-card'],-25000);
 assert.equal(mismatch.state.transactions.length,s.transactions.length);
});
test('conciliación histórica de tarjeta excluye pagos posteriores a la fecha de corte',()=>{
 let s=base();
 s=E.addAccount(s,{id:'historical-card',name:'Tarjeta histórica',currency:'DOP',openingBalance:0,createdAt:'2026-04-01',kind:'credit_card',creditLimit:50000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'historical-card-buy',type:'expense',accountId:'historical-card',category:'Compras',amount:12000,date:'2026-04-02'});
 s=E.postTransaction(s,{id:'historical-card-payment',type:'transfer',accountId:'cash',toAccountId:'historical-card',amount:5000,date:'2026-04-10'});
 assert.deepEqual(E.reconcile(s,{accountId:'historical-card',reportedBalance:12000,date:'2026-04-05'}),{accountId:'historical-card',date:'2026-04-05',calculated:12000,reported:12000,difference:0,matches:true});
 assert.equal(E.reconcile(s,{accountId:'historical-card',reportedBalance:7000,date:'2026-04-10'}).calculated,7000);
});
test('revertir ajuste de saldo conserva su naturaleza y no altera ingresos ni gastos operativos',()=>{
 let s=base();
 s=E.setBudget(s,{id:'adjust-budget',category:'Ajuste de saldo',month:'2026-04',limit:5000});
 const adjusted=E.adjustAccountBalance(s,'cash',105000,'adjust-reversible','2026-04-02','Arqueo corregido');
 assert.equal(E.monthlyReport(adjusted,'2026-04','DOP').income,0);
 assert.equal(E.monthlyReport(adjusted,'2026-04','DOP').expense,0);
 const reversed=E.reverseTransaction(adjusted,'adjust-reversible','adjust-reversal','2026-04-03','Revertir arqueo');
 assert.equal(E.accountBalances(reversed).cash,100000);
 assert.equal(reversed.transactions.at(-1).adjustment,true);
 assert.deepEqual(E.monthlyReport(reversed,'2026-04','DOP'),{month:'2026-04',currency:'DOP',income:0,expense:0,net:0});
 assert.equal(E.budgetStatus(reversed,'2026-04')[0].spent,0);
 assert.throws(()=>E.reverseTransaction(reversed,'adjust-reversible','adjust-reversal-again','2026-04-04'),/ya fue revertido/);
});
test('ajuste de saldo de tarjeta interpreta el objetivo como deuda positiva sin crear ingresos operativos',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'adjust-card',name:'Tarjeta',currency:'DOP',openingBalance:0,createdAt:'2026-04-01',kind:'credit_card',creditLimit:50000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'adjust-card-buy',type:'expense',accountId:'adjust-card',category:'Compras',amount:25000,date:'2026-04-02'});
 const reduced=E.adjustAccountBalance(s,'adjust-card',15000,'adjust-card-credit','2026-04-03','Saldo verificado del emisor');
 assert.equal(E.accountBalances(reduced)['adjust-card'],-15000);
 assert.equal(reduced.transactions.at(-1).type,'income');
 assert.equal(E.monthlyReport(reduced,'2026-04','DOP').income,0);
 const increased=E.adjustAccountBalance(reduced,'adjust-card',18000,'adjust-card-debit','2026-04-04','Corrección de saldo pendiente');
 assert.equal(E.accountBalances(increased)['adjust-card'],-18000);
 assert.equal(increased.transactions.at(-1).type,'expense');
 assert.equal(E.monthlyReport(increased,'2026-04','DOP').expense,25000);
 assert.throws(()=>E.adjustAccountBalance(increased,'adjust-card',18000,'adjust-card-same','2026-04-05','Sin diferencia'),/ya coincide/);
});
test('conciliación calcula saldo a fecha de corte y registra discrepancia sin alterar movimientos',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'rec-income',type:'income',accountId:'bank',category:'Nómina',amount:7000,date:'2026-04-01'});
 s=E.postTransaction(s,{id:'rec-expense',type:'expense',accountId:'bank',category:'Compra',amount:1000,date:'2026-04-10'});
 const check=E.reconcile(s,{accountId:'bank',reportedBalance:57000,date:'2026-04-05'});
 assert.deepEqual(check,{accountId:'bank',date:'2026-04-05',calculated:57000,reported:57000,difference:0,matches:true});
 const debt=E.createDebt(s,{id:'future-reconcile-debt',name:'Préstamo posterior',principal:10000,createdAt:'2026-02-01'});
 const withFuturePayment=E.payDebtFromAccount(debt,'future-reconcile-debt','bank',1000,100,'future-reconcile-payment','2026-04-20');
 assert.deepEqual(E.reconcile(withFuturePayment,{accountId:'bank',reportedBalance:57000,date:'2026-04-05'}),check);
 const mismatch=E.recordReconciliation(s,{accountId:'bank',reportedBalance:55000,date:'2026-04-10'},'audit-reconcile-1');
 assert.equal(mismatch.result.difference,-1000);
 assert.equal(mismatch.state.audit.at(-1).action,'account.reconciled');
 assert.equal(mismatch.state.transactions.length,s.transactions.length);
 assert.equal(E.accountBalances(mismatch.state).bank,56000);
 assert.throws(()=>E.recordReconciliation(mismatch.state,{accountId:'bank',reportedBalance:56000,date:'2026-04-10'},'audit-reconcile-1'),/duplicado/);
 assert.throws(()=>E.reconcile(s,{accountId:'bank',reportedBalance:1,date:'2026-02-30'}),/Fecha/);
 assert.throws(()=>E.reconcile(s,{accountId:'bank',reportedBalance:1,date:'2025-12-31'}),/apertura/);
});
test('conversión entre monedas exige importes explícitos y tasa racional exacta',()=>{
 let s=base();s=E.addAccount(s,{id:'usd',name:'Cuenta USD',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 const fx=E.postCurrencyExchange(s,{id:'fx-valid',fromAccountId:'cash',toAccountId:'usd',fromAmount:10000,toAmount:580,rateNumerator:29,rateDenominator:500,date:'2026-04-01',note:'Cambio documentado'});
 assert.equal(E.accountBalances(fx).cash,90000);
 assert.equal(E.accountBalances(fx).usd,580);
 assert.deepEqual(E.totalByCurrency(fx),{DOP:140000,USD:580});
 assert.equal(E.monthlyReport(fx,'2026-04','DOP').net,0);
 assert.throws(()=>E.postCurrencyExchange(s,{id:'fx-bad-rate',fromAccountId:'cash',toAccountId:'usd',fromAmount:10000,toAmount:600,rateNumerator:29,rateDenominator:500,date:'2026-04-01'}),/tasa/);
 assert.throws(()=>E.postCurrencyExchange(s,{id:'fx-bad-date',fromAccountId:'cash',toAccountId:'usd',fromAmount:10000,toAmount:580,rateNumerator:29,rateDenominator:500,date:'2026-02-30'}));
 assert.throws(()=>E.postCurrencyExchange(fx,{id:'fx-valid',fromAccountId:'cash',toAccountId:'usd',fromAmount:10000,toAmount:580,rateNumerator:29,rateDenominator:500,date:'2026-04-01'}),/duplicado/);
});
test('respaldo restaura historial FX y rechaza datos dañados o versión ajena',()=>{
 let s=base();s=E.addAccount(s,{id:'usd',name:'USD',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 s=E.postCurrencyExchange(s,{id:'fx-backup',fromAccountId:'cash',toAccountId:'usd',fromAmount:5000,toAmount:290,rateNumerator:29,rateDenominator:500,date:'2026-04-01'});
 const restored=E.importBackup(E.exportBackup(s));
 assert.deepEqual(restored,s);
 assert.equal(E.accountBalances(restored).usd,290);
 assert.throws(()=>E.importBackup('{bad json'));
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:99,data:s}),/incompatible/);
 const corrupted=E.exportBackup(s).replace('"toAmount":290','"toAmount":291');
 assert.throws(()=>E.importBackup(corrupted),/tasa/);
});


test('ajustes de saldo afectan caja pero no se contabilizan como ingreso operativo',()=>{
 let s=base();
 s=E.adjustAccountBalance(s,'cash',105000,'report-adjust','2026-04-01','Arqueo');
 assert.deepEqual(E.monthlyReport(s,'2026-04','DOP'),{month:'2026-04',currency:'DOP',income:0,expense:0,net:0});
 assert.equal(E.accountBalances(s).cash,105000);
});


test('revierte conversión con redondeo no reversible matemáticamente sin perder los importes originales',()=>{
 let s=base();s=E.addAccount(s,{id:'usd-round',name:'USD redondeo',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 const fx=E.postCurrencyExchange(s,{id:'fx-round',fromAccountId:'cash',toAccountId:'usd-round',fromAmount:2,toAmount:1,rateNumerator:1,rateDenominator:3,date:'2026-04-01'});
 const reversed=E.reverseTransaction(fx,'fx-round','fx-round-reversal','2026-04-02','Devolución del cambio');
 assert.equal(E.accountBalances(reversed).cash,100000);
 assert.equal(E.accountBalances(reversed)['usd-round'],0);
 assert.equal(reversed.transactions.at(-1).reversalOf,'fx-round');
 assert.throws(()=>E.reverseTransaction(reversed,'fx-round','fx-round-reversal-2','2026-04-03'));
});
test('ajustes de saldo no consumen presupuestos de gastos',()=>{
 let s=base();
 s=E.setBudget(s,{id:'budget-adjust',category:'Ajuste de saldo',month:'2026-04',limit:5000});
 s=E.adjustAccountBalance(s,'cash',95000,'budget-adjust-tx','2026-04-01','Arqueo');
 const status=E.budgetStatus(s,'2026-04')[0];
 assert.equal(status.spent,0);
 assert.equal(status.remaining,5000);
});
test('conversión rechaza misma moneda, tasa cero, importes fuera de rango y cuenta inexistente',()=>{
 let s=base();s=E.addAccount(s,{id:'usd-limits',name:'USD',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 assert.throws(()=>E.postCurrencyExchange(s,{id:'fx-same',fromAccountId:'cash',toAccountId:'bank',fromAmount:100,toAmount:100,rateNumerator:1,rateDenominator:1,date:'2026-04-01'}));
 assert.throws(()=>E.postCurrencyExchange(s,{id:'fx-zero',fromAccountId:'cash',toAccountId:'usd-limits',fromAmount:100,toAmount:100,rateNumerator:0,rateDenominator:1,date:'2026-04-01'}));
 assert.throws(()=>E.postCurrencyExchange(s,{id:'fx-rate-overflow',fromAccountId:'cash',toAccountId:'usd-limits',fromAmount:100,toAmount:100,rateNumerator:'9007199254740992',rateDenominator:1,date:'2026-04-01'}));
 assert.throws(()=>E.postCurrencyExchange(s,{id:'fx-overflow',fromAccountId:'cash',toAccountId:'usd-limits',fromAmount:Number.MAX_SAFE_INTEGER+1,toAmount:100,rateNumerator:1,rateDenominator:1,date:'2026-04-01'}));
 assert.throws(()=>E.postCurrencyExchange(s,{id:'fx-no-account',fromAccountId:'missing',toAccountId:'usd-limits',fromAmount:100,toAmount:100,rateNumerator:1,rateDenominator:1,date:'2026-04-01'}));
});


test('ajuste de saldo no puede fecharse antes del último movimiento de la cuenta',()=>{
 let s=base();s=E.postTransaction(s,{id:'chronology-base',type:'income',accountId:'cash',category:'Ingreso',amount:1000,date:'2026-04-10'});
 assert.throws(()=>E.adjustAccountBalance(s,'cash',102000,'chronology-adjust','2026-04-09','Corrección'),/preceder/);
});
test('la validación de respaldo rechaza reversiones huérfanas o inconsistentes',()=>{
 let s=base();s=E.postTransaction(s,{id:'history-income',type:'income',accountId:'cash',category:'Trabajo',amount:1000,date:'2026-04-01'});
 const corrupt=structuredClone(s);
 corrupt.transactions.push({id:'orphan-reversal',type:'expense',accountId:'cash',category:'Trabajo',amount:1000,date:'2026-04-02',reversalOf:'missing-original'});
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:corrupt}),/reversión/);
});


test('transferencias y conversiones no permiten usar fondos superiores al saldo de origen',()=>{
 let s=base();s=E.addAccount(s,{id:'funds-usd',name:'USD fondos',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 assert.throws(()=>E.postTransaction(s,{id:'over-transfer',type:'transfer',accountId:'cash',toAccountId:'bank',amount:100001,date:'2026-04-01'}),/Fondos insuficientes/);
 assert.throws(()=>E.postCurrencyExchange(s,{id:'over-fx',fromAccountId:'cash',toAccountId:'funds-usd',fromAmount:100001,toAmount:5800,rateNumerator:29,rateDenominator:500,date:'2026-04-01'}),/Fondos insuficientes/);
 assert.equal(E.accountBalances(s).cash,100000);
});


test('rechaza desbordamiento agregado al registrar o importar movimientos',()=>{
 let s=E.createState();s.accounts.push({id:'near-limit',name:'Límite',currency:'DOP',openingBalance:Number.MAX_SAFE_INTEGER,createdAt:'2026-01-01'});
 assert.throws(()=>E.postTransaction(s,{id:'overflow-post',type:'income',accountId:'near-limit',category:'Ingreso',amount:1,date:'2026-04-01'}),/seguro|desbordamiento/i);
 const corrupt=structuredClone(s);corrupt.transactions.push({id:'overflow-import',type:'income',accountId:'near-limit',category:'Ingreso',amount:1,date:'2026-04-01'});
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:corrupt}),/seguro|desbordamiento/i);
});

test('calendario de deuda calcula principal, interés simple mensual y vencimientos sin errores de redondeo',()=>{
 let s=base();
 s=E.createDebt(s,{id:'loan-schedule',name:'Préstamo calendario',principal:10000,createdAt:'2026-01-01',annualRateBps:1200,installments:3,firstDueDate:'2026-01-31'});
 const schedule=E.debtSchedule(s.debts[0]);
 assert.deepEqual(schedule.rows.map(x=>x.dueDate),['2026-01-31','2026-02-28','2026-03-31']);
 assert.deepEqual(schedule.rows.map(x=>x.principal),[3333,3333,3334]);
 assert.deepEqual(schedule.rows.map(x=>x.interest),[100,67,33]);
 assert.equal(schedule.totalPrincipal,10000);
 assert.equal(schedule.totalInterest,200);
 assert.equal(schedule.totalPayment,10200);
 assert.equal(schedule.remainingBalance,0);
 assert.equal(s.debts[0].paid,0);
});
test('calendario de deuda refleja principal pendiente y rechaza configuración incompleta',()=>{
 const debt={id:'loan-open',name:'Préstamo',principal:12000,paid:4000,createdAt:'2026-01-01',annualRateBps:0,installments:4,firstDueDate:'2026-04-15'};
 const schedule=E.debtSchedule(debt);
 assert.equal(schedule.remainingBalance,0);
 assert.equal(schedule.totalPrincipal,8000);
 assert.equal(schedule.totalInterest,0);
 assert.equal(schedule.rows.length,3);
 let s=base();
 assert.throws(()=>E.createDebt(s,{id:'bad-loan',name:'Incompleto',principal:10000,createdAt:'2026-01-01',annualRateBps:1200}),/Calendario/);
 assert.throws(()=>E.debtSchedule({...debt,annualRateBps:-1}),/calendario/);
});


test('pago de deuda separa capital de intereses en caja, deuda, reportes y respaldo',()=>{
 let s=base();
 s=E.createDebt(s,{id:'loan-split',name:'Préstamo separado',principal:20000,createdAt:'2026-04-01'});
 const paid=E.payDebtFromAccount(s,'loan-split','cash',3000,250,'loan-split-payment','2026-04-12');
 assert.equal(E.accountBalances(paid).cash,96750);
 assert.equal(paid.debts[0].paid,3000);
 assert.deepEqual(E.monthlyReport(paid,'2026-04','DOP'),{month:'2026-04',currency:'DOP',income:0,expense:250,net:-250});
 assert.equal(paid.transactions.at(-1).type,'debt_payment');
 assert.equal(paid.transactions.at(-1).amount,3250);
 assert.equal(paid.transactions.at(-1).principalAmount,3000);
 assert.equal(paid.transactions.at(-1).interestAmount,250);
 const restored=E.importBackup(E.exportBackup(paid));
 assert.deepEqual(restored,paid);
 assert.equal(E.accountBalances(restored).cash,96750);
 assert.throws(()=>E.payDebtFromAccount(paid,'loan-split','cash',18000,0,'loan-split-overpay','2026-04-13'),/capital pagado/);
 assert.throws(()=>E.payDebtFromAccount(paid,'missing','cash',1,0,'loan-split-missing','2026-04-13'),/inexistente/);
});
test('presupuesto de intereses de deuda cuenta solo el coste financiero',()=>{
 let s=base();
 s=E.createDebt(s,{id:'loan-budget',name:'Préstamo presupuesto',principal:10000,createdAt:'2026-04-01'});
 s=E.setBudget(s,{id:'interest-budget',category:'Intereses de deuda',month:'2026-04',limit:1000});
 s=E.payDebtFromAccount(s,'loan-budget','cash',2000,350,'loan-budget-payment','2026-04-12');
 const status=E.budgetStatus(s,'2026-04')[0];
 assert.equal(status.spent,350);
 assert.equal(status.remaining,650);
});


test('tarjeta de crédito controla límite, utilización y pagos como transferencias sin duplicar gastos',()=>{
 let s=base();
 s=E.addAccount(s,{id:'card-main',name:'Visa',currency:'DOP',openingBalance:0,createdAt:'2026-04-01',kind:'credit_card',creditLimit:50000,statementClosingDay:25,paymentDueDay:10});
 const status0=E.creditCardStatus(s,'card-main');
 assert.equal(status0.owed,0);
 assert.equal(status0.available,50000);
 assert.equal(status0.utilizationBps,0);
 const purchase=E.postTransaction(s,{id:'card-purchase-1',type:'expense',accountId:'card-main',category:'Compras',amount:12000,date:'2026-04-05',note:'Compra con tarjeta'});
 assert.equal(E.accountBalances(purchase)['card-main'],-12000);
 const status1=E.creditCardStatus(purchase,'card-main');
 assert.equal(status1.owed,12000);
 assert.equal(status1.available,38000);
 assert.equal(status1.utilizationBps,2400);
 const payment=E.postTransaction(purchase,{id:'card-payment-1',type:'transfer',accountId:'cash',toAccountId:'card-main',amount:5000,date:'2026-04-12',note:'Pago tarjeta'});
 assert.equal(E.accountBalances(payment)['card-main'],-7000);
 assert.equal(E.creditCardStatus(payment,'card-main').available,43000);
 assert.equal(E.monthlyReport(payment,'2026-04','DOP').expense,12000);
 assert.throws(()=>E.postTransaction(payment,{id:'card-over-limit',type:'expense',accountId:'card-main',category:'Compras',amount:44000,date:'2026-04-13'}),/crédito disponible/);
 assert.equal(E.accountBalances(payment)['card-main'],-7000);
 assert.throws(()=>E.addAccount(base(),{id:'bad-card',name:'Tarjeta',currency:'DOP',createdAt:'2026-04-01',kind:'credit_card',creditLimit:0,statementClosingDay:25,paymentDueDay:10}),/Configuración de tarjeta/);
});


test('revertir pago de deuda restaura caja, capital e intereses sin duplicar la reversión',()=>{
 let s=base();
 s=E.createDebt(s,{id:'loan-reversal',name:'Préstamo reversible',principal:20000,createdAt:'2026-04-01'});
 s=E.setBudget(s,{id:'interest-reversal-budget',category:'Intereses de deuda',month:'2026-04',limit:1000});
 const paid=E.payDebtFromAccount(s,'loan-reversal','cash',3000,250,'loan-reversal-payment','2026-04-12');
 assert.equal(E.accountBalances(paid).cash,96750);
 assert.equal(paid.debts[0].paid,3000);
 assert.equal(E.monthlyReport(paid,'2026-04','DOP').expense,250);
 assert.equal(E.budgetStatus(paid,'2026-04')[0].spent,250);
 const reversed=E.reverseTransaction(paid,'loan-reversal-payment','loan-reversal-entry','2026-04-13','Pago registrado por error');
 assert.equal(reversed.transactions.at(-1).type,'debt_payment_reversal');
 assert.equal(reversed.transactions.at(-1).reversalOf,'loan-reversal-payment');
 assert.equal(E.accountBalances(reversed).cash,100000);
 assert.equal(reversed.debts[0].paid,0);
 assert.equal(E.monthlyReport(reversed,'2026-04','DOP').expense,0);
 assert.equal(E.monthlyReport(reversed,'2026-04','DOP').net,0);
 assert.equal(E.budgetStatus(reversed,'2026-04')[0].spent,0);
 assert.equal(reversed.audit.at(-1).action,'debt.payment.reversed');
 const restored=E.importBackup(E.exportBackup(reversed));
 assert.deepEqual(restored,reversed);
 assert.equal(E.accountBalances(restored).cash,100000);
 assert.throws(()=>E.reverseTransaction(reversed,'loan-reversal-payment','loan-reversal-entry-2','2026-04-14'),/ya fue revertido/);
 assert.throws(()=>E.reverseTransaction(paid,'loan-reversal-payment','loan-reversal-entry-bad-date','2026-04-11'),/fecha/);
});

test('respaldo rechaza reversión de pago de deuda alterada o sin movimiento original',()=>{
 let s=base();
 s=E.createDebt(s,{id:'loan-reversal-invalid',name:'Préstamo',principal:10000,createdAt:'2026-04-01'});
 s=E.payDebtFromAccount(s,'loan-reversal-invalid','cash',1000,100,'loan-reversal-invalid-payment','2026-04-12');
 const reversed=E.reverseDebtPayment(s,'loan-reversal-invalid-payment','loan-reversal-invalid-entry','2026-04-13');
 const corrupt=structuredClone(reversed);
 corrupt.transactions.at(-1).interestAmount=99;
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:corrupt}),/Pago de deuda inválido|inconsistente/);
 const orphan=structuredClone(reversed);
 orphan.transactions.at(-1).reversalOf='missing-payment';
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:orphan}),/reversión/);
});


test('estado de cuenta de tarjeta delimita ciclo, separa compras, pagos y créditos',()=>{
 let s=base();
 s=E.addAccount(s,{id:'card-statement',name:'Visa',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:100000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'card-before-cycle',type:'expense',accountId:'card-statement',category:'Compras',amount:7000,date:'2026-03-25'});
 s=E.postTransaction(s,{id:'card-cycle-purchase-1',type:'expense',accountId:'card-statement',category:'Compras',amount:10000,date:'2026-03-26'});
 s=E.postTransaction(s,{id:'card-cycle-payment',type:'transfer',accountId:'bank',toAccountId:'card-statement',amount:5000,date:'2026-04-12'});
 s=E.postTransaction(s,{id:'card-cycle-refund',type:'income',accountId:'card-statement',category:'Devolución',amount:1000,date:'2026-04-15'});
 s=E.postTransaction(s,{id:'card-cycle-purchase-2',type:'expense',accountId:'card-statement',category:'Compras',amount:20000,date:'2026-04-25'});
 s=E.postTransaction(s,{id:'card-next-cycle-purchase',type:'expense',accountId:'card-statement',category:'Compras',amount:9000,date:'2026-04-26'});
 const before=structuredClone(s),statement=E.creditCardStatement(s,'card-statement','2026-04');
 assert.deepEqual(statement,{accountId:'card-statement',currency:'DOP',closingMonth:'2026-04',periodStart:'2026-03-26',closingDate:'2026-04-25',paymentDueDate:'2026-05-10',previousBalance:7000,purchases:30000,credits:1000,payments:5000,closingBalance:31000});
 assert.deepEqual(s,before);
 assert.equal(E.monthlyReport(s,'2026-04','DOP').expense,29000);
});

test('tarjeta conecta compras, presupuesto, estado de cuenta, pago y reversión sin duplicar gastos',()=>{
 let s=base();
 s=E.addAccount(s,{id:'card-integrated',name:'Visa integrada',currency:'DOP',openingBalance:0,createdAt:'2026-04-01',kind:'credit_card',creditLimit:50000,statementClosingDay:25,paymentDueDay:10});
 s=E.setBudget(s,{id:'budget-card-integrated',category:'Compras',month:'2026-04',currency:'DOP',limit:20000},'audit-budget-card-integrated','2026-04-01');
 s=E.postTransaction(s,{id:'card-integrated-purchase',type:'expense',accountId:'card-integrated',category:'Compras',amount:12000,date:'2026-04-05',note:'Compra con Visa'});
 assert.equal(E.budgetStatus(s,'2026-04').find(x=>x.category==='Compras').spent,12000);
 assert.equal(E.monthlyReport(s,'2026-04','DOP').expense,12000);
 s=E.postTransaction(s,{id:'card-integrated-payment',type:'transfer',accountId:'cash',toAccountId:'card-integrated',amount:5000,date:'2026-04-12',note:'Pago Visa'});
 let statement=E.creditCardStatement(s,'card-integrated','2026-04');
 assert.equal(statement.purchases,12000);
 assert.equal(statement.payments,5000);
 assert.equal(statement.closingBalance,7000);
 assert.equal(E.budgetStatus(s,'2026-04').find(x=>x.category==='Compras').spent,12000);
 assert.equal(E.monthlyReport(s,'2026-04','DOP').expense,12000);
 s=E.reverseTransaction(s,'card-integrated-payment','card-integrated-payment-reversal','2026-04-13','Reversión de pago duplicado');
 statement=E.creditCardStatement(s,'card-integrated','2026-04');
 assert.equal(statement.payments,0);
 assert.equal(statement.closingBalance,12000);
 assert.equal(E.budgetStatus(s,'2026-04').find(x=>x.category==='Compras').spent,12000);
 assert.equal(E.monthlyReport(s,'2026-04','DOP').expense,12000);
 assert.equal(E.accountBalances(s)['card-integrated'],-12000);
});

test('estado de cuenta ajusta cortes de día 31 en febrero y vencimiento al mes siguiente',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'card-feb',name:'Mastercard',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:50000,statementClosingDay:31,paymentDueDay:5});
 s=E.postTransaction(s,{id:'card-jan-charge',type:'expense',accountId:'card-feb',category:'Compras',amount:1000,date:'2026-01-30'});
 s=E.postTransaction(s,{id:'card-feb-charge',type:'expense',accountId:'card-feb',category:'Compras',amount:2000,date:'2026-02-28'});
 s=E.postTransaction(s,{id:'card-mar-charge',type:'expense',accountId:'card-feb',category:'Compras',amount:3000,date:'2026-03-01'});
 const statement=E.creditCardStatement(s,'card-feb','2026-02');
 assert.equal(statement.periodStart,'2026-02-01');
 assert.equal(statement.closingDate,'2026-02-28');
 assert.equal(statement.paymentDueDate,'2026-03-05');
 assert.equal(statement.previousBalance,1000);
 assert.equal(statement.purchases,2000);
 assert.equal(statement.closingBalance,3000);
 assert.throws(()=>E.creditCardStatement(s,'card-feb','2025-12'),/precede a la apertura/);
 assert.throws(()=>E.creditCardStatement(s,'missing-card','2026-02'),/inexistente/);
 assert.throws(()=>E.creditCardStatement(s,'card-feb','2026-13'),/Mes de corte/);
});


test('reversión de transferencia exige que el importe completo siga disponible en destino',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'source',name:'Origen',currency:'DOP',openingBalance:50000,createdAt:'2026-01-01'});
 s=E.addAccount(s,{id:'destination',name:'Destino',currency:'DOP',openingBalance:0,createdAt:'2026-01-01'});
 const transfer=E.postTransaction(s,{id:'transfer-reversible',type:'transfer',accountId:'source',toAccountId:'destination',amount:20000,date:'2026-04-01'});
 const reversed=E.reverseTransaction(transfer,'transfer-reversible','transfer-reversal-ok','2026-04-02');
 assert.equal(E.accountBalances(reversed).source,50000);
 assert.equal(E.accountBalances(reversed).destination,0);
 assert.equal(reversed.transactions.at(-1).reversalOf,'transfer-reversible');
 const partiallySpent=E.postTransaction(transfer,{id:'destination-spend-partial',type:'expense',accountId:'destination',category:'Compra',amount:5000,date:'2026-04-02'});
 const before=structuredClone(partiallySpent);
 assert.throws(()=>E.reverseTransaction(partiallySpent,'transfer-reversible','transfer-reversal-partial','2026-04-03'),/Fondos insuficientes/);
 assert.deepEqual(partiallySpent,before);
 const fullySpent=E.postTransaction(transfer,{id:'destination-spend-full',type:'expense',accountId:'destination',category:'Compra',amount:20000,date:'2026-04-02'});
 assert.throws(()=>E.reverseTransaction(fullySpent,'transfer-reversible','transfer-reversal-full','2026-04-03'),/Fondos insuficientes/);
 assert.equal(E.accountBalances(fullySpent).destination,0);
});

test('reversión de conversión exige el importe recibido íntegro y conserva tasa e importes',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'dop',name:'DOP',currency:'DOP',openingBalance:50000,createdAt:'2026-01-01'});
 s=E.addAccount(s,{id:'usd',name:'USD',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 const fx=E.postCurrencyExchange(s,{id:'fx-reversible',fromAccountId:'dop',toAccountId:'usd',fromAmount:10000,toAmount:580,rateNumerator:29,rateDenominator:500,date:'2026-04-01'});
 const reversed=E.reverseTransaction(fx,'fx-reversible','fx-reversal-ok','2026-04-02');
 assert.equal(E.accountBalances(reversed).dop,50000);
 assert.equal(E.accountBalances(reversed).usd,0);
 assert.equal(reversed.transactions.at(-1).amount,580);
 assert.equal(reversed.transactions.at(-1).toAmount,10000);
 assert.equal(reversed.transactions.at(-1).rateNumerator,'500');
 assert.equal(reversed.transactions.at(-1).rateDenominator,'29');
 const alteredRate=structuredClone(reversed);alteredRate.transactions.at(-1).rateNumerator='1';
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:alteredRate}),/tasas o cuentas/);
 const spent=E.postTransaction(fx,{id:'usd-spent',type:'expense',accountId:'usd',category:'Compra',amount:100,date:'2026-04-02'});
 assert.throws(()=>E.reverseTransaction(spent,'fx-reversible','fx-reversal-spent','2026-04-03'),/Fondos insuficientes/);
 assert.equal(E.accountBalances(spent).usd,480);
});

test('revertir un pago de tarjeta respeta el límite de crédito al devolver la deuda',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'cash-pay',name:'Efectivo',currency:'DOP',openingBalance:20000,createdAt:'2026-01-01'});
 s=E.addAccount(s,{id:'card-pay',name:'Tarjeta',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:10000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'card-purchase-reversal-test',type:'expense',accountId:'card-pay',category:'Compras',amount:8000,date:'2026-04-01'});
 s=E.postTransaction(s,{id:'card-payment-reversal-test',type:'transfer',accountId:'cash-pay',toAccountId:'card-pay',amount:5000,date:'2026-04-02'});
 assert.equal(E.accountBalances(s)['card-pay'],-3000);
 const reversed=E.reverseTransaction(s,'card-payment-reversal-test','card-payment-reversal-entry','2026-04-03');
 assert.equal(E.accountBalances(reversed)['card-pay'],-8000);
 assert.equal(E.creditCardStatus(reversed,'card-pay').available,2000);
 assert.throws(()=>E.reverseTransaction(reversed,'card-payment-reversal-test','card-payment-reversal-entry-2','2026-04-03'),/ya fue revertido/);
});


test('restauración rechaza historial manipulado que revierte fondos ya gastados',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'backup-source',name:'Origen',currency:'DOP',openingBalance:30000,createdAt:'2026-01-01'});
 s=E.addAccount(s,{id:'backup-destination',name:'Destino',currency:'DOP',openingBalance:0,createdAt:'2026-01-01'});
 s=E.postTransaction(s,{id:'backup-transfer',type:'transfer',accountId:'backup-source',toAccountId:'backup-destination',amount:20000,date:'2026-04-01'});
 s=E.postTransaction(s,{id:'backup-spend',type:'expense',accountId:'backup-destination',category:'Compra',amount:15000,date:'2026-04-02'});
 const corrupt=structuredClone(s);
 corrupt.transactions.push({id:'backup-fake-reversal',type:'transfer',accountId:'backup-destination',toAccountId:'backup-source',amount:20000,date:'2026-04-03',reversalOf:'backup-transfer'});
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:corrupt}),/fondos insuficientes/i);
 assert.equal(E.accountBalances(s)['backup-destination'],5000);
});


test('valida fondos de transferencias por fecha y no por orden de inserción',()=>{let valid=base();valid=E.postTransaction(valid,{id:'historical-transfer',type:'transfer',accountId:'cash',toAccountId:'bank',amount:80000,date:'2026-02-02'});valid=E.postTransaction(valid,{id:'backdated-income',type:'income',accountId:'cash',category:'Ingreso anterior',amount:30000,date:'2026-02-01'});assert.deepEqual(E.accountBalances(valid),{cash:50000,bank:130000});let invalid=base();invalid=E.postTransaction(invalid,{id:'future-income',type:'income',accountId:'cash',category:'Ingreso futuro',amount:50000,date:'2026-02-03'});assert.throws(()=>E.postTransaction(invalid,{id:'premature-transfer',type:'transfer',accountId:'cash',toAccountId:'bank',amount:120000,date:'2026-02-02'}),/fondos insuficientes/);});


test('rechaza movimientos anteriores a la apertura de las cuentas',()=>{let s=E.createState();s=E.addAccount(s,{id:'new-cash',name:'Efectivo nuevo',currency:'DOP',openingBalance:10000,createdAt:'2026-02-01'});assert.throws(()=>E.postTransaction(s,{id:'before-opening-income',type:'income',accountId:'new-cash',category:'Sueldo',amount:1000,date:'2026-01-31'}),/precede a la apertura/);s=E.addAccount(s,{id:'later-bank',name:'Banco posterior',currency:'DOP',openingBalance:0,createdAt:'2026-03-01'});assert.throws(()=>E.postTransaction(s,{id:'before-destination-opening',type:'transfer',accountId:'new-cash',toAccountId:'later-bank',amount:1000,date:'2026-02-28'}),/cuenta de destino/);const corrupt=E.createState();corrupt.accounts.push({id:'old-account',name:'Cuenta',currency:'DOP',openingBalance:0,createdAt:'2026-02-01'});corrupt.transactions.push({id:'corrupt-old-income',type:'income',accountId:'old-account',category:'Ingreso',amount:100,date:'2026-01-31'});assert.throws(()=>E.importBackup(E.exportBackupUnchecked?E.exportBackupUnchecked(corrupt):{app:'MiSueldo',schema:1,data:corrupt}),/precede a la apertura/);});

test('valida que el capital pagado coincida con el historial y que ningún pago preceda a la deuda',()=>{
 let s=base();
 s=E.createDebt(s,{id:'ledger-loan',name:'Préstamo auditado',principal:30000,createdAt:'2026-02-01'});
 const paid=E.payDebtFromAccount(s,'ledger-loan','cash',7000,500,'ledger-loan-payment','2026-03-10');
 assert.equal(paid.debts[0].paid,7000);
 const tampered=structuredClone(paid);
 tampered.debts[0].paid=8000;
 assert.throws(()=>E.importBackup({app:'MiSueldo',schema:E.SCHEMA,data:tampered}),/no coincide con su historial/);
 assert.throws(()=>E.postTransaction(s,{id:'early-debt-payment',type:'debt_payment',debtId:'ledger-loan',accountId:'cash',category:'Intereses de deuda',principalAmount:500,interestAmount:100,amount:600,date:'2026-01-31'}),/anterior a su creación/);
 assert.throws(()=>E.addDebtPayment(s,'ledger-loan',500,'early-legacy-payment','2026-01-31'),/precede a su creación/);
 const reversed=E.reverseDebtPayment(paid,'ledger-loan-payment','ledger-loan-reversal','2026-03-11');
 assert.equal(reversed.debts[0].paid,0);
 assert.equal(E.importBackup(E.exportBackup(reversed)).debts[0].paid,0);
});

test('los reportes netean reversiones según el tipo de movimiento original',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'expense-to-reverse',type:'expense',accountId:'cash',category:'Comida',amount:5000,date:'2026-04-02'});
 s=E.reverseTransaction(s,'expense-to-reverse','expense-reversed','2026-04-03');
 s=E.postTransaction(s,{id:'income-to-reverse',type:'income',accountId:'cash',category:'Sueldo',amount:8000,date:'2026-04-04'});
 s=E.reverseTransaction(s,'income-to-reverse','income-reversed','2026-04-05');
 assert.deepEqual(E.monthlyReport(s,'2026-04','DOP'),{month:'2026-04',currency:'DOP',income:0,expense:0,net:0});
});
test('los presupuestos separan monedas y descuentan reversiones de gastos',()=>{
 let s=base();
 s=E.addAccount(s,{id:'usd',name:'Cuenta USD',currency:'USD',openingBalance:50000,createdAt:'2026-01-01'});
 s=E.postTransaction(s,{id:'food-dop',type:'expense',accountId:'cash',category:'Comida',amount:5000,date:'2026-04-02'});
 s=E.reverseTransaction(s,'food-dop','food-dop-reversed','2026-04-03');
 s=E.postTransaction(s,{id:'food-usd',type:'expense',accountId:'usd',category:'Comida',amount:3000,date:'2026-04-04'});
 s=E.setBudget(s,{id:'budget-dop',category:'Comida',month:'2026-04',currency:'DOP',limit:10000});
 s=E.setBudget(s,{id:'budget-usd',category:'Comida',month:'2026-04',currency:'USD',limit:5000});
 const status=E.budgetStatus(s,'2026-04').sort((a,b)=>a.currency.localeCompare(b.currency));
 assert.deepEqual(status.map(x=>[x.currency,x.spent,x.remaining]),[['DOP',0,10000],['USD',3000,2000]]);
 assert.equal(s.budgets.length,2);
 const updated=E.setBudget(s,{id:'new-id',category:'Comida',month:'2026-04',currency:'USD',limit:7000});
 assert.equal(updated.budgets.length,2);
 assert.equal(updated.budgets.find(x=>x.currency==='USD').limit,7000);
});

test('el reporte mensual desglosa categorías y refleja reversión en la categoría original',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'salary-cat',type:'income',accountId:'cash',category:'Sueldo',amount:90000,date:'2026-05-01'});
 s=E.postTransaction(s,{id:'food-cat',type:'expense',accountId:'cash',category:'Alimentación',amount:12000,date:'2026-05-02'});
 s=E.reverseTransaction(s,'food-cat','food-cat-reverse','2026-05-03');
 s=E.postTransaction(s,{id:'transport-cat',type:'expense',accountId:'cash',category:'Transporte',amount:3000,date:'2026-05-04'});
 const report=E.monthlyReportByCategory(s,'2026-05','DOP');
 assert.equal(report.income,90000);
 assert.equal(report.expense,3000);
 assert.deepEqual(report.incomeCategories,[{category:'Sueldo',amount:90000}]);
 assert.deepEqual(report.expenseCategories,[{category:'Transporte',amount:3000}]);
});


test('validateState rechaza dos movimientos con la misma ocurrencia recurrente',()=>{
 const state=E.createState();
 const withAccount=E.addAccount(state,{id:'rec-key-cash',name:'Efectivo',currency:'DOP',openingBalance:1000,createdAt:'2026-01-01',kind:'cash'});
 const duplicate=JSON.parse(JSON.stringify(withAccount));
 duplicate.transactions=[
  {id:'rec-one',type:'expense',accountId:'rec-key-cash',category:'Internet',amount:100,date:'2026-02-01',recurrenceKey:'rule-1@2026-02-01'},
  {id:'rec-two',type:'expense',accountId:'rec-key-cash',category:'Internet',amount:100,date:'2026-02-01',recurrenceKey:'rule-1@2026-02-01'}
 ];
 assert.throws(()=>E.validateState(duplicate),/Clave de movimiento recurrente duplicada/);
});
test('los movimientos recurrentes alimentan presupuesto, reporte y cierre mensual',()=>{
 let state=base();
 state=E.setBudget(state,{id:'rec-budget-may',category:'Internet',month:'2026-05',currency:'DOP',limit:3000});
 state=E.addRecurrence(state,{id:'rec-internet-may',type:'expense',accountId:'cash',category:'Internet',amount:2500,startDate:'2026-05-01',frequency:'monthly',day:5});
 const generated=E.generateRecurring(state,'2026-05');
 assert.equal(generated.created,1);
 const report=E.monthlyReportByCategory(generated.state,'2026-05','DOP');
 assert.equal(report.expense,2500);
 assert.deepEqual(report.expenseCategories,[{category:'Internet',amount:2500}]);
 assert.equal(E.budgetStatus(generated.state,'2026-05').find(b=>b.category==='Internet').spent,2500);
 const closed=E.closeMonth(generated.state,'2026-05','DOP','close-recurring-may','2026-05-31');
 assert.equal(closed.monthlyClosures[0].snapshot.report.expense,2500);
 assert.equal(closed.monthlyClosures[0].snapshot.budgets.find(b=>b.category==='Internet').spent,2500);
});
test('la creación de una regla recurrente queda conectada a la auditoría',()=>{
 let state=E.createState();
 state=E.addAccount(state,{id:'audited-rec-cash',name:'Efectivo',currency:'DOP',openingBalance:5000,createdAt:'2026-01-01',kind:'cash'});
 state=E.addRecurrence(state,{id:'audited-rec',type:'expense',accountId:'audited-rec-cash',category:'Internet',amount:500,startDate:'2026-02-01',frequency:'monthly'},'audit-rec-created','2026-02-01');
 assert.deepEqual(state.audit.find(a=>a.id==='audit-rec-created'),{id:'audit-rec-created',action:'recurrence.created',entityId:'audited-rec',date:'2026-02-01',amount:500,frequency:'monthly'});
 assert.equal(E.validateState(state),true);
});
test('las recurrencias admiten frecuencias diaria, semanal, quincenal, mensual e intervalo personalizado',()=>{
 let state=E.createState();
 state=E.addAccount(state,{id:'recurrence-schedule-cash',name:'Efectivo',currency:'DOP',openingBalance:100000,createdAt:'2026-01-01',kind:'cash'});
 const rules=[
  {id:'daily-rule',type:'expense',accountId:'recurrence-schedule-cash',category:'Diario',amount:100,frequency:'daily',interval:3,startDate:'2026-02-01'},
  {id:'weekly-rule',type:'expense',accountId:'recurrence-schedule-cash',category:'Semanal',amount:100,frequency:'weekly',interval:1,startDate:'2026-02-02'},
  {id:'biweekly-rule',type:'expense',accountId:'recurrence-schedule-cash',category:'Quincenal',amount:100,frequency:'biweekly',startDate:'2026-02-01'},
  {id:'monthly-rule',type:'expense',accountId:'recurrence-schedule-cash',category:'Mensual',amount:100,frequency:'monthly',interval:2,day:15,startDate:'2026-01-15'},
  {id:'custom-rule',type:'expense',accountId:'recurrence-schedule-cash',category:'Personalizada',amount:100,frequency:'custom',interval:2,unit:'week',startDate:'2026-02-01'}
 ];
 for(const rule of rules)state=E.addRecurrence(state,rule);
 const feb=E.generateRecurring(state,'2026-02');
 const dates=(id)=>feb.state.transactions.filter(t=>t.recurrenceKey?.startsWith(id+'@')).map(t=>t.date);
 assert.deepEqual(dates('daily-rule'),['2026-02-01','2026-02-04','2026-02-07','2026-02-10','2026-02-13','2026-02-16','2026-02-19','2026-02-22','2026-02-25','2026-02-28']);
 assert.deepEqual(dates('weekly-rule'),['2026-02-02','2026-02-09','2026-02-16','2026-02-23']);
 assert.deepEqual(dates('biweekly-rule'),['2026-02-01','2026-02-15']);
 assert.deepEqual(dates('monthly-rule'),[]);
 assert.deepEqual(dates('custom-rule'),['2026-02-01','2026-02-15']);
 assert.equal(E.generateRecurring(feb.state,'2026-02').created,0);
 const march=E.generateRecurring(feb.state,'2026-03');
 assert.deepEqual(march.state.transactions.filter(t=>t.recurrenceKey?.startsWith('monthly-rule@')).map(t=>t.date),['2026-03-15']);
});

test('los ingresos recurrentes del mismo día se registran antes que los gastos dependientes',()=>{
 let state=E.createState();
 state=E.addAccount(state,{id:'same-day-cash',name:'Efectivo',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'cash'});
 state=E.addRecurrence(state,{id:'z-income',type:'income',accountId:'same-day-cash',category:'Sueldo',amount:5000,frequency:'daily',startDate:'2026-02-10',interval:1});
 state=E.addRecurrence(state,{id:'a-expense',type:'expense',accountId:'same-day-cash',category:'Alquiler',amount:3000,frequency:'daily',startDate:'2026-02-10',interval:1});
 const result=E.generateRecurring(state,'2026-02');
 assert.equal(result.created,38);
 const sameDay=result.state.transactions.filter(t=>t.date==='2026-02-10');
 assert.deepEqual(sameDay.map(t=>t.type),['income','expense']);
 assert.equal(E.accountBalances(result.state)['same-day-cash'],38000);
});
test('la frecuencia personalizada mensual respeta intervalos y ancla sin deriva de fin de mes',()=>{
 let state=E.createState();
 state=E.addAccount(state,{id:'custom-month-cash',name:'Efectivo',currency:'DOP',openingBalance:100000,createdAt:'2026-01-01',kind:'cash'});
 state=E.addRecurrence(state,{id:'custom-month-rule',type:'expense',accountId:'custom-month-cash',category:'Mantenimiento',amount:100,frequency:'custom',interval:2,unit:'month',startDate:'2026-01-31'});
 const feb=E.generateRecurring(state,'2026-02');
 assert.equal(feb.created,0);
 const mar=E.generateRecurring(feb.state,'2026-03');
 assert.deepEqual(mar.state.transactions.map(t=>t.date),['2026-03-31']);
 const may=E.generateRecurring(mar.state,'2026-05');
 assert.deepEqual(may.state.transactions.filter(t=>t.date.startsWith('2026-05')).map(t=>t.date),['2026-05-31']);
});
test('las reglas recurrentes no generan movimientos anteriores a su fecha real de inicio',()=>{
 let s=base();
 s=E.addRecurrence(s,{id:'midmonth-rule',type:'income',accountId:'cash',category:'Trabajo independiente',amount:25000,day:5,startDate:'2026-06-20',name:'Primer cobro'});
 const june=E.generateRecurring(s,'2026-06');
 assert.equal(june.created,0);
 assert.equal(june.state.transactions.length,s.transactions.length);
 const july=E.generateRecurring(june.state,'2026-07');
 assert.equal(july.created,1);
 const generated=july.state.transactions.find(x=>x.recurrenceKey==='midmonth-rule@2026-07');
 assert.equal(generated.date,'2026-07-05');
 assert.equal(generated.type,'income');
 assert.equal(generated.category,'Trabajo independiente');
 assert.equal(E.generateRecurring(july.state,'2026-07').created,0);
});


test('conciliación automática empareja movimientos por cuenta, importe, fecha y referencia sin alterar saldos',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'bank-payroll',type:'income',accountId:'bank',category:'Sueldo',amount:125000,date:'2026-04-02',note:'NOMINA ABRIL',reference:'REF-001'});
 s=E.postTransaction(s,{id:'bank-rent',type:'expense',accountId:'bank',category:'Alquiler',amount:45000,date:'2026-04-05',note:'ALQUILER',reference:'REF-002'});
 const before=E.accountBalances(s);
 const result=E.matchBankStatement(s,{accountId:'bank',date:'2026-04-05',movements:[
  {id:'st-1',date:'2026-04-02',amount:125000,direction:'credit',reference:'REF-001',description:'NOMINA ABRIL',currency:'DOP'},
  {id:'st-2',date:'2026-04-05',amount:45000,direction:'debit',reference:'REF-002',description:'ALQUILER',currency:'DOP'},
  {id:'st-3',date:'2026-04-05',amount:3000,direction:'debit',description:'COMISION BANCARIA',currency:'DOP'}
 ]});
 assert.equal(result.accountId,'bank');
 assert.deepEqual(result.results.map(x=>x.status),['exact','exact','unmatched_bank']);
 assert.equal(result.summary.exact,2);
 assert.equal(result.summary.unmatchedBank,1);
 assert.equal(result.unmatchedLedger.length,0);
 assert.deepEqual(E.accountBalances(s),before);
});
test('conciliación bancaria mantiene monedas y cuentas aisladas y detecta duplicados',()=>{
 let s=base();
 s=E.addAccount(s,{id:'bank-usd',name:'Banco USD',currency:'USD',openingBalance:0,createdAt:'2026-01-01',kind:'bank'});
 s=E.postTransaction(s,{id:'usd-income',type:'income',accountId:'bank-usd',category:'Trabajo',amount:10000,date:'2026-04-02',note:'CLIENTE X'});
 const result=E.matchBankStatement(s,{accountId:'bank-usd',date:'2026-04-03',movements:[
  {id:'usd-1',date:'2026-04-02',amount:10000,direction:'credit',description:'CLIENTE X',currency:'USD'},
  {id:'usd-2',date:'2026-04-02',amount:10000,direction:'credit',description:'CLIENTE X',currency:'USD'}
 ]});
 assert.deepEqual(result.results.map(x=>x.status),['exact','duplicate']);
 assert.equal(result.currency,'USD');
 assert.throws(()=>E.matchBankStatement(s,{accountId:'bank-usd',date:'2026-04-03',movements:[{id:'bad',date:'2026-04-02',amount:10000,direction:'credit',currency:'DOP'}]}),/moneda/);
 assert.throws(()=>E.matchBankStatement(s,{accountId:'cash',date:'2026-04-03',movements:[]}),/bancaria/);
});
test('conciliación no asigna automáticamente coincidencias ambiguas',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'same-a',type:'expense',accountId:'bank',category:'Compra',amount:2500,date:'2026-04-02',note:'COMPRA'});
 s=E.postTransaction(s,{id:'same-b',type:'expense',accountId:'bank',category:'Compra',amount:2500,date:'2026-04-02',note:'COMPRA'});
 const result=E.matchBankStatement(s,{accountId:'bank',date:'2026-04-03',movements:[{id:'ambiguous',date:'2026-04-02',amount:2500,direction:'debit',description:'COMPRA'}]});
 assert.equal(result.results[0].status,'probable');
 assert.match(result.results[0].reason,/más de un movimiento/);
 assert.equal(result.requiresReview,true);
});

test('conciliación reserva coincidencias exactas antes que probables sin depender del orden del extracto',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'priority-match-tx',type:'expense',accountId:'bank',category:'Compra',amount:5000,date:'2026-05-10',note:'SUPERMERCADO'});
 const probable={id:'priority-probable',date:'2026-05-11',amount:5000,direction:'debit',description:'SUPERMERCADO',currency:'DOP'};
 const exact={id:'priority-exact',date:'2026-05-10',amount:5000,direction:'debit',description:'SUPERMERCADO',currency:'DOP'};
 const first=E.matchBankStatement(s,{accountId:'bank',date:'2026-05-11',movements:[probable,exact]});
 assert.deepEqual(first.results.map(r=>r.status),['unmatched_bank','exact']);
 assert.deepEqual(first.results[1].candidates.map(c=>c.id),['priority-match-tx']);
 const reversed=E.matchBankStatement(s,{accountId:'bank',date:'2026-05-11',movements:[exact,probable]});
 assert.deepEqual(reversed.results.map(r=>r.status),['exact','unmatched_bank']);
 assert.equal(first.summary.exact,1);
 assert.equal(first.summary.unmatchedBank,1);
});
test('registro auditado de extracto exige confirmación y selección manual de coincidencias probables',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'stmt-exact-tx',type:'income',accountId:'bank',category:'Sueldo',amount:50000,date:'2026-05-02',note:'NOMINA',reference:'PAY-1'});
 s=E.postTransaction(s,{id:'stmt-probable-tx',type:'expense',accountId:'bank',category:'Compra',amount:12000,date:'2026-05-04',note:'SUPERMERCADO'});
 const statement={accountId:'bank',date:'2026-05-05',movements:[
  {id:'row-exact',date:'2026-05-02',amount:50000,direction:'credit',reference:'PAY-1',description:'NOMINA',currency:'DOP'},
  {id:'row-probable',date:'2026-05-05',amount:12000,direction:'debit',description:'SUPERMERCADO',currency:'DOP'}
 ]};
 const before=E.accountBalances(s);
 assert.throws(()=>E.recordBankStatementReconciliation(s,statement,[{statementId:'row-exact',action:'confirm',transactionId:'stmt-exact-tx'},{statementId:'row-probable',action:'confirm'}],'audit-statement-bad'),/candidata válida|selección manual/);
 const out=E.recordBankStatementReconciliation(s,statement,[
  {statementId:'row-exact',action:'confirm',transactionId:'stmt-exact-tx'},
  {statementId:'row-probable',action:'confirm',transactionId:'stmt-probable-tx'}
 ],'audit-statement-1');
 assert.equal(out.record.action,'bank.statement.reconciled');
 assert.equal(out.record.confirmed.length,2);
 assert.equal(out.record.entityId,'bank');
 assert.deepEqual(out.record.unmatchedLedger,[]);
 assert.equal(out.record.summary.unmatchedLedger,0);
 assert.equal(out.analysis.unmatchedLedger.length,0);
 assert.deepEqual(E.accountBalances(out.state),before);
 assert.equal(E.bankStatementHistory(out.state,'bank').length,1);
 assert.equal(E.bankStatementHistory(out.state,'cash').length,0);
 assert.throws(()=>E.recordBankStatementReconciliation(out.state,statement,[
  {statementId:'row-exact',action:'confirm',transactionId:'stmt-exact-tx'},
  {statementId:'row-probable',action:'confirm',transactionId:'stmt-probable-tx'}
 ],'audit-statement-2'),/ya fue registrado/);
});
test('una coincidencia probable pendiente no se registra como conciliada ni desaparece del libro pendiente',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'stmt-pending-probable',type:'expense',accountId:'bank',category:'Compra',amount:7300,date:'2026-05-04',note:'FARMACIA'});
 const statement={accountId:'bank',date:'2026-05-05',movements:[
  {id:'row-pending-probable',date:'2026-05-05',amount:7300,direction:'debit',description:'FARMACIA'}
 ]};
 const analysis=E.matchBankStatement(s,statement);
 assert.equal(analysis.results[0].status,'probable');
 const out=E.recordBankStatementReconciliation(s,statement,[
  {statementId:'row-pending-probable',action:'pending'}
 ],'audit-statement-pending');
 assert.equal(out.record.confirmed.length,0);
 assert.deepEqual(out.record.pending,[{statementId:'row-pending-probable',status:'probable'}]);
 assert.deepEqual(out.record.unmatchedLedger,['stmt-pending-probable']);
 assert.equal(out.record.summary.unmatchedLedger,1);
 assert.equal(out.analysis.unmatchedLedger[0].transactionId,'stmt-pending-probable');
 assert.deepEqual(E.accountBalances(out.state),E.accountBalances(s));
});

test('los periodos cerrados protegen cuentas, nombres y reglas recurrentes',()=>{
 let s=base();
 s=E.closeMonth(s,'2026-05','DOP','close-entity-period','2026-06-01');
 assert.throws(()=>E.addAccount(s,{id:'late-account',name:'Cuenta tardía',currency:'DOP',openingBalance:0,createdAt:'2026-05-20',kind:'bank'}),/periodo está cerrado/);
 assert.throws(()=>E.renameAccount(s,'bank','Banco renombrado','audit-rename-closed','2026-05-20'),/periodo está cerrado/);
 const recurrence={id:'closed-recurring',name:'Aporte',type:'expense',accountId:'cash',category:'Ahorro',amount:1000,day:15,startDate:'2026-05-01'};
 assert.throws(()=>E.addRecurrence(s,recurrence),/periodo está cerrado/);
 let open=E.reopenMonth(s,'close-entity-period','Ajuste de planificación auditado','audit-reopen-entity','2026-06-02');
 open=E.addRecurrence(open,{...recurrence,startDate:'2026-06-01'});
 const closedAgain=E.closeMonth(open,'2026-06','DOP','close-entity-period-june','2026-07-01');
 assert.throws(()=>E.removeRecurrence(closedAgain,'closed-recurring','audit-remove-closed-recurring','2026-06-20'),/periodo está cerrado/);
 assert.throws(()=>E.renameAccount(closedAgain,'bank','Banco histórico','audit-rename-june','2026-06-20'),/periodo está cerrado/);
});

test('los registros de conciliación respetan los periodos cerrados',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'closed-reconcile-income',type:'income',accountId:'bank',category:'Ingreso',amount:15000,date:'2026-05-10'});
 const closed=E.closeMonth(s,'2026-05','DOP','close-reconcile-period','2026-06-01');
 assert.throws(()=>E.recordReconciliation(closed,{accountId:'bank',reportedBalance:15000,date:'2026-05-31'},'audit-closed-account-reconcile'),/periodo está cerrado/);
 const statement={accountId:'bank',date:'2026-05-31',movements:[
  {id:'closed-statement-row',date:'2026-05-10',amount:15000,direction:'credit',description:'INGRESO',currency:'DOP'}
 ]};
 assert.throws(()=>E.recordBankStatementReconciliation(closed,statement,[{statementId:'closed-statement-row',action:'pending'}],'audit-closed-statement-reconcile'),/periodo está cerrado/);
 const reopened=E.reopenMonth(closed,'close-reconcile-period','Conciliación posterior autorizada','audit-reopen-reconcile-period','2026-06-02');
 assert.doesNotThrow(()=>E.recordReconciliation(reopened,{accountId:'bank',reportedBalance:15000,date:'2026-05-31'},'audit-reopened-account-reconcile'));
 assert.doesNotThrow(()=>E.recordBankStatementReconciliation(reopened,statement,[{statementId:'closed-statement-row',action:'pending'}],'audit-reopened-statement-reconcile'));
});

test('registro de extracto no permite confirmar movimientos sin correspondencia ni duplicados',()=>{
 let s=base();
 const statement={accountId:'bank',date:'2026-05-05',movements:[
  {id:'row-new',date:'2026-05-05',amount:9900,direction:'debit',description:'SIN REGISTRO',currency:'DOP'}
 ]};
 assert.throws(()=>E.recordBankStatementReconciliation(s,statement,[{statementId:'row-new',action:'confirm',transactionId:'invented'}],'audit-unmatched'),/sin correspondencia/);
 const out=E.recordBankStatementReconciliation(s,statement,[{statementId:'row-new',action:'pending'}],'audit-pending');
 assert.equal(out.record.confirmed.length,0);
 assert.equal(out.record.pending.length,1);
 assert.equal(E.bankStatementHistory(out.state,'bank')[0].pending.length,1);
});

test('conciliación rechaza extractos vacíos, fechas posteriores y doble confirmación de una transacción',()=>{
 let s=base();
 assert.throws(()=>E.matchBankStatement(s,{accountId:'bank',date:'2026-05-05',movements:[]}),/al menos un movimiento/);
 s=E.postTransaction(s,{id:'single-match-a',type:'income',accountId:'bank',category:'Sueldo',amount:10000,date:'2026-05-04',note:'NOMINA'});
 s=E.postTransaction(s,{id:'single-match-b',type:'income',accountId:'bank',category:'Sueldo',amount:10000,date:'2026-05-04',note:'NOMINA'});
 const future={accountId:'bank',date:'2026-05-05',movements:[{id:'future-row',date:'2026-05-06',amount:10000,direction:'credit',description:'NOMINA'}]};
 assert.throws(()=>E.matchBankStatement(s,future),/posterior a la fecha de corte/);
 const statement={accountId:'bank',date:'2026-05-05',movements:[{id:'row-a',date:'2026-05-04',amount:10000,direction:'credit',description:'NOMINA'},{id:'row-b',date:'2026-05-05',amount:10000,direction:'credit',description:'NOMINA'}]};
 const analysis=E.matchBankStatement(s,statement);
 assert.equal(analysis.results.length,2);
 assert.deepEqual(analysis.results.map(r=>r.status),['probable','probable']);
 assert.throws(()=>E.recordBankStatementReconciliation(s,statement,analysis.results.map(r=>({statementId:r.statementId,action:'confirm',transactionId:'single-match-a'})),'audit-double-confirm'),/más de una fila/);
});

test('cuentas, deudas y metas conservan su moneda internacional',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'account-jpy',name:'Cuenta yen',currency:'JPY',openingBalance:10000,createdAt:'2026-01-01'});
 s=E.addAccount(s,{id:'account-kwd',name:'Cuenta dinar',currency:'KWD',openingBalance:10000,createdAt:'2026-01-01'});
 s=E.postTransaction(s,{id:'jpy-income-precision',type:'income',accountId:'account-jpy',category:'Ingreso',amount:1250,date:'2026-04-02'});
 assert.equal(E.monthlyReport(s,'2026-04','JPY').income,1250);
 assert.equal(E.monthlyReport(s,'2026-04','KWD').income,0);
 s=E.createDebt(s,{id:'kwd-debt',name:'Deuda en dinares',currency:'KWD',principal:5000,createdAt:'2026-04-01'});
 assert.throws(()=>E.payDebtFromAccount(s,'kwd-debt','account-jpy',1000,0,'wrong-currency-debt-pay','2026-04-03'),/misma moneda/);
 s=E.createGoal(s,{id:'jpy-goal',name:'Meta en yenes',currency:'JPY',target:2000,createdAt:'2026-04-01'});
 assert.throws(()=>E.contributeFromAccount(s,'jpy-goal','account-kwd',1000,'wrong-currency-goal','2026-04-03'),/misma moneda/);
 const funded=E.contributeFromAccount(s,'jpy-goal','account-jpy',1000,'jpy-goal-contribution','2026-04-03');
 assert.equal(funded.goals.find(g=>g.id==='jpy-goal').currency,'JPY');
 assert.equal(funded.goals.find(g=>g.id==='jpy-goal').saved,1000);
});

test('la moneda principal se guarda en el estado y sobrevive al respaldo',()=>{
 const initial=E.createState(),selected=E.setPrimaryCurrency(initial,'JPY');
 assert.equal(selected.settings.primaryCurrency,'JPY');
 assert.equal(initial.settings.primaryCurrency,null);
 const restored=E.importBackup(E.exportBackup(selected));
 assert.equal(restored.settings.primaryCurrency,'JPY');
 assert.throws(()=>E.setPrimaryCurrency(selected,'JP'),/Moneda principal inválida/);
});
test('la tasa de cambio entre unidades principales respeta decimales ISO distintos',()=>{
 let s=base();
 s=E.addAccount(s,{id:'jpy-fx',name:'Cuenta JPY',currency:'JPY',openingBalance:10000,createdAt:'2026-01-01'});
 s=E.addAccount(s,{id:'usd-fx',name:'Cuenta USD',currency:'USD',openingBalance:0,createdAt:'2026-01-01'});
 s=E.postCurrencyExchange(s,{id:'jpy-to-usd',fromAccountId:'jpy-fx',toAccountId:'usd-fx',fromAmount:1000,toAmount:670,rateNumerator:'67',rateDenominator:'100',date:'2026-04-01'});
 assert.equal(E.accountBalances(s)['jpy-fx'],9000);
 assert.equal(E.accountBalances(s)['usd-fx'],670);
 let reverse=E.postCurrencyExchange(s,{id:'usd-to-jpy',fromAccountId:'usd-fx',toAccountId:'jpy-fx',fromAmount:670,toAmount:1000,rateNumerator:'100',rateDenominator:'67',date:'2026-04-02'});
 assert.equal(E.accountBalances(reverse)['usd-fx'],0);
 assert.equal(E.accountBalances(reverse)['jpy-fx'],10000);
});

test('cierre mensual conserva snapshot, bloquea el periodo y exige motivo para reabrir',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'close-income',type:'income',accountId:'cash',category:'Sueldo',amount:25000,date:'2026-05-10'});
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.report.income,25000);
 const closed=E.closeMonth(s,'2026-05','DOP','close-may-2026','2026-06-01');
 assert.equal(E.monthlyCloseHistory(closed,'2026-05').length,1);
 assert.throws(()=>E.postTransaction(closed,{id:'late-expense',type:'expense',accountId:'cash',category:'Comida',amount:1000,date:'2026-05-20'}),/periodo está cerrado/);
 assert.throws(()=>E.reopenMonth(closed,'close-may-2026',' ','reopen-bad','2026-06-02'),/Reapertura inválida/);
 const reopened=E.reopenMonth(closed,'close-may-2026','Corrección de movimiento omitido','audit-reopen-may','2026-06-02');
 assert.equal(E.monthlyCloseHistory(reopened,'2026-05')[0].status,'reopened');
 const corrected=E.postTransaction(reopened,{id:'late-expense',type:'expense',accountId:'cash',category:'Comida',amount:1000,date:'2026-05-20'});
 assert.equal(E.monthlyReport(corrected,'2026-05','DOP').expense,1000);
 const restored=E.importBackup(E.exportBackup(reopened));
 assert.equal(E.monthlyCloseHistory(restored,'2026-05')[0].reopenReason,'Corrección de movimiento omitido');
});

test('la validación de cierres exige auditoría íntegra de cierre y reapertura',()=>{
 let s=base();
 const closed=E.closeMonth(s,'2026-05','DOP','audit-integrity-may','2026-06-01');
 const missingCloseAudit=structuredClone(closed);
 missingCloseAudit.audit=missingCloseAudit.audit.filter(a=>a.id!=='audit-audit-integrity-may');
 assert.throws(()=>E.validateState(missingCloseAudit),/Cierre mensual sin registro de auditoría íntegro/);
 const reopened=E.reopenMonth(closed,'audit-integrity-may','Corrección auditada','audit-integrity-reopen','2026-06-02');
 const missingReopenAudit=structuredClone(reopened);
 missingReopenAudit.audit=missingReopenAudit.audit.filter(a=>a.id!=='audit-integrity-reopen');
 assert.throws(()=>E.validateState(missingReopenAudit),/Reapertura mensual sin auditoría íntegra/);
 const alteredReopenAudit=structuredClone(reopened);
 alteredReopenAudit.audit.find(a=>a.id==='audit-integrity-reopen').reason='Motivo alterado';
 assert.throws(()=>E.validateState(alteredReopenAudit),/Reapertura mensual sin auditoría íntegra/);
});

test('el cierre bloquea movimientos recurrentes y cambios de presupuesto del periodo',()=>{
 let s=base();
 s=E.setBudget(s,{id:'budget-closed',category:'Comida',month:'2026-05',currency:'DOP',limit:50000});
 s=E.addRecurrence(s,{id:'rec-closed',type:'expense',accountId:'cash',category:'Comida',amount:1000,day:15,startDate:'2026-01-01'});
 const closed=E.closeMonth(s,'2026-05','DOP','close-guard-may','2026-06-01');
 assert.throws(()=>E.generateRecurring(closed,'2026-05'),/periodo está cerrado/);
 assert.throws(()=>E.setBudget(closed,{id:'budget-change',category:'Comida',month:'2026-05',currency:'DOP',limit:60000}),/periodo está cerrado/);
 assert.throws(()=>E.removeBudget(closed,'Comida','2026-05','audit-budget-remove','2026-06-02','DOP'),/periodo está cerrado/);
});
test('el snapshot mensual conserva saldos por cuenta, deudas, metas y tarjetas',()=>{
 let s=base();
 s=E.createDebt(s,{id:'close-debt',name:'Deuda DOP',currency:'DOP',principal:20000,createdAt:'2026-01-01'});
 s=E.createGoal(s,{id:'close-goal',name:'Ahorro DOP',currency:'DOP',target:10000,createdAt:'2026-01-01'});
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.ok(snapshot.accounts.some(a=>a.id==='cash'&&Number.isSafeInteger(a.currentBalance)));
 assert.ok(snapshot.debts.some(d=>d.id==='close-debt'&&d.remaining===20000));
 assert.ok(snapshot.goals.some(g=>g.id==='close-goal'&&g.saved===0));
});

test('snapshot de cierre calcula saldos de cuenta a fin de mes y excluye movimientos futuros',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'may-income-snapshot',type:'income',accountId:'cash',category:'Sueldo',amount:10000,date:'2026-05-10'});
 s=E.postTransaction(s,{id:'june-income-snapshot',type:'income',accountId:'cash',category:'Sueldo',amount:5000,date:'2026-06-10'});
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.accounts.find(a=>a.id==='cash').currentBalance,110000);
 assert.equal(E.accountBalances(s).cash,115000);
});

test('el cierre calcula deuda y ahorro al fin de mes, no con estado futuro',()=>{
 let s=base();
 s=E.createDebt(s,{id:'historical-debt',name:'Deuda histórica',currency:'DOP',principal:30000,createdAt:'2026-01-01'});
 s=E.createGoal(s,{id:'historical-goal',name:'Meta histórica',currency:'DOP',target:20000,createdAt:'2026-01-01'});
 s=E.payDebtFromAccount(s,'historical-debt','cash',5000,0,'future-debt-payment','2026-06-05');
 s=E.contributeFromAccount(s,'historical-goal','cash',4000,'future-goal-contribution','2026-06-06');
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.debts.find(d=>d.id==='historical-debt').paid,0);
 assert.equal(snapshot.debts.find(d=>d.id==='historical-debt').remaining,30000);
 assert.equal(snapshot.goals.find(g=>g.id==='historical-goal').saved,0);
});
test('el cierre advierte cuentas bancarias sin conciliar y extractos pendientes',()=>{
 let s=base();
 const untouched=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(untouched.reconciliationStatus.notChecked,1);
 assert.equal(untouched.reconciliationStatus.accounts[0].status,'not_checked');
 const statement={accountId:'bank',date:'2026-05-05',movements:[{id:'unmatched-pending',date:'2026-05-05',amount:1200,direction:'debit',description:'SIN REGISTRO',currency:'DOP'}]};
 const reconciled=E.recordBankStatementReconciliation(s,statement,[{statementId:'unmatched-pending',action:'pending'}],'audit-close-pending').state;
 const snapshot=E.prepareMonthlyClose(reconciled,'2026-05','DOP');
 assert.equal(snapshot.reconciliationStatus.needsReview,1);
 assert.equal(snapshot.reconciliationStatus.accounts[0].pending,1);
 assert.equal(snapshot.reconciliationStatus.accounts[0].unmatchedBank,1);
});
test('no permite revertir movimientos ni pagos de deuda de un periodo cerrado',()=>{
 let s=base();
 s=E.postTransaction(s,{id:'closed-income-reversal',type:'income',accountId:'cash',category:'Sueldo',amount:10000,date:'2026-05-10'});
 s=E.createDebt(s,{id:'closed-reversal-debt',name:'Deuda para reversión',currency:'DOP',principal:20000,createdAt:'2026-01-01'});
 s=E.payDebtFromAccount(s,'closed-reversal-debt','cash',3000,0,'closed-debt-payment','2026-05-15');
 const closed=E.closeMonth(s,'2026-05','DOP','close-reversal-month','2026-06-01');
 assert.throws(()=>E.reverseTransaction(closed,'closed-income-reversal','closed-income-reversal-new','2026-06-02'),/periodo cerrado/);
 assert.throws(()=>E.reverseDebtPayment(closed,'closed-debt-payment','closed-debt-reversal','2026-06-02'),/periodo cerrado/);
 const reopened=E.reopenMonth(closed,'close-reversal-month','Revisión de cierre','audit-reopen-reversal','2026-06-03');
 assert.doesNotThrow(()=>E.reverseTransaction(reopened,'closed-income-reversal','closed-income-reversal-new','2026-06-04'));
});

test('el cierre protege ambos lados de una conversión sin bloquear otras monedas',()=>{
 let s=base();
 s=E.addAccount(s,{id:'usd-close',name:'Cuenta USD',currency:'USD',openingBalance:50000,createdAt:'2026-01-01'});
 s=E.postCurrencyExchange(s,{id:'may-exchange-before-close',fromAccountId:'usd-close',toAccountId:'cash',fromAmount:10000,toAmount:10000,rateNumerator:'1',rateDenominator:'1',date:'2026-05-10'});
 const closed=E.closeMonth(s,'2026-05','DOP','close-dop-only','2026-06-01');
 assert.throws(()=>E.postCurrencyExchange(closed,{id:'new-usd-to-dop',fromAccountId:'usd-close',toAccountId:'cash',fromAmount:1000,toAmount:1000,rateNumerator:'1',rateDenominator:'1',date:'2026-05-20'}),/periodo está cerrado/);
 assert.doesNotThrow(()=>E.postTransaction(closed,{id:'usd-income-open-period',type:'income',accountId:'usd-close',category:'Trabajo',amount:1000,date:'2026-05-20'}));
});

test('el snapshot no incluye cuentas, deudas ni metas creadas después del corte',()=>{
 let s=base();
 s=E.addAccount(s,{id:'future-bank-account',name:'Banco futuro',currency:'DOP',openingBalance:90000,createdAt:'2026-06-01',kind:'bank'});
 s=E.createDebt(s,{id:'future-debt',name:'Deuda futura',currency:'DOP',principal:10000,createdAt:'2026-06-02'});
 s=E.createGoal(s,{id:'future-goal',name:'Meta futura',currency:'DOP',target:20000,createdAt:'2026-06-03'});
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.accounts.some(a=>a.id==='future-bank-account'),false);
 assert.equal(snapshot.debts.some(d=>d.id==='future-debt'),false);
 assert.equal(snapshot.goals.some(g=>g.id==='future-goal'),false);
 assert.equal(snapshot.reconciliationStatus.accounts.some(a=>a.id==='future-bank-account'),false);
});

test('el cierre reconstruye principal y objetivo anteriores a cambios posteriores auditados',()=>{
 let s=base();
 s=E.createDebt(s,{id:'updated-debt',name:'Deuda ajustada',currency:'DOP',principal:30000,createdAt:'2026-01-01'});
 s=E.createGoal(s,{id:'updated-goal',name:'Meta ajustada',currency:'DOP',target:20000,createdAt:'2026-01-01'});
 s=E.updateDebtPrincipal(s,'updated-debt',40000,'audit-debt-principal-june','2026-06-02');
 s=E.updateGoalTarget(s,'updated-goal',30000,'audit-goal-target-june','2026-06-03');
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.debts.find(d=>d.id==='updated-debt').principal,30000);
 assert.equal(snapshot.goals.find(g=>g.id==='updated-goal').target,20000);
 assert.deepEqual(snapshot.historicalWarnings,[]);
});

test('tarjeta admite deuda inicial positiva y calcula crédito disponible correctamente',()=>{
 let s=base();
 s=E.addAccount(s,{id:'opening-debt-card',name:'Tarjeta con deuda',currency:'DOP',openingBalance:0,openingDebt:5000,createdAt:'2026-01-01',kind:'credit_card',creditLimit:20000,statementClosingDay:25,paymentDueDay:10});
 assert.equal(E.creditCardStatus(s,'opening-debt-card').owed,5000);
 assert.equal(E.creditCardStatus(s,'opening-debt-card').available,15000);
 assert.equal(E.creditCardStatement(s,'opening-debt-card','2026-01').closingBalance,5000);
 assert.equal(E.accountBalances(s)['opening-debt-card'],-5000);
});
test('estado de cuenta descuenta pagos revertidos y conserva la deuda de apertura',()=>{
 let s=base();
 s=E.addAccount(s,{id:'payment-reversal-card',name:'Tarjeta con deuda inicial',currency:'DOP',openingBalance:0,openingDebt:5000,createdAt:'2026-01-01',kind:'credit_card',creditLimit:20000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'card-payment-from-cash',type:'transfer',accountId:'cash',toAccountId:'payment-reversal-card',amount:2000,date:'2026-02-05'});
 let statement=E.creditCardStatement(s,'payment-reversal-card','2026-02');
 assert.equal(statement.closingBalance,3000);
 assert.equal(statement.payments,2000);
 s=E.reverseTransaction(s,'card-payment-from-cash','card-payment-reversal','2026-02-06');
 statement=E.creditCardStatement(s,'payment-reversal-card','2026-02');
 assert.equal(statement.closingBalance,5000);
 assert.equal(statement.payments,0);
 assert.equal(E.creditCardStatus(s,'payment-reversal-card').owed,5000);
});
test('cierre mensual incluye deuda inicial de tarjeta en saldo y estado de cuenta',()=>{
 let s=base();
 s=E.addAccount(s,{id:'snapshot-opening-debt-card',name:'Tarjeta snapshot',currency:'DOP',openingBalance:0,openingDebt:7500,createdAt:'2026-01-01',kind:'credit_card',creditLimit:30000,statementClosingDay:25,paymentDueDay:10});
 const snapshot=E.prepareMonthlyClose(s,'2026-02','DOP');
 assert.equal(snapshot.accounts.find(a=>a.id==='snapshot-opening-debt-card').currentBalance,-7500);
 assert.equal(snapshot.accounts.find(a=>a.id==='snapshot-opening-debt-card').openingDebt,7500);
 assert.equal(snapshot.cardStatements.find(a=>a.accountId==='snapshot-opening-debt-card').closingBalance,7500);
});

test('snapshot mensual conserva el límite presupuestario previo a una actualización posterior',()=>{
 let s=base();
 s=E.setBudget(s,{id:'budget-history',category:'Comida',month:'2026-05',currency:'DOP',limit:10000},'audit-budget-create','2026-05-01');
 s=E.postTransaction(s,{id:'budget-history-expense',type:'expense',accountId:'cash',category:'Comida',amount:3000,date:'2026-05-10'});
 s=E.setBudget(s,{id:'budget-history',category:'Comida',month:'2026-05',currency:'DOP',limit:12000},'audit-budget-update','2026-06-02');
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.budgets.length,1);
 assert.equal(snapshot.budgets[0].limit,10000);
 assert.equal(snapshot.budgets[0].spent,3000);
 assert.equal(snapshot.budgets[0].remaining,7000);
 assert.deepEqual(snapshot.historicalWarnings,[]);
});
test('snapshot mensual recupera presupuesto eliminado después del periodo y excluye el creado después',()=>{
 let s=base();
 s=E.setBudget(s,{id:'budget-removed',category:'Transporte',month:'2026-05',currency:'DOP',limit:5000},'audit-budget-removed-create','2026-05-01');
 s=E.removeBudget(s,'Transporte','2026-05','audit-budget-remove','2026-06-03','DOP');
 s=E.setBudget(s,{id:'budget-created-late',category:'Compras',month:'2026-05',currency:'DOP',limit:9000},'audit-budget-late-create','2026-06-04');
 const snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.budgets.length,1);
 assert.equal(snapshot.budgets[0].category,'Transporte');
 assert.equal(snapshot.budgets[0].limit,5000);
});
test('presupuestos y snapshots mantienen límites independientes por moneda',()=>{
 let s=base();
 s=E.addAccount(s,{id:'budget-usd-account',name:'Cuenta USD',currency:'USD',openingBalance:10000,createdAt:'2026-01-01'});
 s=E.setBudget(s,{id:'budget-dop',category:'Comida',month:'2026-05',currency:'DOP',limit:10000},'audit-budget-dop','2026-05-01');
 s=E.setBudget(s,{id:'budget-usd',category:'Comida',month:'2026-05',currency:'USD',limit:20000},'audit-budget-usd','2026-05-01');
 s=E.postTransaction(s,{id:'budget-dop-expense',type:'expense',accountId:'cash',category:'Comida',amount:2000,date:'2026-05-10'});
 s=E.postTransaction(s,{id:'budget-usd-expense',type:'expense',accountId:'budget-usd-account',category:'Comida',amount:3000,date:'2026-05-11'});
 const dop=E.prepareMonthlyClose(s,'2026-05','DOP'),usd=E.prepareMonthlyClose(s,'2026-05','USD');
 assert.equal(dop.budgets.length,1);assert.equal(dop.budgets[0].spent,2000);assert.equal(dop.budgets[0].limit,10000);
 assert.equal(usd.budgets.length,1);assert.equal(usd.budgets[0].spent,3000);assert.equal(usd.budgets[0].limit,20000);
});

test('la utilización de crédito se calcula con redondeo entero exacto',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'fractional-utilization-card',name:'Tarjeta',currency:'DOP',openingDebt:10000,createdAt:'2026-01-01',kind:'credit_card',creditLimit:30000,statementClosingDay:25,paymentDueDay:10});
 assert.equal(E.creditCardStatus(s,'fractional-utilization-card').utilizationBps,3333);
});

test('revertir aporte a una meta restaura saldo, ahorro y auditoría',()=>{
 let s=base();
 s=E.createGoal(s,{id:'goal-reversal-contribution',name:'Fondo',currency:'DOP',target:20000,createdAt:'2026-01-01'});
 s=E.contributeFromAccount(s,'goal-reversal-contribution','cash',5000,'goal-contribution-tx','2026-05-10');
 assert.equal(s.goals[0].saved,5000);
 s=E.reverseTransaction(s,'goal-contribution-tx','goal-contribution-reversal','2026-05-11');
 assert.equal(s.goals[0].saved,0);
 assert.equal(E.accountBalances(s)['cash'],100000);
 assert.equal(E.accountBalances(s)['goal-savings-goal-reversal-contribution'],0);
 assert.ok(s.audit.some(a=>a.action==='goal.contribution.reversed'&&a.entityId==='goal-reversal-contribution'));
 assert.equal(E.prepareMonthlyClose(s,'2026-05','DOP').goals[0].saved,0);
});
test('revertir retiro de una meta restaura el ahorro y se refleja en el cierre',()=>{
 let s=base();
 s=E.createGoal(s,{id:'goal-reversal-withdrawal',name:'Reserva',currency:'DOP',target:20000,createdAt:'2026-01-01'});
 s=E.contributeFromAccount(s,'goal-reversal-withdrawal','cash',5000,'goal-contribution-for-withdrawal','2026-05-10');
 s=E.withdrawFromGoal(s,'goal-reversal-withdrawal','bank',2000,'goal-withdrawal-tx','2026-05-20');
 assert.equal(s.goals[0].saved,3000);
 s=E.reverseTransaction(s,'goal-withdrawal-tx','goal-withdrawal-reversal','2026-05-21');
 assert.equal(s.goals[0].saved,5000);
 assert.equal(E.prepareMonthlyClose(s,'2026-05','DOP').goals[0].saved,5000);
 s=E.reverseTransaction(s,'goal-contribution-for-withdrawal','goal-contribution-after-withdrawal-reversal','2026-05-22');
 assert.equal(s.goals[0].saved,0);
 assert.equal(E.prepareMonthlyClose(s,'2026-05','DOP').goals[0].saved,0);
});
test('la reversión de retiro no permite superar el objetivo actual de la meta',()=>{
 let s=base();
 s=E.createGoal(s,{id:'goal-reversal-target',name:'Reserva limitada',currency:'DOP',target:20000,createdAt:'2026-01-01'});
 s=E.contributeFromAccount(s,'goal-reversal-target','cash',5000,'goal-target-contribution','2026-05-10');
 s=E.withdrawFromGoal(s,'goal-reversal-target','bank',2000,'goal-target-withdrawal','2026-05-20');
 s=E.updateGoalTarget(s,'goal-reversal-target',3500,'goal-target-reduced','2026-05-21');
 assert.throws(()=>E.reverseTransaction(s,'goal-target-withdrawal','goal-target-withdrawal-reversal','2026-05-22'),/superaría el objetivo/);
 assert.equal(s.goals[0].saved,3000);
});

test('el historial de presupuestos admite categorías largas y no genera alertas falsas',()=>{
 let s=base();
 const category='Servicios profesionales y mantenimiento especializado de equipos del negocio';
 s=E.setBudget(s,{id:'long-category-budget',category,month:'2026-05',currency:'DOP',limit:15000},'audit-long-budget','2026-05-01');
 let snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.budgets[0].category,category);
 assert.deepEqual(snapshot.historicalWarnings,[]);
 s=E.removeBudget(s,category,'2026-05','audit-long-budget-remove','2026-06-03','DOP');
 snapshot=E.prepareMonthlyClose(s,'2026-05','DOP');
 assert.equal(snapshot.budgets[0].limit,15000);
});

test('el periodo cerrado también bloquea cambios de deudas y metas sin movimiento bancario',()=>{
 let s=base();
 s=E.createDebt(s,{id:'locked-debt',name:'Deuda protegida',currency:'DOP',principal:20000,createdAt:'2026-01-01'});
 s=E.createGoal(s,{id:'locked-goal',name:'Meta protegida',currency:'DOP',target:15000,createdAt:'2026-01-01'});
 const closed=E.closeMonth(s,'2026-05','DOP','close-nonledger-entities','2026-06-01');
 assert.throws(()=>E.createDebt(closed,{id:'debt-created-in-closed-month',name:'No permitido',currency:'DOP',principal:1000,createdAt:'2026-05-15'}),/periodo está cerrado/);
 assert.throws(()=>E.createGoal(closed,{id:'goal-created-in-closed-month',name:'No permitido',currency:'DOP',target:1000,createdAt:'2026-05-15'}),/periodo está cerrado/);
 assert.throws(()=>E.addDebtPayment(closed,'locked-debt',1000,'legacy-payment-in-closed-month','2026-05-20'),/periodo está cerrado/);
 assert.throws(()=>E.updateDebtPrincipal(closed,'locked-debt',25000,'audit-locked-debt-update','2026-05-21'),/periodo está cerrado/);
 assert.throws(()=>E.updateGoalTarget(closed,'locked-goal',18000,'audit-locked-goal-update','2026-05-22'),/periodo está cerrado/);
 assert.throws(()=>E.contribute(closed,'locked-goal',1000,'legacy-goal-contribution','2026-05-23'),/periodo está cerrado/);
 assert.equal(closed.debts[0].principal,20000);
 assert.equal(closed.goals[0].target,15000);
});


test('no permite cerrar un mes antes de su último día calendario',()=>{
 const s=base();
 assert.throws(()=>E.closeMonth(s,'2026-05','DOP','premature-may-close','2026-05-30'),/último día/);
 const closed=E.closeMonth(s,'2026-05','DOP','valid-may-close','2026-05-31');
 assert.equal(E.monthlyCloseHistory(closed,'2026-05')[0].status,'closed');
});


test('el cierre mensual rechaza una fecha de confirmación futura',()=>{
 const now=new Date(),tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1),previousMonth=new Date(now.getFullYear(),now.getMonth(),0);
 const iso=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
 const month=iso(previousMonth).slice(0,7);
 assert.throws(()=>E.closeMonth(base(),month,'DOP','future-close-date',iso(tomorrow)),/no puede ser futura/);
});

test('validateState incluye la deuda inicial de tarjeta y protege el límite en respaldos importados',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'card-limit',name:'Tarjeta',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:10000,openingDebt:9000,statementClosingDay:25,paymentDueDay:10});
 assert.equal(E.accountBalances(s)['card-limit'],-9000);
 const tampered=JSON.parse(JSON.stringify(s));
 tampered.transactions.push({id:'over-limit-import',type:'expense',accountId:'card-limit',category:'Compras',amount:2000,date:'2026-02-01'});
 assert.throws(()=>E.validateState(tampered),/límite de crédito/);
 const overdrawnOpening=JSON.parse(JSON.stringify(s));
 overdrawnOpening.accounts[0].openingDebt=10001;
 assert.throws(()=>E.validateState(overdrawnOpening),/deuda inicial supera/);
});
test('validateState conserva el límite de tarjeta tras compras y pagos cronológicos',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'cash-limit',name:'Efectivo',currency:'DOP',openingBalance:20000,createdAt:'2026-01-01',kind:'cash'});
 s=E.addAccount(s,{id:'card-pay',name:'Tarjeta',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:10000,openingDebt:9000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'card-payment',type:'transfer',accountId:'cash-limit',toAccountId:'card-pay',amount:3000,date:'2026-02-01'});
 s=E.postTransaction(s,{id:'card-purchase',type:'expense',accountId:'card-pay',category:'Compras',amount:4000,date:'2026-02-02'});
 assert.equal(E.accountBalances(s)['card-pay'],-10000);
 const invalid=JSON.parse(JSON.stringify(s));
 invalid.transactions.push({id:'card-over',type:'expense',accountId:'card-pay',category:'Compras',amount:1,date:'2026-02-03'});
 assert.throws(()=>E.validateState(invalid),/límite de crédito/);
});

test('revertir un pago de tarjeta restaura la deuda inicial y respeta el límite',()=>{
 let s=E.createState();
 s=E.addAccount(s,{id:'cash-card-reversal',name:'Efectivo',currency:'DOP',openingBalance:20000,createdAt:'2026-01-01',kind:'cash'});
 s=E.addAccount(s,{id:'card-reversal',name:'Tarjeta',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:10000,openingDebt:9000,statementClosingDay:25,paymentDueDay:10});
 s=E.postTransaction(s,{id:'card-payment-reversal-source',type:'transfer',accountId:'cash-card-reversal',toAccountId:'card-reversal',amount:3000,date:'2026-02-01'});
 assert.equal(E.accountBalances(s)['card-reversal'],-6000);
 s=E.reverseTransaction(s,'card-payment-reversal-source','card-payment-reversal-back','2026-02-02');
 assert.equal(E.accountBalances(s)['card-reversal'],-9000);
 assert.equal(E.accountBalances(s)['cash-card-reversal'],20000);
 assert.equal(E.creditCardStatus(s,'card-reversal').available,1000);
 assert.equal(E.validateState(s),true);
});

test('validateState rechaza cierres con referencias a movimientos inexistentes o ajenos',()=>{let s=base();s=E.postTransaction(s,{id:'close-valid-income',type:'income',accountId:'cash',category:'Sueldo',amount:5000,date:'2026-05-10'});const closed=E.closeMonth(s,'2026-05','DOP','close-reference-check','2026-05-31');const phantom=structuredClone(closed);phantom.monthlyClosures[0].snapshot.transactionIds.push('transaction-does-not-exist');assert.throws(()=>E.validateState(phantom),/movimientos inexistentes o ajenos/);const wrongPeriod=structuredClone(closed);wrongPeriod.monthlyClosures[0].snapshot.transactionIds.push('close-reference-outside');wrongPeriod.transactions.push({id:'close-reference-outside',type:'income',accountId:'cash',category:'Sueldo',amount:100,date:'2026-04-10'});assert.throws(()=>E.validateState(wrongPeriod),/movimientos inexistentes o ajenos/);const valid=E.importBackup(E.exportBackup(closed));assert.deepEqual(valid.monthlyClosures[0].snapshot.transactionIds,['close-valid-income']);});
test('validateState rechaza respaldos con dos cierres activos para el mismo mes y moneda',()=>{
 const s=base();
 const first=E.closeMonth(s,'2026-05','DOP','backup-active-close-one','2026-05-31');
 const tampered=JSON.parse(JSON.stringify(first));
 tampered.monthlyClosures.push({...tampered.monthlyClosures[0],id:'backup-active-close-two'});
 assert.throws(()=>E.validateState(tampered),/cierres activos duplicados/);
});

test('impide cierres mensuales activos duplicados y permite cerrar de nuevo tras reapertura auditada',()=>{
 const s=base();
 const first=E.closeMonth(s,'2026-05','DOP','close-may-once','2026-05-31');
 assert.throws(()=>E.closeMonth(first,'2026-05','DOP','close-may-twice','2026-06-01'),/ya está cerrado/);
 const reopened=E.reopenMonth(first,'close-may-once','Revisión del cierre','audit-reopen-once','2026-06-02');
 const second=E.closeMonth(reopened,'2026-05','DOP','close-may-again','2026-06-03');
 const history=E.monthlyCloseHistory(second,'2026-05');
 assert.deepEqual(history.map(x=>x.status),['reopened','closed']);
});


test('el reporte mensual incluye pagos de deuda desglosados y saldos pendientes sin duplicar capital como gasto',()=>{
 let state=base();
 state=E.createDebt(state,{id:'report-debt',name:'Préstamo equipo',currency:'DOP',principal:20000,createdAt:'2026-03-01'});
 state=E.payDebtFromAccount(state,'report-debt','bank',4000,500,'report-debt-payment','2026-04-10');
 const report=E.monthlyReportByCategory(state,'2026-04','DOP');
 assert.equal(report.expense,500);
 assert.deepEqual(report.debtPayments,[{date:'2026-04-10',debtId:'report-debt',debtName:'Préstamo equipo',accountName:'Banco',principalAmount:4000,interestAmount:500,amount:4500,reversal:false,transactionId:'report-debt-payment'}]);
 assert.deepEqual(report.debtBalances,[{id:'report-debt',name:'Préstamo equipo',principal:20000,paid:4000,remaining:16000}]);
});
test('el reporte mensual identifica pagos de tarjeta por separado y no duplica el gasto de compra',()=>{
 let state=base();
 state=E.addAccount(state,{id:'report-card',name:'Visa principal',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:50000,statementClosingDay:25,paymentDueDay:10});
 state=E.postTransaction(state,{id:'report-card-purchase',type:'expense',accountId:'report-card',category:'Compras',amount:12000,date:'2026-04-05'});
 state=E.postTransaction(state,{id:'report-card-payment',type:'transfer',accountId:'bank',toAccountId:'report-card',amount:5000,date:'2026-04-12'});
 const report=E.monthlyReportByCategory(state,'2026-04','DOP');
 assert.equal(report.expense,12000);
 assert.deepEqual(report.cardPayments,[{date:'2026-04-12',cardName:'Visa principal',sourceName:'Banco',amount:5000,transactionId:'report-card-payment'}]);
 assert.equal(E.accountBalances(state).bank,45000);
 assert.equal(E.creditCardStatus(state,'report-card').owed,7000);
 state=E.reverseTransaction(state,'report-card-payment','report-card-payment-reversal','2026-04-13');
 const reversedReport=E.monthlyReportByCategory(state,'2026-04','DOP');
 assert.deepEqual(reversedReport.cardPayments,[
  {date:'2026-04-12',cardName:'Visa principal',sourceName:'Banco',amount:5000,transactionId:'report-card-payment'},
  {date:'2026-04-13',cardName:'Visa principal',sourceName:'Banco',amount:-5000,reversal:true,transactionId:'report-card-payment-reversal'}
 ]);
 assert.equal(E.accountBalances(state).bank,50000);
 assert.equal(E.creditCardStatus(state,'report-card').owed,12000);
});

test('rechaza respaldos con instantáneas mensuales incompletas o manipuladas',()=>{
 let state=E.addAccount(E.createState(),{id:'close-cash',name:'Efectivo',currency:'DOP',openingBalance:0,createdAt:'2026-11-01'});
 state=E.closeMonth(state,'2026-11','DOP','close-november','2026-11-30');
 const missing=JSON.parse(JSON.stringify(state));missing.monthlyClosures[0].snapshot={};
 assert.throws(()=>E.validateState(missing),/Instantánea de cierre mensual inválida/);
 const malformed=JSON.parse(JSON.stringify(state));malformed.monthlyClosures[0].snapshot.transactionIds={};
 assert.throws(()=>E.validateState(malformed),/Identificadores de movimientos del cierre inválidos/);
});

test('la conciliación de tarjeta incluye la deuda inicial de apertura',()=>{
 let state=E.createState();
 state=E.addAccount(state,{id:'opening-debt-card',name:'Tarjeta inicial',currency:'DOP',openingBalance:0,openingDebt:7500,createdAt:'2026-01-01',kind:'credit_card',creditLimit:30000,statementClosingDay:25,paymentDueDay:10});
 const result=E.reconcile(state,{accountId:'opening-debt-card',reportedBalance:7500,date:'2026-01-31'});
 assert.equal(result.calculated,7500);
 assert.equal(result.difference,0);
 assert.equal(result.matches,true);
});

test('el calendario de deuda distribuye el principal con división entera exacta',()=>{
 const plan=E.debtSchedule({id:'max-schedule',principal:Number.MAX_SAFE_INTEGER,paid:0,annualRateBps:0,installments:3,firstDueDate:'2026-01-31',currency:'DOP'});
 assert.equal(plan.totalPrincipal,Number.MAX_SAFE_INTEGER);
 assert.equal(plan.rows[0].principal,Number(BigInt(Number.MAX_SAFE_INTEGER)/3n));
 assert.equal(plan.rows[1].principal,Number(BigInt(Number.MAX_SAFE_INTEGER)/3n));
 assert.equal(plan.rows[2].principal,Number.MAX_SAFE_INTEGER-2*Number(BigInt(Number.MAX_SAFE_INTEGER)/3n));
 assert.equal(plan.remainingBalance,0);
});

test('rechaza extractos bancarios con más de 5.000 filas antes de intentar conciliarlos',()=>{
 const state=E.addAccount(E.createState(),{id:'bank-large',name:'Banco',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'bank'});
 const movements=Array.from({length:5001},(_,i)=>({id:'statement-'+i,date:'2026-01-02',amount:100,direction:'debit'}));
 assert.throws(()=>E.matchBankStatement(state,{accountId:'bank-large',date:'2026-01-31',movements}),/5\.000 movimientos/);
});

test('una transferencia entre tarjetas no se clasifica como pago de tarjeta',()=>{
 let state=E.createState();
 state=E.addAccount(state,{id:'card-balance-source',name:'Tarjeta origen',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:30000,statementClosingDay:25,paymentDueDay:10});
 state=E.addAccount(state,{id:'card-balance-target',name:'Tarjeta destino',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:30000,statementClosingDay:25,paymentDueDay:10});
 state=E.postTransaction(state,{id:'card-balance-transfer',type:'transfer',accountId:'card-balance-source',toAccountId:'card-balance-target',amount:5000,date:'2026-04-10'});
 const statement=E.creditCardStatement(state,'card-balance-target','2026-04');
 const report=E.monthlyReportByCategory(state,'2026-04','DOP');
 assert.equal(statement.payments,0);
 assert.equal(report.cardPayments.length,0);
 assert.equal(E.creditCardStatus(state,'card-balance-source').owed,5000);
 assert.equal(E.creditCardStatus(state,'card-balance-target').owed,0);
});

test('revertir una transferencia entre tarjetas tampoco crea un pago de tarjeta',()=>{
 let state=E.createState();
 state=E.addAccount(state,{id:'card-reverse-source',name:'Tarjeta origen',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:30000,statementClosingDay:25,paymentDueDay:10});
 state=E.addAccount(state,{id:'card-reverse-target',name:'Tarjeta destino',currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:30000,statementClosingDay:25,paymentDueDay:10});
 state=E.postTransaction(state,{id:'card-reverse-transfer',type:'transfer',accountId:'card-reverse-source',toAccountId:'card-reverse-target',amount:5000,date:'2026-04-10'});
 state=E.reverseTransaction(state,'card-reverse-transfer','card-reverse-transfer-undo','2026-04-11');
 const statement=E.creditCardStatement(state,'card-reverse-target','2026-04');
 const report=E.monthlyReportByCategory(state,'2026-04','DOP');
 assert.equal(statement.payments,0);
 assert.equal(report.cardPayments.length,0);
 assert.equal(E.creditCardStatus(state,'card-reverse-source').owed,0);
 assert.equal(E.creditCardStatus(state,'card-reverse-target').owed,0);
 assert.equal(E.validateState(state),true);
});


test('la cuenta vinculada a una meta solo admite aportes y retiros controlados',()=>{
 let state=base();
 state=E.createGoal(state,{id:'goal-protected',name:'Ahorro protegido',currency:'DOP',target:30000,createdAt:'2026-01-01'});
 state=E.contributeFromAccount(state,'goal-protected','cash',8000,'goal-protected-save','2026-04-01');
 const savingsId='goal-savings-goal-protected';
 const balances=E.accountBalances(state);
 assert.throws(()=>E.postTransaction(state,{id:'goal-direct-expense',type:'expense',accountId:savingsId,category:'Compra',amount:1000,date:'2026-04-02'}),/Aportar o Retirar/);
 assert.throws(()=>E.postTransaction(state,{id:'goal-direct-transfer-out',type:'transfer',accountId:savingsId,toAccountId:'bank',amount:1000,date:'2026-04-02'}),/Aportar o Retirar/);
 assert.throws(()=>E.postTransaction(state,{id:'goal-direct-transfer-in',type:'transfer',accountId:'cash',toAccountId:savingsId,amount:1000,date:'2026-04-02'}),/Aportar o Retirar/);
 assert.throws(()=>E.postTransaction(state,{id:'goal-direct-income',type:'income',accountId:savingsId,category:'Ingreso',amount:1000,date:'2026-04-02'}),/Aportar o Retirar/);
 assert.deepEqual(E.accountBalances(state),balances);
 assert.equal(state.goals[0].saved,8000);
 const withdrawn=E.withdrawFromGoal(state,'goal-protected','bank',2500,'goal-protected-withdraw','2026-04-03');
 assert.equal(withdrawn.goals[0].saved,5500);
 assert.equal(E.accountBalances(withdrawn)[savingsId],5500);
 const reversed=E.reverseTransaction(withdrawn,'goal-protected-withdraw','goal-protected-withdraw-reversal','2026-04-04','Retiro duplicado');
 assert.equal(reversed.goals[0].saved,8000);
 assert.equal(E.accountBalances(reversed)[savingsId],8000);
 assert.equal(E.validateState(reversed),true);
});

test('revertir aportes y retiros de una meta sincroniza saldo, cuenta y auditoría',()=>{
 let state=base();
 state=E.createGoal(state,{id:'goal-reversal',name:'Fondo de emergencia',currency:'DOP',target:30000,createdAt:'2026-01-01'});
 state=E.contributeFromAccount(state,'goal-reversal','cash',8000,'goal-reversal-save','2026-04-01');
 const savingsId='goal-savings-goal-reversal';
 assert.equal(state.goals[0].saved,8000);
 assert.equal(E.accountBalances(state)[savingsId],8000);
 state=E.reverseTransaction(state,'goal-reversal-save','goal-reversal-save-undo','2026-04-02','Aporte duplicado');
 assert.equal(state.goals[0].saved,0);
 assert.equal(E.accountBalances(state)[savingsId],0);
 assert.equal(E.accountBalances(state).cash,100000);
 assert.equal(state.audit.at(-2).action,'goal.contribution.reversed');
 assert.equal(E.validateState(state),true);

 state=E.contributeFromAccount(state,'goal-reversal','cash',6000,'goal-reversal-save-2','2026-04-03');
 state=E.withdrawFromGoal(state,'goal-reversal','cash',2500,'goal-reversal-withdraw','2026-04-04');
 assert.equal(state.goals[0].saved,3500);
 assert.equal(E.accountBalances(state)[savingsId],3500);
 state=E.reverseTransaction(state,'goal-reversal-withdraw','goal-reversal-withdraw-undo','2026-04-05','Retiro duplicado');
 assert.equal(state.goals[0].saved,6000);
 assert.equal(E.accountBalances(state)[savingsId],6000);
 assert.equal(E.accountBalances(state).cash,94000);
 assert.equal(state.audit.at(-2).action,'goal.withdrawal.reversed');
 assert.equal(E.validateState(state),true);
});

test('transferencias internas y sus reversiones no se contabilizan como ingresos ni gastos',()=>{
 let s=base();
 const initialTotals=E.totalByCurrency(s);
 const moved=E.postTransaction(s,{id:'internal-transfer-report',type:'transfer',accountId:'cash',toAccountId:'bank',amount:25000,date:'2026-04-08',note:'Movimiento entre cuentas propias'});
 assert.deepEqual(E.monthlyReport(moved,'2026-04','DOP'),{month:'2026-04',currency:'DOP',income:0,expense:0,net:0});
 assert.deepEqual(E.totalByCurrency(moved),initialTotals);
 assert.equal(E.accountBalances(moved).cash,75000);
 assert.equal(E.accountBalances(moved).bank,75000);
 const reversed=E.reverseTransaction(moved,'internal-transfer-report','internal-transfer-report-reversal','2026-04-09');
 assert.deepEqual(E.monthlyReport(reversed,'2026-04','DOP'),{month:'2026-04',currency:'DOP',income:0,expense:0,net:0});
 assert.deepEqual(E.totalByCurrency(reversed),initialTotals);
 assert.equal(E.accountBalances(reversed).cash,100000);
 assert.equal(E.accountBalances(reversed).bank,50000);
 assert.throws(()=>E.reverseTransaction(reversed,'internal-transfer-report','internal-transfer-report-reversal-2','2026-04-10'),/ya fue revertido/);
});

test('monedas históricas mantienen saldos y reportes separados sin mezclar divisas',()=>{
 let state=E.createState();
 for(const [id,name,currency] of [['legacy-bgn','Cuenta BGN','BGN'],['legacy-ang','Cuenta ANG','ANG'],['legacy-zwl','Cuenta ZWL','ZWL']]){
  state=E.addAccount(state,{id,name,currency,openingBalance:10000,createdAt:'2026-01-01',kind:'bank'});
 }
 state=E.postTransaction(state,{id:'legacy-bgn-income',type:'income',accountId:'legacy-bgn',category:'Ingreso histórico',amount:12345,date:'2026-04-01'});
 state=E.postTransaction(state,{id:'legacy-bgn-expense',type:'expense',accountId:'legacy-bgn',category:'Gasto histórico',amount:2345,date:'2026-04-02'});
 state=E.postTransaction(state,{id:'legacy-ang-income',type:'income',accountId:'legacy-ang',category:'Ingreso histórico',amount:1000,date:'2026-04-01'});
 state=E.postTransaction(state,{id:'legacy-zwl-income',type:'income',accountId:'legacy-zwl',category:'Ingreso histórico',amount:500,date:'2026-04-01'});
 assert.deepEqual(E.totalByCurrency(state),{BGN:20000,ANG:11000,ZWL:10500});
 assert.deepEqual(E.monthlyReport(state,'2026-04','BGN'),{month:'2026-04',currency:'BGN',income:12345,expense:2345,net:10000});
 assert.deepEqual(E.monthlyReport(state,'2026-04','ANG'),{month:'2026-04',currency:'ANG',income:1000,expense:0,net:1000});
 assert.deepEqual(E.monthlyReport(state,'2026-04','ZWL'),{month:'2026-04',currency:'ZWL',income:500,expense:0,net:500});
 assert.equal(E.accountBalances(state)['legacy-bgn'],20000);
 assert.equal(E.accountBalances(state)['legacy-ang'],11000);
 assert.equal(E.accountBalances(state)['legacy-zwl'],10500);
 assert.equal(E.validateState(state),true);
});

test('transferencias y conversiones con monedas históricas exigen igualdad o tasa explícita',()=>{
 let state=E.createState();
 for(const [id,name,currency,balance] of [
  ['bgn-source','Cuenta antigua BGN','BGN',50000],
  ['bgn-destination','Otra cuenta BGN','BGN',10000],
  ['ang-destination','Cuenta antigua ANG','ANG',10000],
  ['usd-destination','Cuenta USD','USD',0]
 ]) state=E.addAccount(state,{id,name,currency,openingBalance:balance,createdAt:'2026-01-01',kind:'bank'});
 state=E.postTransaction(state,{id:'historical-same-currency-transfer',type:'transfer',accountId:'bgn-source',toAccountId:'bgn-destination',amount:5000,date:'2026-04-10'});
 assert.equal(E.accountBalances(state)['bgn-source'],45000);
 assert.equal(E.accountBalances(state)['bgn-destination'],15000);
 assert.throws(()=>E.postTransaction(state,{id:'historical-cross-currency-transfer',type:'transfer',accountId:'bgn-source',toAccountId:'ang-destination',amount:1000,date:'2026-04-11'}),/monedas distintas/);
 state=E.postCurrencyExchange(state,{id:'historical-explicit-exchange',fromAccountId:'bgn-source',toAccountId:'usd-destination',fromAmount:10000,toAmount:580,rateNumerator:29,rateDenominator:500,date:'2026-04-12'});
 assert.equal(E.accountBalances(state)['bgn-source'],35000);
 assert.equal(E.accountBalances(state)['usd-destination'],580);
 assert.deepEqual(E.totalByCurrency(state),{BGN:50000,ANG:10000,USD:580});
 assert.equal(E.validateState(state),true);
 const restored=E.importBackup(E.exportBackup(state));
 assert.deepEqual(E.accountBalances(restored),E.accountBalances(state));
 assert.deepEqual(E.totalByCurrency(restored),E.totalByCurrency(state));
});

test('rechaza legacyId arbitrario como bypass de validación de saldo histórico',()=>{let s=base();s.transactions.push({id:'forged-expense',type:'expense',accountId:'cash',category:'Comida',amount:150001,date:'2026-02-01',legacyId:'forged'});assert.throws(()=>E.validateState(s),/Referencia de migración heredada inválida/);});

test('el motor rechaza códigos de moneda que no pertenecen al catálogo ISO admitido',()=>{
 const state=E.createState();
 assert.throws(()=>E.addAccount(state,{id:'bad-currency',name:'Cuenta inválida',currency:'ZZZ',openingBalance:0,createdAt:'2026-01-01'}),/ISO 4217/);
 const forged=E.createState();forged.accounts.push({id:'bad-currency',name:'Cuenta inválida',currency:'ZZZ',openingBalance:0,createdAt:'2026-01-01'});
 assert.throws(()=>E.validateState(forged),/ISO 4217/);
 assert.throws(()=>E.setPrimaryCurrency(state,'ZZZ'),/Moneda principal inválida/);
});
test('el motor conserva compatibilidad con códigos históricos reconocidos por el catálogo',()=>{
 let state=E.addAccount(E.createState(),{id:'historical-ang',name:'Cuenta histórica',currency:'ANG',openingBalance:12500,createdAt:'2026-01-01'});
 state=E.addAccount(state,{id:'historical-bgn',name:'Cuenta histórica BGN',currency:'BGN',openingBalance:7500,createdAt:'2026-01-01'});
 assert.deepEqual(E.accountBalances(state),{'historical-ang':12500,'historical-bgn':7500});
 assert.equal(E.monthlyReport(state,'2026-01','ANG').currency,'ANG');
});

test('el vencimiento de tarjeta nunca coincide ni precede al corte cuando ambos días se ajustan al fin de febrero',()=>{
 const cases=[
  {closing:31,due:31,expected:'2026-03-31'},
  {closing:28,due:31,expected:'2026-03-31'},
  {closing:31,due:28,expected:'2026-03-28'},
  {closing:31,due:30,expected:'2026-03-30'}
 ];
 for(const [index,item] of cases.entries()){
  let s=E.createState();
  s=E.addAccount(s,{id:'card-due-edge-'+index,name:'Tarjeta '+index,currency:'DOP',openingBalance:0,createdAt:'2026-01-01',kind:'credit_card',creditLimit:100000,statementClosingDay:item.closing,paymentDueDay:item.due});
  const statement=E.creditCardStatement(s,'card-due-edge-'+index,'2026-02');
  assert.equal(statement.closingDate,'2026-02-'+String(Math.min(item.closing,28)).padStart(2,'0'));
  assert.equal(statement.paymentDueDate,item.expected);
  assert.ok(statement.paymentDueDate>statement.closingDate);
 }
});
