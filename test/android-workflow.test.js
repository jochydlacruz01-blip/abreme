const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const workflow=fs.readFileSync('.github/workflows/android.yml','utf8');
const release=fs.readFileSync('.github/workflows/release-aab.yml','utf8');
test('CI valida el AAB con Bundletool y comprueba alineación de 16 KB del APK generado',()=>{
 assert.match(workflow,/bundletool_version='1\.18\.3'/);
 assert.match(workflow,/bundletool_sha256='a099cfa1543f55593bc2ed16a70a7c67fe54b1747bb7301f37fdfd6d91028e29'/);
 assert.match(workflow,/validate --bundle="\$aab"/);
 assert.match(workflow,/build-apks --bundle="\$aab" --output="\$apks" --mode=universal/);
 assert.match(workflow,/zipalign" -c -P 16 -v 4 "\$universal_apk"/);
});

test('el workflow de publicación valida el AAB firmado antes de subirlo',()=>{
 assert.match(release,/Validate signed AAB with Bundletool/);
 assert.match(release,/bundletool_version='1\.18\.3'/);
 assert.match(release,/validate --bundle="app\/build\/outputs\/bundle\/release\/app-release\.aab"/);
 assert.ok(release.indexOf('Validate signed AAB with Bundletool')<release.indexOf('Upload signed AAB artifact'));
});

test('CI usa una versión de Node.js con soporte vigente para las pruebas',()=>{
 assert.match(workflow,/node-version: '24'/);
});

test('los workflows usan versiones actuales de Actions con runtime Node 24',()=>{
 for(const ref of ['actions/checkout@v7.0.1','actions/setup-java@v6.3.0','gradle/actions/setup-gradle@v6.5.0','actions/upload-artifact@v7.0.2']){
  assert.ok(workflow.includes(ref)||release.includes(ref),ref);
 }
 assert.match(workflow,/actions\/setup-node@v7\.2\.0/);
 assert.match(release,/actions\/setup-java@v6\.3\.0/);
});
