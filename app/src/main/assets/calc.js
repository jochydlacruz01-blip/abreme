// Todo el dinero se guarda en centavos (enteros): sin errores de decimales.
function aCentavos(t){
  const s=String(t).trim();
  // Acepta enteros simples o miles agrupados correctamente; el decimal usa punto.
  if(!/^(?:\\d{1,10}|\\d{1,3}(?:,\\d{3})+)(?:\\.\\d{1,2})?$/.test(s))return null;
  const limpio=s.replace(/,/g,'');
  const [e,d='']=limpio.split('.');
  const c=Number(e)*100+Number(d.padEnd(2,'0'));
  return Number.isSafeInteger(c)&&c>0?c:null;
}
function dinero(c){
  const a=Math.abs(c);
  return (c<0?'-':'')+'RD$ '+String(Math.floor(a/100)).replace(/\\B(?=(\\d{3})+$)/g,',')+'.'+String(a%100).padStart(2,'0');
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
if(typeof module!=='undefined')module.exports={aCentavos,dinero,resumen,porDia,fechaFija};
