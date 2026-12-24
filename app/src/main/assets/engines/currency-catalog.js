/* MiSueldo currency catalog.
 * Active ISO 4217 currencies (SIX List One, 2026-09-17).
 * Excludes funds, metals, test codes and the "no currency" marker.
 */
(function(root){
'use strict';
const CODES=('AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VED VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG').split(' ');
const ZERO=new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' '));
const THREE=new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '));
const digits=code=>ZERO.has(code)?0:THREE.has(code)?3:2;
const supported=new Set(CODES);
function valid(code){return typeof code==='string'&&supported.has(code.toUpperCase());}
function symbol(code,locale='es-DO'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');if(code.toUpperCase()==='DOP')return 'RDif(!valid(code))throw new Error('Moneda ISO 4217 no admitida');try{return new Intl.DisplayNames([locale],{type:'currency'}).of(code.toUpperCase())||code.toUpperCase();}catch(_){return code.toUpperCase();}}
function region(code,locale='es'){try{const value=new Intl.DisplayNames([locale],{type:'region'}).of(code.slice(0,2));return value&&value!==code.slice(0,2)?value:'';}catch(_){return '';}}
function list(locale='es'){return CODES.map(code=>({code,name:name(code,locale),region:region(code,locale),digits:digits(code)})).sort((a,b)=>a.name.localeCompare(b.name,locale)||a.code.localeCompare(b.code));}
function search(query,locale='es'){const normalize=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase(locale),q=normalize(query);return list(locale).filter(x=>!q||normalize(x.code).includes(q)||normalize(x.name).includes(q)||normalize(x.region).includes(q));}
function toMinorUnits(value,code){
 if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');
 const scale=digits(code),raw=String(value).trim(),match=raw.match(/^(\d+)(?:\.(\d+))?$/);
 if(!match||(scale===0&&match[2])||(match[2]&&match[2].length>scale))throw new Error('Importe inválido para '+code+'; admite '+scale+' decimales');
 const whole=BigInt(match[1]),fraction=BigInt((match[2]||'').padEnd(scale,'0')||'0'),factor=10n**BigInt(scale),minor=whole*factor+fraction;
 if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Importe fuera del límite seguro');
 return Number(minor);
}
function fromMinorUnits(value,code){if(!valid(code)||!Number.isSafeInteger(value))throw new Error('Importe o moneda inválidos');const scale=digits(code),factor=10**scale,whole=Math.floor(Math.abs(value)/factor),fraction=Math.abs(value)%factor;return (value<0?'-':'')+String(whole)+(scale?'.'+String(fraction).padStart(scale,'0'):'');}
function format(value,code,locale='es'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');if(!Number.isSafeInteger(value))throw new Error('Importe inválido');const scale=digits(code),amount=value/(10**scale),formatLocale=code.toUpperCase()==='DOP'&&locale==='es'?'es-DO':locale;try{return new Intl.NumberFormat(formatLocale,{style:'currency',currency:code,minimumFractionDigits:scale,maximumFractionDigits:scale}).format(amount);}catch(_){return fromMinorUnits(value,code)+' '+symbol(code,formatLocale);}}
const api={CODES:Object.freeze(CODES.slice()),valid,digits,name,symbol,list,search,toMinorUnits,fromMinorUnits,format};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoCurrencyCatalog=api;
})(typeof window!=='undefined'?window:globalThis);
;try{return new Intl.NumberFormat(locale,{style:'currency',currency:code.toUpperCase()}).formatToParts(0).find(x=>x.type==='currency')?.value||code.toUpperCase();}catch(_){return code.toUpperCase();}}
function name(code,locale='es'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');try{return new Intl.DisplayNames([locale],{type:'currency'}).of(code.toUpperCase())||code.toUpperCase();}catch(_){return code.toUpperCase();}}
function region(code,locale='es'){try{const value=new Intl.DisplayNames([locale],{type:'region'}).of(code.slice(0,2));return value&&value!==code.slice(0,2)?value:'';}catch(_){return '';}}
function list(locale='es'){return CODES.map(code=>({code,name:name(code,locale),region:region(code,locale),digits:digits(code)})).sort((a,b)=>a.name.localeCompare(b.name,locale)||a.code.localeCompare(b.code));}
function search(query,locale='es'){const normalize=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase(locale),q=normalize(query);return list(locale).filter(x=>!q||normalize(x.code).includes(q)||normalize(x.name).includes(q)||normalize(x.region).includes(q));}
function toMinorUnits(value,code){
 if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');
 const scale=digits(code),raw=String(value).trim(),match=raw.match(/^(\d+)(?:\.(\d+))?$/);
 if(!match||(scale===0&&match[2])||(match[2]&&match[2].length>scale))throw new Error('Importe inválido para '+code+'; admite '+scale+' decimales');
 const whole=BigInt(match[1]),fraction=BigInt((match[2]||'').padEnd(scale,'0')||'0'),factor=10n**BigInt(scale),minor=whole*factor+fraction;
 if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Importe fuera del límite seguro');
 return Number(minor);
}
function fromMinorUnits(value,code){if(!valid(code)||!Number.isSafeInteger(value))throw new Error('Importe o moneda inválidos');const scale=digits(code),factor=10**scale,whole=Math.floor(Math.abs(value)/factor),fraction=Math.abs(value)%factor;return (value<0?'-':'')+String(whole)+(scale?'.'+String(fraction).padStart(scale,'0'):'');}
function format(value,code,locale='es'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');if(!Number.isSafeInteger(value))throw new Error('Importe inválido');const scale=digits(code),amount=value/(10**scale);try{return new Intl.NumberFormat(locale,{style:'currency',currency:code,minimumFractionDigits:scale,maximumFractionDigits:scale}).format(amount);}catch(_){return fromMinorUnits(value,code)+' '+code;}}
const api={CODES:Object.freeze(CODES.slice()),valid,digits,name,list,search,toMinorUnits,fromMinorUnits,format};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoCurrencyCatalog=api;
})(typeof window!=='undefined'?window:globalThis);
