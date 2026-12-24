const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..','app','src','main','assets');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const ui=fs.readFileSync(path.join(root,'engines','finance-ui.js'),'utf8');
const workspace=fs.readFileSync(path.join(root,'engines','finance-workspace.js'),'utf8');
const actions=[...new Set([...html.matchAll(/data-finance-action="([^"]+)"/g)].map(m=>m[1]))];
const cases=[...ui.matchAll(/case '([^']+)':/g)].map(m=>m[1]);
const apiMatch=workspace.match(/const api=\{([^}]+)\}/);
const api=apiMatch?apiMatch[1].split(',').map(x=>x.trim()):[];
const calls=[...new Set([...ui.matchAll(/W\.([A-Za-z_$][\w$]*)\s*\(/g)].map(m=>m[1]))];
test('cada formulario financiero tiene manejador y cada llamada existe en el workspace',()=>{
 assert.ok(apiMatch,'El workspace debe exponer su API');
 assert.deepEqual(actions.filter(action=>!cases.includes(action)),[]);
 assert.deepEqual(calls.filter(method=>!api.includes(method)),[]);
});
test('la interfaz permite cero intereses y conciliación o ajuste con saldo cero',()=>{
 assert.match(ui,/const cents=\(v,allowZero=false\)/);
 assert.match(ui,/cents\(f\('interestAmount'\)\|\|'0',true\)/);
 assert.match(ui,/cents\(f\('target'\),true\)/);
 assert.match(ui,/cents\(f\('reported'\),true\)/);
});
test('la interfaz conserva los flujos de respaldo, recuperación y conciliación histórica',()=>{
 for(const action of ['reconcile','backup','restore','replace','exchange','reverse'])assert.ok(actions.includes(action),action);
 assert.match(ui,/W\.recordReconciliation\(/);
 assert.match(ui,/W\.replaceBackup\(/);
});

test('el registro financiero ofrece categorías de gastos predefinidas y permite categorías personalizadas',()=>{
 const catalog=html.match(/<datalist id="finance-expense-categories">([\\s\\S]*?)<\\/datalist>/);
 assert.ok(catalog,'Debe existir el catálogo de categorías');
 for(const group of ['Alimentación','Vivienda','Educación','Salud','Personal','Familia','Vehículo','Finanzas','Impuestos y trámites','Trabajo','Extraordinarios'])assert.ok(catalog[1].includes(group),'Falta grupo '+group);
 const categoryFields=[...html.matchAll(/<input name="category"([^>]*)>/g)].map(m=>m[1]);
 assert.ok(categoryFields.length>=3,'Los movimientos, presupuestos y recurrencias deben aceptar categoría');
 assert.ok(categoryFields.every(attrs=>attrs.includes('list="finance-expense-categories"')),'Todos los campos deben mostrar sugerencias sin bloquear categorías propias');
 assert.match(html,/categoría personalizada/i);
});
