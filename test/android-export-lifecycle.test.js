const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('app/src/main/java/com/isaias/misueldo/MainActivity.kt','utf8');
test('los archivos de respaldo y CSV pendientes sobreviven a la recreación de Activity',()=>{
 assert.match(source,/override fun onSaveInstanceState\(outState: Bundle\)/);
 assert.match(source,/STATE_PENDING_BACKUP_FILE/);
 assert.match(source,/STATE_PENDING_CSV_FILE/);
 assert.match(source,/File\.createTempFile\("primordiasfinanc-backup-/);
 assert.match(source,/File\.createTempFile\("primordiasfinanc-csv-/);
 assert.doesNotMatch(source,/pendingBackupContent|pendingCsvContent/);
});
test('Android relee y compara los bytes del archivo con un límite de tamaño antes de confirmar que se guardó',()=>{
 assert.match(source,/contentResolver\.openInputStream\(uri\).*?input\.read\(buffer\)/s);
 assert.match(source,/total > expectedBytes\.size/);
 assert.match(source,/expectedBytes\.contentEquals\(storedBytes\)/);
 assert.match(source,/writeAndVerifyDocument\(uri, backupBytes\)/);
 assert.match(source,/writeAndVerifyDocument\(uri, csvBytes\)/);
});

test('los temporales de exportación usan almacenamiento privado no purgable y limpian huérfanos antiguos',()=>{
 assert.match(source,/File\.createTempFile\("primordiasfinanc-backup-", "\.json", noBackupFilesDir\)/);
 assert.match(source,/File\.createTempFile\("primordiasfinanc-csv-", "\.csv", noBackupFilesDir\)/);
 assert.match(source,/cleanupStaleExportFiles\(\)/);
 assert.match(source,/24L \* 60L \* 60L \* 1000L/);
});

test('el puente JavaScript abre el selector de compartir en el hilo principal',()=>{
 const method=source.match(/fun compartir\(texto: String\) \{([\s\S]*?)\n        \}/);
 assert.ok(method,'debe existir el método compartir del puente Android');
 assert.match(method[1],/runOnUiThread\s*\{/);
 assert.ok(method[1].indexOf('runOnUiThread')<method[1].indexOf('startActivity'),'startActivity debe ejecutarse dentro de runOnUiThread');
 assert.match(method[1],/toByteArray\(Charsets\.UTF_8\)\.size > 10 \* 1024 \* 1024/);
});
