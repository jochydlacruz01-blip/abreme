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
test('Android relee y compara los bytes del archivo antes de confirmar que se guardó',()=>{
 assert.match(source,/contentResolver\.openInputStream\(uri\).*?readBytes\(\)/s);
 assert.match(source,/expectedBytes\.contentEquals\(storedBytes\)/);
 assert.match(source,/writeAndVerifyDocument\(uri, backupBytes\)/);
 assert.match(source,/writeAndVerifyDocument\(uri, csvBytes\)/);
});
