const test=require('node:test');const assert=require('node:assert/strict');
const E=require('../app/src/main/assets/engines/finance-engine.js');
const C=require('../app/src/main/assets/engines/currency-catalog.js');
global.MiSueldoFinance=E;
global.MiSueldoCurrencyCatalog=C;
const A=require('../app/src/main/assets/engines/storage-adapter.js');
const legacy=()=>({movs:[
{id:'m1',tipo:'i',cat:'Sueldo',monto:125000,fecha:'2026-02-01',nota:'Nómina'},
{id:'m2',tipo:'g',cat:'Comida',monto:2500,fecha:'2026-02-02',nota:'Compra'},
{id:'m3',fid:'f1',tipo:'g',cat:'Alquiler',monto:30000,fecha:'2026-02-05',nota:'Renta'}
],fijos:[{id:'f1',tipo:'g',cat:'Alquiler',monto:30000,dia:5,nota:'Renta',desde:'2026-01'}],pres:{Comida:20000}});
test('migra movimientos y cuentas sin alterar la base antigua',()=>{
 const old=legacy(),before=JSON.stringify(old);
 const result=A.migrateLegacyDatabase(old,{currency:'DOP'});
 assert.equal(JSON.stringify(old),before);
 assert.equal(result.data.accounts[0].id,'legacy-cash');
 assert.equal(E.accountBalances(result.data)['legacy-cash'],92500);
 assert.equal(result.data.transactions.length,3);
 assert.equal(result.data.recurrences.length,1);
 assert.deepEqual(result.legacyPreserved.pres,{Comida:20000});
});
test('una migración repetida produce el mismo resultado y no duplica registros',()=>{
 const old=legacy();
 const a=A.migrateLegacyDatabase(old,{currency:'DOP'});
 const b=A.migrateLegacyDatabase(old,{currency:'DOP'});
 assert.deepEqual(a,b);
 assert.equal(a.data.transactions.length,3);
});
test('movimientos históricos vinculados al fijo impiden duplicado del mes',()=>{
 const result=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 const generated=E.generateRecurring(result.data,'2026-02');
 assert.equal(generated.created,0);
 const next=E.generateRecurring(result.data,'2026-03');
 assert.equal(next.created,1);
});
test('rechaza IDs repetidos, fechas imposibles y monedas inválidas',()=>{
 const bad=legacy();bad.movs.push({...bad.movs[0]});
 assert.throws(()=>A.migrateLegacyDatabase(bad,{currency:'DOP'}));
 const badDate=legacy();badDate.movs[0].fecha='2026-02-30';
 assert.throws(()=>A.migrateLegacyDatabase(badDate,{currency:'DOP'}));
 assert.throws(()=>A.migrateLegacyDatabase(legacy(),{currency:'DOP$'}));
});

