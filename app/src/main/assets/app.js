const $=id=>document.getElementById(id);
const CATS={g:['Comida y compras','Pasaje / transporte','Combustible','Gas del hogar','Energía eléctrica','Agua','Alquiler / hipoteca','Internet y teléfono','Salud y medicinas','Educación','Deudas y préstamos','Ahorro','Ropa','Diversión','Otros gastos'],i:['Sueldo','Regalía / bono','Horas extra','Negocio / chiripa','Remesa','Otros ingresos']};
let db={movs:[],fijos:[],pres:{}};
try{db=JSON.parse(localStorage.getItem('db'))||db}catch(e){}
let editando=null;
const d=new Date(), hoy=[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
const esc=s=>String(s).replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const opciones=a=>a.map(c=>'<option>'+c+'</option>').join('');
function salvar(){localStorage.setItem('db',JSON.stringify(db));pintar()}
function compartir(t){window.Android?Android.compartir(t):prompt('Copia:',t)}
function fila(t,der,acc){return '<div class="i"><span>'+t+'</span><span>'+der+acc+'</span></div>'}
function pintar(){
  const mes=$('mes').value, r=resumen(db.movs,mes);
  $('disp').textContent=dinero(r.disponible);
  $('det').innerHTML='Saldo anterior: '+dinero(r.anterior)+'<br>Ingresos: '+dinero(r.ingresos)+'<br>Gastos: '+dinero(r.gastos)+(mes===hoy.slice(0,7)?'<br>Puedes gastar por día: '+dinero(porDia(r.disponible,hoy)):'');
  $('cats').innerHTML=CATS.g.filter(c=>r.cat[c]||db.pres[c]).map(c=>{
    const g=r.cat[c]||0,p=db.pres[c];
    return '<div class="i" style="display:block">'+c+': <b>'+dinero(g)+'</b>'+(p?' de '+dinero(p)+(g>p?' <span class="mal">Excedido por '+dinero(g-p)+'</span>':'')+'<progress max="'+p+'" value="'+g+'"></progress>':'')+'</div>'}).join('')||'Sin gastos este mes.';
  $('fijos').innerHTML=db.fijos.map(f=>fila(esc(f.cat)+' (día '+esc(f.dia)+')',dinero(f.monto),'<button data-qf="'+esc(f.id)+'">Quitar</button>')).join('')||'No tienes fijos.';
  const q=$('buscar').value.toLowerCase();
  $('lista').innerHTML=db.movs.filter(m=>m.fecha.startsWith(mes)&&(m.cat+' '+m.nota).toLowerCase().includes(q)).sort((a,b)=>b.fecha.localeCompare(a.fecha))
    .map(m=>fila(esc(m.fecha.slice(8))+' · '+esc(m.cat)+'<br><small>'+esc(m.nota)+'</small>',(m.tipo==='i'?'+':'-')+dinero(m.monto),'<br><button data-ed="'+esc(m.id)+'">Editar</button><button data-bo="'+esc(m.id)+'">Borrar</button>')).join('')||'Sin movimientos.';
}
function tipo(){$('cat').innerHTML=opciones(CATS[$('tipo').value])}
function limpiar(){editando=null;$('monto').value=$('nota').value='';$('fijo').checked=false;$('tit').textContent='Nuevo movimiento'}
$('tipo').onchange=tipo;$('mes').onchange=()=>{if(!$('mes').value)$('mes').value=hoy.slice(0,7);pintar()};$('buscar').oninput=pintar;
$('guardar').onclick=()=>{
  const monto=aCentavos($('monto').value), fecha=$('fecha').value;
  if(!monto||!fecha)return alert('Escribe un monto válido (ej. 1500.50) y una fecha.');
  const viejo=db.movs.find(m=>m.id===editando);
  const m={id:editando||id(),tipo:$('tipo').value,cat:$('cat').value,monto,fecha,nota:$('nota').value.trim(),fid:viejo&&viejo.fid};
  if($('fijo').checked&&!m.fid){m.fid=id();db.fijos.push({id:m.fid,tipo:m.tipo,cat:m.cat,monto,dia:Number(fecha.slice(8)),nota:m.nota,desde:fecha.slice(0,7)})}
  db.movs=db.movs.filter(x=>x.id!==m.id).concat(m);
  $('mes').value=fecha.slice(0,7);limpiar();salvar();
};
$('aplicar').onclick=()=>{
  const mes=$('mes').value;let n=0;
  for(const f of db.fijos){
    if(mes<f.desde||db.movs.some(m=>m.fid===f.id&&m.fecha.startsWith(mes)))continue;
    db.movs.push({id:id(),fid:f.id,tipo:f.tipo,cat:f.cat,monto:f.monto,nota:f.nota,fecha:fechaFija(mes,f.dia)});n++;
  }
  salvar();alert(n+' fijo(s) registrado(s).');
};
document.body.addEventListener('click',e=>{
  const {ed,bo,qf}=e.target.dataset;
  if(ed){const m=db.movs.find(x=>x.id===ed);editando=ed;$('tipo').value=m.tipo;tipo();$('cat').value=m.cat;$('monto').value=(m.monto/100).toFixed(2);$('fecha').value=m.fecha;$('nota').value=m.nota;$('tit').textContent='Editando movimiento';scrollTo(0,0)}
  if(bo&&confirm('¿Borrar este movimiento?')){db.movs=db.movs.filter(x=>x.id!==bo);if(editando===bo)limpiar();salvar()}
  if(qf&&confirm('¿Quitar este fijo?')){db.fijos=db.fijos.filter(x=>x.id!==qf);salvar()}
});
$('pbtn').onclick=()=>{
  const t=$('pmonto').value.trim(),v=aCentavos(t);
  if(t&&!v)return alert('Monto no válido');
  if(v)db.pres[$('pcat').value]=v;else delete db.pres[$('pcat').value];
  $('pmonto').value='';salvar();
};
$('csv').onclick=()=>{
  const q=s=>'"'+String(s).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
  compartir('Fecha,Tipo,Categoría,Monto,Nota\n'+db.movs.filter(m=>m.fecha.startsWith($('mes').value)).map(m=>[m.fecha,m.tipo==='i'?'Ingreso':'Gasto',q(m.cat),(m.monto/100).toFixed(2),q(m.nota)].join(',')).join('\n'));
};
$('resp').onclick=()=>compartir(JSON.stringify(db));
$('previsualizar').onclick=()=>{
  const out=$('migracion');
  try{
    if(!window.MiSueldoStorageAdapter||!window.MiSueldoFinance)throw new Error('El motor de migración no está disponible.');
    const preview=MiSueldoStorageAdapter.previewLegacyMigration(db,{currency:'DOP',migrationDate:hoy});
    const x=preview.summary;
    out.innerHTML='<div class="i" style="display:block;margin-top:8px"><b>Vista previa válida · sin cambios guardados</b><br>'+
      'Cuentas: '+x.accounts+'<br>Movimientos: '+x.transactions+'<br>Reglas fijas: '+x.recurrences+'<br>Presupuestos heredados preservados: '+x.preservedBudgets+'<br>Moneda principal elegida: '+esc(x.currency)+'<br>Moneda de los datos heredados: '+esc(x.legacyCurrency||x.currency)+' (sin conversión)'+
      '<br><span>La clave actual "db" permanece intacta. No se ha escrito en el almacenamiento del nuevo motor.</span></div>';
  }catch(e){
    out.innerHTML='<div class="i mal" role="alert">No se puede preparar la migración: '+esc(e&&e.message?e.message:'datos inválidos')+'. Tus datos actuales no se modificaron.</div>';
  }
};
$('rest').onclick=()=>{
  try{
    const n=JSON.parse($('txt').value);
    if(!validarRespaldoHeredado(n,CATS))throw 0;
    if(confirm('Esto reemplaza tus datos actuales. ¿Continuar?')){db=n;$('txt').value='';limpiar();salvar()}
  }catch(e){alert('Respaldo no válido')}
};
$('mes').value=hoy.slice(0,7);$('fecha').value=hoy;$('pcat').innerHTML=opciones(CATS.g);tipo();pintar();
