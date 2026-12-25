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

test('los workflows fijan Actions por SHA completo y documentan la versión',()=>{
 for(const sha of ['3d3c42e5aac5ba805825da76410c181273ba90b1','d1374f8ac74474200d16ef8ecee22c7ae7a51880','e8fca55a592a1b6a1217db26eec54c8faaf5aceb','cf430e030ddbb5b0abf93d22962f4752f3646cd9']){
  assert.ok(workflow.includes(sha)||release.includes(sha),sha);
 }
 assert.ok(workflow.includes('8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce'));
 assert.match(workflow,/node-version: '24'/);
});

test('CI verifica que el APK universal de release no sea debuggable y mantenga el package esperado',()=>{
 assert.match(workflow,/\$aapt" dump badging "\$universal_apk"/);
 assert.match(workflow,/application-debuggable/);
 assert.match(workflow,/package: name='com\.isaias\.misueldo' versionCode='1' versionName='1\.0'/);
 assert.match(workflow,/targetSdkVersion:'36'/);
});

test('CI ejecuta Android Lint además de compilar APK y AAB',()=>{
 assert.match(workflow,/name: Run Android Lint\s+run: gradle lint/);
});
