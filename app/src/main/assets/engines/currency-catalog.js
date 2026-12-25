/* MiSueldo currency catalog.
 * Active ISO 4217 currencies (SIX List One, 2026-09-17).
 * Excludes funds, metals, test codes and the "no currency" marker.
 */
(function(root){
'use strict';
const CODES=('AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VED VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG').split(' ');
const HISTORICAL=new Set('ANG BGN HRK LTL LVL MTL CYP EEK SIT SKK STD SLL MRO BYR ZWL'.split(' '));
const ZERO=new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF'.split(' '));
const THREE=new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '));
const digits=code=>{const normalized=String(code||'').toUpperCase();if(!valid(normalized))throw new Error('Moneda ISO 4217 no admitida');return ZERO.has(normalized)?0:THREE.has(normalized)?3:2;};
const COUNTRY_REGIONS={EUR:'AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES'.split(' '),XAF:'CM CF TD CG GQ GA'.split(' '),XOF:'BJ BF CI GW ML NE SN TG'.split(' '),XCD:'AI AG DM GD MS KN LC VC'.split(' '),XPF:'PF NC WF'.split(' '),XCG:'CW SX'.split(' ')};
const supported=new Set(CODES);
function valid(code){return typeof code==='string'&&(supported.has(code.toUpperCase())||HISTORICAL.has(code.toUpperCase()));}
function name(code,locale='es'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');try{return new Intl.DisplayNames([locale],{type:'currency'}).of(code.toUpperCase())||code.toUpperCase();}catch(_){return code.toUpperCase();}}
function symbol(code,locale='es-DO'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');if(code.toUpperCase()==='DOP')return 'RD$';try{return new Intl.NumberFormat(locale,{style:'currency',currency:code.toUpperCase()}).formatToParts(0).find(x=>x.type==='currency')?.value||code.toUpperCase();}catch(_){return code.toUpperCase();}}
function region(code,locale='es'){const normalized=String(code||'').toUpperCase();if(!valid(normalized))return '';const regions=COUNTRY_REGIONS[normalized]||[normalized.slice(0,2)];try{return regions.map(regionCode=>new Intl.DisplayNames([locale],{type:'region'}).of(regionCode)).filter(value=>value&&!/^unknown region$/i.test(value)).join(' · ');}catch(_){return '';}}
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
function fromMinorUnits(value,code){if(!valid(code)||!Number.isSafeInteger(value))throw new Error('Importe o moneda inválidos');const scale=digits(code),absolute=BigInt(Math.abs(value)),factor=10n**BigInt(scale),whole=absolute/factor,fraction=absolute%factor;return (value<0?'-':'')+whole.toString()+(scale?'.'+fraction.toString().padStart(scale,'0'):'');}
function format(value,code,locale='es'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');if(!Number.isSafeInteger(value))throw new Error('Importe inválido');const scale=digits(code),absolute=BigInt(Math.abs(value)),divisor=10n**BigInt(scale),whole=absolute/divisor,fraction=absolute%divisor,formatLocale=code.toUpperCase()==='DOP'&&locale==='es'?'es-DO':locale;try{const template=new Intl.NumberFormat(formatLocale,{style:'currency',currency:code.toUpperCase(),minimumFractionDigits:scale,maximumFractionDigits:scale}).formatToParts(value<0?-1n:1n),wholeParts=new Intl.NumberFormat(formatLocale,{useGrouping:true,maximumFractionDigits:0}).formatToParts(whole).filter(p=>p.type==='integer'||p.type==='group'),fractionText=scale?new Intl.NumberFormat(formatLocale,{useGrouping:false,minimumIntegerDigits:scale,maximumFractionDigits:0}).format(Number(fraction)):null,out=[];let insertedWhole=false;for(const part of template){if(part.type==='integer'){if(!insertedWhole){out.push(...wholeParts);insertedWhole=true;}continue;}if(part.type==='group')continue;if(part.type==='fraction'){out.push({...part,value:fractionText});continue;}out.push(part);}return out.map(part=>part.value).join('');}catch(_){return fromMinorUnits(value,code)+' '+symbol(code,formatLocale);}}
const api={CODES:Object.freeze(CODES.slice()),valid,digits,name,symbol,list,search,toMinorUnits,fromMinorUnits,format};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoCurrencyCatalog=api;
})(typeof window!=='undefined'?window:globalThis);
