/* MiSueldo currency catalog.
 * Active ISO 4217 currencies (SIX List One, 2026-09-17).
 * Funds, metals, test codes and "no currency" markers are intentionally excluded
 * from personal-account currencies; historical codes remain valid in old records.
 */
(function(root){
'use strict';
const CODES=('AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VED VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW ZWG').split(' ');
const ZERO=new Set('BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF'.split(' '));
const THREE=new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '));
const FOUR=new Set('CLF UYW'.split(' '));
const digits=code=>ZERO.has(code)?0:THREE.has(code)?3:FOUR.has(code)?4:2;
const supported=new Set(CODES);
function valid(code){return typeof code==='string'&&supported.has(code.toUpperCase());}
function name(code,locale='es'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');try{return new Intl.DisplayNames([locale],{type:'currency'}).of(code.toUpperCase())||code.toUpperCase();}catch(_){return code.toUpperCase();}}
function list(locale='es'){return CODES.map(code=>({code,name:name(code,locale),digits:digits(code)})).sort((a,b)=>a.name.localeCompare(b.name,locale)||a.code.localeCompare(b.code));}
function search(query,locale='es'){const q=String(query||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().trim();return list(locale).filter(x=>!q||x.code.toLowerCase().includes(q)||x.name.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().includes(q));}
function toMinorUnits(value,code){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');const scale=digits(code),raw=String(value).trim();if(!(scale===0?/^\\d+$/:new RegExp('^\\d+(?:\\.\\d{1,'+scale+'})?throw new Error('Importe inválido para '+code+'; admite '+scale+' decimales');const parts=raw.split('.'),whole=BigInt(parts[0]),fraction=BigInt((parts[1]||'').padEnd(scale,'0')||'0'),factor=10n**BigInt(scale),minor=whole*factor+fraction;if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Importe fuera del límite seguro');return Number(minor);}
function fromMinorUnits(value,code){if(!valid(code)||!Number.isSafeInteger(value))throw new Error('Importe o moneda inválidos');const scale=digits(code),factor=10**scale,whole=Math.floor(Math.abs(value)/factor),fraction=Math.abs(value)%factor;return (value<0?'-':'')+String(whole)+(scale?'.'+String(fraction).padStart(scale,'0'):'');}
function format(value,code,locale='es'){if(!valid(code))throw new Error('Moneda ISO 4217 no admitida');if(!Number.isSafeInteger(value))throw new Error('Importe inválido');const scale=digits(code),amount=value/(10**scale);return new Intl.NumberFormat(locale,{style:'currency',currency:code,minimumFractionDigits:scale,maximumFractionDigits:scale}).format(amount);}
const api={CODES:Object.freeze(CODES.slice()),valid,digits,name,list,search,toMinorUnits,fromMinorUnits,format};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoCurrencyCatalog=api;
})(typeof window!=='undefined'?window:globalThis);
)).test(raw))throw new Error('Importe inválido para '+code+'; admite '+scale+' decimales');const parts=raw.split('.'),whole=BigInt(parts[0]),fraction=BigInt((parts[1]||'').padEnd(scale,'0')||'0'),factor=10n**BigInt(scale),minor=whole*factor+fraction;if(minor>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Importe fuera del límite seguro');return Number(minor);}
function fromMinorUnits(value,code){if(!valid(code)||!Number.isSafeInteger(value))throw new Error('Importe o moneda inválidos');const scale=digits(code),factor=10**scale,whole=Math.floor(Math.abs(value)/factor),fraction=Math.abs(value)%factor;return (value<0?'-':'')+String(whole)+(scale?'.'+String(fraction).padStart(scale,'0'):'');}
function format(value,code,locale='es'){if(!valid(code)||!Number.isSafeInteger(value))throw new Error('Importe o moneda inválidos');const scale=digits(code),amount=value/(10**scale);return new Intl.NumberFormat(locale,{style:'currency',currency:code,minimumFractionDigits:scale,maximumFractionDigits:scale}).format(amount);}
const api={CODES:Object.freeze(CODES.slice()),valid,digits,name,list,search,toMinorUnits,fromMinorUnits,format};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.MiSueldoCurrencyCatalog=api;
})(typeof window!=='undefined'?window:globalThis);
