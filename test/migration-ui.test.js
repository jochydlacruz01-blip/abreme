const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../app/src/main/assets');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');

test('la interfaz carga los motores antes del código de aplicación',()=>{
  assert.ok(html.indexOf('engines/finance-engine.js')<html.indexOf('engines/storage-adapter.js'));
  assert.ok(html.indexOf('engines/storage-adapter.js')<html.indexOf('app.js'));
});

test('la interfaz ofrece una vista previa de migración claramente no destructiva',()=>{
  assert.match(html,/id="previsualizar"/);
  assert.match(html,/role="status"/);
  assert.match(app,/previewLegacyMigration\(db/);
  assert.match(app,/sin cambios guardados/);
  assert.match(app,/La clave actual/);
  assert.doesNotMatch(app,/commitPreparedMigration\s*\(/);
  assert.doesNotMatch(app,/loadOrMigrate\s*\(/);
});

test('el primer inicio muestra bienvenida y configuración, no la pantalla heredada larga',()=>{
  assert.match(html,/<section id="finance-onboarding"[\s\S]*?Controla tu dinero. Construye tu futuro/);
  assert.match(html,/<div id="legacy-panel" hidden>/);
  assert.ok(html.indexOf('id="finance-onboarding"')<html.indexOf('id="legacy-panel"'),'La bienvenida debe aparecer antes del panel heredado');
  assert.match(html,/welcome-features/);
  assert.match(html,/welcome-setup/);
  assert.doesNotMatch(html,/class="welcome-migration"[^>]*>[\s\S]*?tus datos anteriores se revisarán/,'La bienvenida no debe mostrar el aviso de migración eliminado');
  assert.match(app,/previewLegacyMigration\(db/,'La revisión de datos heredados debe seguir disponible internamente');
});
