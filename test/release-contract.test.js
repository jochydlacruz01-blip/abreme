const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');
const androidWorkflow=fs.readFileSync(path.join(root,'.github','workflows','android.yml'),'utf8');
const releaseWorkflow=fs.readFileSync(path.join(root,'.github','workflows','release-aab.yml'),'utf8');
const readme=fs.readFileSync(path.join(root,'README.md'),'utf8');

test('CI comprueba alineación ZIP de 16 KB y alineación ELF de las librerías nativas del AAB',()=>{
 assert.match(androidWorkflow,/zipalign" -c -P 16 -v 4 app\/build\/outputs\/apk\/debug\/app-debug\.apk/);
 assert.match(androidWorkflow,/readelf -lW/);
 assert.match(androidWorkflow,/16#\$hex < 16384/);
 assert.match(androidWorkflow,/Could not inspect ELF LOAD segments/);
 assert.match(androidWorkflow,/below 16 KB/);
});

test('el flujo firmado solo construye en la rama autorizada y verifica la firma del AAB',()=>{
 assert.match(releaseWorkflow,/github\.ref == 'refs\/heads\/feature\/misueldo-complete-finance'/);
 assert.match(releaseWorkflow,/inputs\.confirm_signed_build == true/);
 assert.match(releaseWorkflow,/gradle bundleRelease -PrequireUploadSigning=true/);
 assert.match(releaseWorkflow,/jarsigner -verify/);
 assert.match(releaseWorkflow,/keytool -printcert -jarfile/);
 assert.match(releaseWorkflow,/PrimordiasFinanc-signed-release-aab/);
});

test('las instrucciones identifican el proyecto y diferencian APK de prueba y AAB sin firma',()=>{
 assert.match(readme,/# PrimordiasFinanc/);
 assert.match(readme,/PrimordiasFinanc Android CI/);
 assert.match(readme,/PrimordiasFinanc-debug-apk/);
 assert.match(readme,/no está firmado/);
});

test('el launcher utiliza el icono adaptativo aprobado de PrimordiasFinanc',()=>{
 const manifest=fs.readFileSync(path.join(root,'app','src','main','AndroidManifest.xml'),'utf8');
 const icon=fs.readFileSync(path.join(root,'app','src','main','res','mipmap-anydpi-v26','ic_launcher.xml'),'utf8');
 const foreground=fs.readFileSync(path.join(root,'app','src','main','res','drawable','ic_primordiasfinanc_foreground.xml'),'utf8');
 const colors=fs.readFileSync(path.join(root,'app','src','main','res','values','colors.xml'),'utf8');
 assert.match(manifest,/android:icon="@mipmap\/ic_launcher"/);
 assert.match(manifest,/android:roundIcon="@mipmap\/ic_launcher"/);
 assert.match(icon,/<adaptive-icon/);
 assert.match(icon,/@color\/primordiasfinanc_icon_background/);
 assert.match(icon,/@drawable\/ic_primordiasfinanc_foreground/);
 assert.match(foreground,/#19C7D8/);
 assert.match(foreground,/#E7B85D/);
 assert.match(colors,/#102D4B/);
});

test('el APK Debug usa un paquete QA aislado y no reemplaza la instalación estable',()=>{
 const gradle=fs.readFileSync(path.join(root,'app','build.gradle.kts'),'utf8');
 const manifest=fs.readFileSync(path.join(root,'app','src','main','AndroidManifest.xml'),'utf8');
 assert.match(gradle,/applicationId = "com\.isaias\.misueldo"/);
 assert.match(gradle,/applicationIdSuffix = "\.qa"/);
 assert.match(gradle,/versionNameSuffix = "-qa"/);
 assert.match(gradle,/manifestPlaceholders\["appLabel"\] = "PrimordiasFinanc QA"/);
 assert.match(manifest,/android:label="\$\{appLabel\}"/);
 assert.match(gradle,/getByName\("release"\)/);
});
