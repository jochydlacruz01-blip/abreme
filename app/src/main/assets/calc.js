// Todo el dinero se guarda en centavos (enteros): sin errores de decimales.
function aCentavos(t){
  const s=String(t).trim();
  // Acepta enteros simples o miles agrupados correctamente; el decimal usa punto.
  if(!/^(?:\d{1,10}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))return null;
  const limpio=s.replace(/,/g,'');
  const [e,d='']=limpio.split('.');
  const c=Number(e)*100+Number(d.padEnd(2,'0'));
  return Number.isSafeInteger(c)&&c>0?c:null;
}
function dinero(c){
  const a=Math.abs(c);
  return (c<0?'-':'')+'RD$ '+String(Math.floor(a/100)).replace(/\B(?=(\d{3})+$)/g,',')+'.'+String(a%100).padStart(2,'0');
}
function resumen(movs,mes){
  const r={anterior:0,ingresos:0,gastos:0,cat:{}};
  for(const m of movs){
    const k=m.fecha.slice(0,7), s=m.tipo==='i'?1:-1;
    if(k<mes)r.anterior+=s*m.monto;
    else if(k===mes){
      if(s>0)r.ingresos+=m.monto;
      else{r.gastos+=m.monto;r.cat[m.cat]=(r.cat[m.cat]||0)+m.monto;}
    }
  }
  r.disponible=r.anterior+r.ingresos-r.gastos;
  return r;
}
function porDia(disp,hoy){
  const [a,m,d]=hoy.split('-').map(Number);
  return disp>0?Math.floor(disp/(new Date(a,m,0).getDate()-d+1)):0;
}
function fechaFija(mes,dia){
  const [a,m]=mes.split('-').map(Number);
  return mes+'-'+String(Math.min(dia,new Date(a,m,0).getDate())).padStart(2,'0');
}

function fechaISOValida(s){
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const d=new Date(s+'T00:00:00Z');
  return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s;
}
function mesValido(s){
  if(typeof s!=='string'||!/^\d{4}-\d{2}$/.test(s))return false;
  const [y,m]=s.split('-').map(Number);
  return y>=1&&m>=1&&m<=12;
}
function validarRespaldoHeredado(n,cats){
  if(!n||typeof n!=='object'||Array.isArray(n)||!Array.isArray(n.movs)||!Array.isArray(n.fijos)||!n.pres||typeof n.pres!=='object'||Array.isArray(n.pres))return false;
  const fixed=new Map(),movementIds=new Set();
  for(const f of n.fijos){
    if(!f||typeof f!=='object'||typeof f.id!=='string'||!f.id||fixed.has(f.id)||!['i','g'].includes(f.tipo)||!cats[f.tipo]?.includes(f.cat)||!Number.isSafeInteger(f.monto)||f.monto<=0||!Number.isInteger(f.dia)||f.dia<1||f.dia>31||!mesValido(f.desde)||(f.nota!==undefined&&typeof f.nota!=='string'))return false;
    fixed.set(f.id,f);
  }
  for(const m of n.movs){
    if(!m||typeof m!=='object'||typeof m.id!=='string'||!m.id||movementIds.has(m.id)||!['i','g'].includes(m.tipo)||!cats[m.tipo]?.includes(m.cat)||!Number.isSafeInteger(m.monto)||m.monto<=0||!fechaISOValida(m.fecha)||(m.nota!==undefined&&typeof m.nota!=='string')||(m.fid!==undefined&&m.fid!==null&&(typeof m.fid!=='string'||!fixed.has(m.fid))))return false;
    movementIds.add(m.id);
  }
  for(const [category,amount] of Object.entries(n.pres)){
    if(!cats.g.includes(category)||!Number.isSafeInteger(amount)||amount<=0)return false;
  }
  return true;
}
if(typeof module!=='undefined')module.exports={aCentavos,dinero,resumen,porDia,fechaFija,validarRespaldoHeredado};
