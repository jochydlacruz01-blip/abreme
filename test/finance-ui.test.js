const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const ui=fs.readFileSync('app/src/main/assets/engines/finance-ui.js','utf8');
const html=fs.readFileSync('app/src/main/assets/index.html','utf8');
test('el controlador financiero de interfaz tiene sintaxis JavaScript válida',()=>{assert.doesNotThrow(()=>new vm.Script(ui));});
test('la pantalla conserva el modo heredado y carga el espacio financiero después de sus servicios',()=>{
 assert.match(html,/id="finance-activate"/);
 assert.match(html,/data-finance-action="transaction"/);
 assert.match(html,/data-finance-action="adjust"/);
 assert.match(html,/data-finance-action="reconcile"/);
 assert.match(html,/data-finance-action="exchange"/);
 assert.match(html,/data-finance-action="debt-pay"/);
 assert.match(html,/data-finance-action="goal-add"/);
 assert.match(html,/data-finance-action="recurrence-run"/);
 assert.match(html,/data-finance-action="replace"/);
 assert.ok(html.indexOf('engines/finance-workspace.js')<html.indexOf('engines/finance-ui.js'));
 assert.match(html,/id="guardar"/);
});