test('persistencia versionada verifica escritura y conserva la clave db',()=>{
 const values=new Map([['db',JSON.stringify(legacy())]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const first=A.loadOrMigrate(storage,legacy(),{currency:'DOP'});
 assert.equal(first.migrated,true);
 assert.equal(values.get('db'),JSON.stringify(legacy()));
 const second=A.loadOrMigrate(storage,{}, {currency:'DOP'});
 assert.equal(second.migrated,false);
 assert.deepEqual(second.state,first.state);
});
test('no sobrescribe un almacenamiento financiero existente dañado',()=>{
 const values=new Map([[A.STORAGE_KEY,'{mal json'],['db',JSON.stringify(legacy())]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 assert.throws(()=>A.loadOrMigrate(storage,legacy()));
 assert.equal(values.get(A.STORAGE_KEY),'{mal json');
});
test('si falla la escritura no se altera la base heredada',()=>{
 const old=legacy(),before=JSON.stringify(old);
 const storage={getItem:()=>null,setItem:()=>{throw new Error('quota')},removeItem:()=>{}};
 assert.throws(()=>A.loadOrMigrate(storage,old));
 assert.equal(JSON.stringify(old),before);
});

test('la migración automática elimina una escritura parcial si la verificación falla',()=>{
 const values=new Map(),old=legacy();
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v.slice(0,20)),removeItem:k=>values.delete(k)};
 assert.throws(()=>A.loadOrMigrate(storage,old,{currency:'DOP'}),/verificar/);
 assert.equal(values.has(A.STORAGE_KEY),false);
 assert.deepEqual(old,legacy());
});
test('respaldo completo conserva los presupuestos heredados',()=>{
 const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 const raw=A.exportStorageBackup(envelope);
 const restored=A.importStorageBackup(raw);
 assert.deepEqual(restored.legacyPreserved,{pres:{Comida:20000}});
 assert.deepEqual(restored.data,envelope.data);
});
test('rechaza respaldo con presupuestos heredados malformados',()=>{
 const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 envelope.legacyPreserved={pres:{Comida:'20000'}};
 assert.throws(()=>A.exportStorageBackup(envelope));
});

test('rechaza meses y fechas imposibles al migrar datos heredados',()=>{
 const badMonth=legacy();badMonth.fijos[0].desde='2026-13';
 assert.throws(()=>A.migrateLegacyDatabase(badMonth,{currency:'DOP'}),/fijo/);
 const badDay=legacy();badDay.fijos[0].desde='2026-02-30';
 assert.throws(()=>A.migrateLegacyDatabase(badDay,{currency:'DOP'}),/fijo/);
 const badMovement=legacy();badMovement.movs[0].fecha='2026-02-30';
 assert.throws(()=>A.migrateLegacyDatabase(badMovement,{currency:'DOP'}),/Fecha de migración|Movimiento/);
 const badReference=legacy();badReference.movs[0].fid=42;
 assert.throws(()=>A.migrateLegacyDatabase(badReference,{currency:'DOP'}),/Movimiento/);
});
test('rechaza notas con tipo incorrecto y fecha de migración inválida',()=>{
 const badNote=legacy();badNote.movs[0].nota={texto:'x'};
 assert.throws(()=>A.migrateLegacyDatabase(badNote,{currency:'DOP'}));
 assert.throws(()=>A.migrateLegacyDatabase(legacy(),{currency:'DOP',migrationDate:'2026-02-30'}));
});

test('rechaza límites de presupuestos heredados inválidos antes de migrar',()=>{
 const negative=legacy();negative.pres.Comida=-1;
 assert.throws(()=>A.migrateLegacyDatabase(negative,{currency:'DOP'}),/Presupuesto/);
 const fractional=legacy();fractional.pres.Comida=10.5;
 assert.throws(()=>A.migrateLegacyDatabase(fractional,{currency:'DOP'}),/Presupuesto/);
 const malformed=legacy();malformed.pres['   ']=100;
 assert.throws(()=>A.migrateLegacyDatabase(malformed,{currency:'DOP'}),/Presupuesto/);
});

test('la vista previa de migración no escribe ni modifica la base heredada',()=>{
 const old=legacy(),before=JSON.stringify(old),values=new Map([['db',before]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const preview=A.previewLegacyMigration(old,{currency:'DOP'});
 assert.deepEqual(preview.summary,{accounts:1,transactions:3,recurrences:1,preservedBudgets:1,currency:'DOP',legacyCurrency:'DOP'});
 assert.equal(values.size,1);
 assert.equal(values.get('db'),before);
 assert.equal(JSON.stringify(old),before);
});
test('la confirmación explícita guarda en clave separada y no sobrescribe una migración previa',()=>{
 const old=legacy(),before=JSON.stringify(old),values=new Map([['db',before]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const preview=A.previewLegacyMigration(old,{currency:'DOP'});
 const result=A.commitPreparedMigration(storage,preview.envelope);
 assert.equal(result.committed,true);
 assert.equal(result.state.transactions.length,3);
 assert.equal(values.get('db'),before);
 assert.throws(()=>A.commitPreparedMigration(storage,preview.envelope),/Ya existen datos/);
 assert.equal(values.get('db'),before);
});
test('la confirmación rechaza sobrescribir un respaldo financiero existente',()=>{
 const values=new Map([[A.STORAGE_KEY,'contenido existente']]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v)};
 const preview=A.previewLegacyMigration(legacy(),{currency:'DOP'});
 assert.throws(()=>A.commitPreparedMigration(storage,preview.envelope),/Ya existen datos/);
 assert.equal(values.get(A.STORAGE_KEY),'contenido existente');
});


test('restaura respaldo financiero en almacenamiento vacío y verifica lectura posterior',()=>{
 const source=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 const raw=A.exportStorageBackup(source);
 const values=new Map([['db',JSON.stringify(legacy())]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const restored=A.restoreStorageBackup(storage,raw);
 assert.equal(restored.restored,true);
 assert.equal(restored.state.transactions.length,3);
 assert.deepEqual(restored.legacyPreserved,{pres:{Comida:20000}});
 assert.equal(values.get('db'),JSON.stringify(legacy()));
});
test('restauración rechaza almacenamiento ocupado o respaldo corrupto sin sobrescribir',()=>{
 const occupied=new Map([[A.STORAGE_KEY,'datos actuales']]);
 const storage={getItem:k=>occupied.has(k)?occupied.get(k):null,setItem:(k,v)=>occupied.set(k,v),removeItem:k=>occupied.delete(k)};
 const raw=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 assert.throws(()=>A.restoreStorageBackup(storage,raw),/no sobrescribirá/);
 assert.equal(occupied.get(A.STORAGE_KEY),'datos actuales');
 const empty=new Map();
 const blank={getItem:k=>empty.has(k)?empty.get(k):null,setItem:(k,v)=>empty.set(k,v),removeItem:k=>empty.delete(k)};
 assert.throws(()=>A.restoreStorageBackup(blank,'{mal json'));
 assert.equal(empty.has(A.STORAGE_KEY),false);
});


test('restauración elimina escritura parcial si falla la verificación de lectura',()=>{
 const values=new Map();
 const storage={getItem:k=>values.has(k)?'contenido-alterado':null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const raw=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 assert.throws(()=>A.restoreStorageBackup(storage,raw),/verificar/);
 assert.equal(values.has(A.STORAGE_KEY),false);
});


test('recupera sobre almacenamiento existente solo con confirmación exacta del estado previo',()=>{
 const current=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 const replacement=structuredClone(current);replacement.data.transactions[0].amount=130000;
 const raw=A.exportStorageBackup(replacement),oldRaw=A.exportStorageBackup(current),values=new Map([[A.STORAGE_KEY,oldRaw]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 assert.throws(()=>A.replaceStorageBackup(storage,raw,'contenido obsoleto'),/cambió/);
 const result=A.replaceStorageBackup(storage,raw,oldRaw);
 assert.equal(result.replaced,true);
 assert.equal(result.state.transactions[0].amount,130000);
});
test('recuperación restaura el respaldo anterior si falla la verificación de escritura',()=>{
 const current=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 const replacement=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'USD'}));
 const values=new Map([[A.STORAGE_KEY,current]]);let writes=0;
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>{writes++;values.set(k,writes===1?v+'bad':v);}};
 assert.throws(()=>A.replaceStorageBackup(storage,replacement,current),/verificar/);
 assert.equal(values.get(A.STORAGE_KEY),current);
});


test('reemplazo restaura byte por byte el respaldo previo si la escritura falla después de escribir parcialmente',()=>{
 const current=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 const replacement=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'USD'}));
 const values=new Map([[A.STORAGE_KEY,current]]);let writes=0;
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>{writes++;if(writes===1){values.set(k,v.slice(0,Math.floor(v.length/2)));throw new Error('fallo tras escritura parcial');}values.set(k,v);}};
 assert.throws(()=>A.replaceStorageBackup(storage,replacement,current),/fallo tras escritura parcial/);
 assert.equal(values.get(A.STORAGE_KEY),current);
 assert.equal(writes,2);
});
test('restauración limpia la clave financiera si la escritura falla después de crearla parcialmente',()=>{
 const values=new Map();let writes=0;
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>{writes++;values.set(k,v.slice(0,Math.floor(v.length/2)));throw new Error('escritura interrumpida');},removeItem:k=>values.delete(k)};
 const raw=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 assert.throws(()=>A.restoreStorageBackup(storage,raw),/escritura interrumpida/);
 assert.equal(values.has(A.STORAGE_KEY),false);
});
test('restauración informa fallo crítico cuando no puede limpiar una escritura parcial',()=>{
 const values=new Map();
 const storage={getItem:k=>values.has(k)?'contenido parcial':null,setItem:(k,v)=>values.set(k,v.slice(0,10)),removeItem:k=>{throw new Error('almacenamiento bloqueado');}};
 const raw=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 assert.throws(()=>A.restoreStorageBackup(storage,raw),/no se pudo verificar la limpieza/);
 assert.equal(values.has(A.STORAGE_KEY),true);
});
test('migración confirmada elimina la escritura parcial cuando falla su verificación',()=>{
 const values=new Map();let writes=0;
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>{writes++;values.set(k,v.slice(0,12));},removeItem:k=>values.delete(k)};
 const preview=A.previewLegacyMigration(legacy(),{currency:'DOP'});
 assert.throws(()=>A.commitPreparedMigration(storage,preview.envelope),/verificar/);
 assert.equal(values.has(A.STORAGE_KEY),false);
});
test('migración confirmada exige capacidad de rollback antes de escribir',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)};
 const preview=A.previewLegacyMigration(legacy(),{currency:'DOP'});
 assert.throws(()=>A.commitPreparedMigration(storage,preview.envelope),/rollback seguro/);
 assert.equal(values.has(A.STORAGE_KEY),false);
});
test('la fecha de apertura migrada usa el movimiento histórico más antiguo aunque el arreglo no esté ordenado',()=>{
 const data={movs:[{id:'later',tipo:'i',cat:'Trabajo',monto:100,fecha:'2026-03-10'},{id:'earlier',tipo:'g',cat:'Comida',monto:50,fecha:'2026-01-05'}],fijos:[],pres:{}};
 const migrated=A.migrateLegacyDatabase(data,{currency:'DOP',migrationDate:'2026-05-01'});
 assert.equal(migrated.data.accounts[0].createdAt,'2026-01-05');
});


test('la vista previa y migración rechazan historiales que desbordan el saldo acumulado',()=>{
 const data={movs:[{id:'max-income',tipo:'i',cat:'Trabajo',monto:Number.MAX_SAFE_INTEGER,fecha:'2026-01-01'},{id:'extra-income',tipo:'i',cat:'Trabajo',monto:1,fecha:'2026-01-02'}],fijos:[],pres:{}};
 assert.throws(()=>A.previewLegacyMigration(data,{currency:'DOP',migrationDate:'2026-01-03'}),/límite seguro/);
});

test('la migración conserva en DOP los importes heredados y respeta la moneda principal elegida',()=>{
 const result=A.migrateLegacyDatabase(legacy(),{currency:'EUR',migrationDate:'2026-06-01'});
 assert.equal(result.data.settings.primaryCurrency,'EUR');
 assert.equal(result.data.accounts[0].currency,'DOP');
 assert.equal(E.accountBalances(result.data)['legacy-cash'],92500);
 const preview=A.previewLegacyMigration(legacy(),{currency:'EUR',migrationDate:'2026-06-01'});
 assert.equal(preview.summary.currency,'EUR');
 assert.equal(preview.summary.legacyCurrency,'DOP');
});
test('una instalación nueva sin datos heredados crea su primera cuenta en la moneda elegida',()=>{
 const result=A.migrateLegacyDatabase({movs:[],fijos:[],pres:{}},{currency:'EUR',migrationDate:'2026-06-01'});
 assert.equal(result.data.settings.primaryCurrency,'EUR');
 assert.equal(result.data.accounts[0].currency,'EUR');
});

test('rechaza códigos de moneda con formato válido pero no incluidos en ISO 4217',()=>{
 assert.throws(()=>A.migrateLegacyDatabase(legacy(),{currency:'ZZZ'}),/ISO 4217/);
 assert.throws(()=>A.migrateLegacyDatabase(legacy(),{currency:'XXX'}),/ISO 4217/);
 const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 envelope.data.accounts[0].currency='ZZZ';
 assert.throws(()=>A.importStorageBackup(envelope),/ISO 4217/);
});

test('rechaza códigos de moneda no ISO dentro del historial de conciliación del respaldo',()=>{
 const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 envelope.data.audit.push({id:'audit-bad-currency',action:'bank.statement.reconciled',entityId:'legacy-cash',date:'2026-02-03',currency:'ZZZ'});
 assert.throws(()=>A.importStorageBackup(envelope),/ISO 4217/);
});

test('prepara copias heredadas para restaurar sin convertir sus importes DOP',()=>{
 const old=legacy(),raw=JSON.stringify(old);
 const prepared=A.prepareStorageBackup(raw,{currency:'EUR',migrationDate:'2026-06-01'});
 const restored=A.importStorageBackup(prepared);
 assert.equal(restored.data.settings.primaryCurrency,'EUR');
 assert.equal(restored.data.accounts[0].currency,'DOP');
 assert.equal(E.accountBalances(restored.data)['legacy-cash'],92500);
 assert.equal(restored.data.transactions.length,3);
 assert.deepEqual(restored.legacyPreserved.pres,{Comida:20000});
 assert.deepEqual(old,legacy());
});
test('preparar respaldo nuevo conserva su contenido y rechaza JSON ajeno',()=>{
 const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 const prepared=A.prepareStorageBackup(A.exportStorageBackup(envelope),{currency:'EUR',migrationDate:'2026-06-01'});
 assert.deepEqual(A.importStorageBackup(prepared),A.importStorageBackup(A.exportStorageBackup(envelope)));
 assert.throws(()=>A.prepareStorageBackup(JSON.stringify({other:'data'}),{currency:'DOP',migrationDate:'2026-06-01'}),/incompatible/);
});


test('detecta rollback silencioso fallido durante la migración automática',()=>{
 const values=new Map();const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v.slice(0,15)),removeItem:()=>{}};
 assert.throws(()=>A.loadOrMigrate(storage,legacy(),{currency:'DOP'}),/no se pudo verificar la limpieza/);
 assert.equal(values.has(A.STORAGE_KEY),true);
});

test('detecta rollback silencioso fallido durante la restauración',()=>{
 const values=new Map();const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v.slice(0,15)),removeItem:()=>{}};
 const raw=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 assert.throws(()=>A.restoreStorageBackup(storage,raw),/no se pudo verificar la limpieza/);
 assert.equal(values.has(A.STORAGE_KEY),true);
});

test('detecta rollback silencioso fallido durante la recuperación',()=>{
 const current=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'DOP'}));
 const replacement=A.exportStorageBackup(A.migrateLegacyDatabase(legacy(),{currency:'EUR'}));
 const values=new Map([[A.STORAGE_KEY,current]]);let writes=0;
 const storage={getItem:k=>values.get(k)||null,setItem:(k,v)=>{writes++;if(writes===1)values.set(k,v.slice(0,20));}};
 assert.throws(()=>A.replaceStorageBackup(storage,replacement,current),/no se pudo verificar la restauración/);
 assert.notEqual(values.get(A.STORAGE_KEY),current);
});

test('restaurar o reemplazar un respaldo financiero conserva intactas las preferencias personales',()=>{
 const source=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 const raw=A.exportStorageBackup(source);
 const preferenceKey='misueldo.preferences.v1';
 const personalPreferences=JSON.stringify({userDisplayName:'Isaias',primaryCurrency:'DOP'});
 const values=new Map([[preferenceKey,personalPreferences]]);
 const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const restored=A.restoreStorageBackup(storage,raw);
 assert.equal(restored.restored,true);
 assert.equal(values.get(preferenceKey),personalPreferences);
 const current=values.get(A.STORAGE_KEY);
 const replacement=structuredClone(source);
 replacement.data.transactions[0].amount+=100;
 const replacementRaw=A.exportStorageBackup(replacement);
 const replaced=A.replaceStorageBackup(storage,replacementRaw,current);
 assert.equal(replaced.replaced,true);
 assert.equal(values.get(preferenceKey),personalPreferences);
 assert.equal(JSON.parse(values.get(preferenceKey)).userDisplayName,'Isaias');
});


test('respaldos conservan monedas históricas ISO sin ofrecerlas para cuentas nuevas',()=>{
 for(const currency of ['BGN','ANG','ZWL']){
  const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
  envelope.data.accounts[0].currency=currency;
  const raw=A.exportStorageBackup(envelope);
  const restored=A.importStorageBackup(raw);
  assert.equal(restored.data.accounts[0].currency,currency);
  assert.equal(C.valid(currency),true);
  assert.equal(C.list().some(item=>item.code===currency),false);
  assert.equal(C.digits(currency),2);
 }
});


test('cierres mensuales y auditoría de conciliación conservan monedas ISO históricas',()=>{
 const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 envelope.data.accounts[0].currency='BGN';
 const closed=E.closeMonth(envelope.data,'2026-02','BGN','historical-close','2026-02-28');
 const reconciliation=structuredClone(closed);
 reconciliation.audit.push({id:'historical-reconciliation',action:'bank.statement.reconciled',entityId:'legacy-cash',date:'2026-02-28',amount:0,currency:'BGN',fingerprint:'historical-fingerprint',confirmed:[],pending:[],ignored:[],unmatchedLedger:[]});
 E.validateState(reconciliation);
 const restored=A.importStorageBackup(A.exportStorageBackup({...envelope,data:reconciliation}));
 assert.equal(restored.data.monthlyClosures[0].currency,'BGN');
 assert.equal(restored.data.monthlyClosures[0].snapshot.currency,'BGN');
 assert.equal(restored.data.audit.find(x=>x.id==='historical-reconciliation').currency,'BGN');
});

test('respaldos conservan una moneda principal histórica sin ofrecerla como opción nueva',()=>{
 for(const currency of ['BGN','ANG','ZWL']){
  const envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
  envelope.data.settings.primaryCurrency=currency;
  const restored=A.importStorageBackup(A.exportStorageBackup(envelope));
  assert.equal(restored.data.settings.primaryCurrency,currency);
  assert.equal(C.valid(restored.data.settings.primaryCurrency),true);
  assert.equal(C.list().some(row=>row.code===currency),false);
 }
});

test('respaldos conservan movimientos reales y reportes de cuentas con monedas históricas',()=>{
 let envelope=A.migrateLegacyDatabase(legacy(),{currency:'DOP'});
 let state=envelope.data;
 state.accounts[0].currency='BGN';
 state=E.addAccount(state,{id:'legacy-ang-backup',name:'Cuenta ANG antigua',currency:'ANG',openingBalance:7000,createdAt:'2026-01-01',kind:'bank'});
 state=E.addAccount(state,{id:'legacy-zwl-backup',name:'Cuenta ZWL antigua',currency:'ZWL',openingBalance:9000,createdAt:'2026-01-01',kind:'bank'});
 state=E.postTransaction(state,{id:'legacy-ang-backup-income',type:'income',accountId:'legacy-ang-backup',category:'Ingreso anterior',amount:1200,date:'2026-02-10'});
 state=E.postTransaction(state,{id:'legacy-zwl-backup-expense',type:'expense',accountId:'legacy-zwl-backup',category:'Gasto anterior',amount:500,date:'2026-02-11'});
 E.validateState(state);
 const restored=A.importStorageBackup(A.exportStorageBackup({...envelope,data:state}));
 assert.equal(restored.data.transactions.some(t=>t.id==='legacy-ang-backup-income'),true);
 assert.equal(restored.data.transactions.some(t=>t.id==='legacy-zwl-backup-expense'),true);
 assert.equal(E.accountBalances(restored.data)['legacy-cash'],92500);
 assert.equal(E.accountBalances(restored.data)['legacy-ang-backup'],8200);
 assert.equal(E.accountBalances(restored.data)['legacy-zwl-backup'],8500);
 assert.deepEqual(E.totalByCurrency(restored.data),{BGN:92500,ANG:8200,ZWL:8500});
 assert.deepEqual(E.monthlyReport(restored.data,'2026-02','BGN'),{month:'2026-02',currency:'BGN',income:125000,expense:32500,net:92500});
 assert.deepEqual(E.monthlyReport(restored.data,'2026-02','ANG'),{month:'2026-02',currency:'ANG',income:1200,expense:0,net:1200});
 assert.deepEqual(E.monthlyReport(restored.data,'2026-02','ZWL'),{month:'2026-02',currency:'ZWL',income:0,expense:500,net:-500});
});
