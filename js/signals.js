/* GNSS LAB: civil spreading codes, sampled signals and receiver models. */
(() => {
'use strict';
const {c,k}=Lab.C, TAU=2*Math.PI, N=1023, CHIP=1023000;
const gps=['GPS Directorate · IS-GPS-200N (2022), §3.3.2.3 / Table 3-Ia','https://www.gps.gov/interface-control-documents-icds-interface-specifications-iss'];
const nav=(name,slug)=>['ESA Navipedia · '+name,'https://gssc.esa.int/navipedia/index.php/'+slug];
const base=nav('Baseband Processing','Baseband_Processing'), dll=nav('Delay Lock Loop (2011)','Delay_Lock_Loop_(DLL)');
const range=(n,fn=i=>i)=>Array.from({length:n},(_,i)=>fn(i));
const mod=(x,n)=>(x%n+n)%n, pow=db=>10**(db/10), db=v=>10*Math.log10(v);
const tx=s=>String(s).split('|')[typeof document!=='undefined'&&document.documentElement.lang==='en'?1:0]??String(s).split('|')[0];
const n=(key,label,value,min,max,step=1,other=false)=>({key,label,value,min,max,step,other});
const select=(key,label,value,choices,other=false)=>({key,label,value,options:choices.map(a=>Array.isArray(a)?a:[a,a]),other});
const series=(name,x,y)=>({name,x,y}), plot=(title,xlabel,ylabel,...series)=>({title,xlabel,ylabel,series});
const bitplot=(title,bits)=>({...plot(title,'Pencere içi chip|Chip within window','Seviye|Level',series(title,range(2*bits.length,i=>(i>>1)+(i%2)*.999),range(2*bits.length,i=>bits[i>>1]))),yDomain:[-1,1]});
const textField=(key,label,value,other=false)=>({key,label,value,type:'text',other});
const metric=(label,v,unit='')=>[label,typeof v==='number'?Number(v.toFixed(6)):v,unit];
const table=(heads,rows)=>'<div style="overflow:auto"><table><thead><tr>'+heads.map(h=>'<th>'+tx(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function normal(seed){
 let s=seed>>>0;
 const uniform=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)+.5)/4294967296;
 return ()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(TAU*uniform());
}
function fft(real,imag,inverse=false){
 const size=real.length;
 for(let i=1,j=0;i<size;i++){
  let bit=size>>1;
  for(;j&bit;bit>>=1)j^=bit;
  j^=bit;
  if(i<j){[real[i],real[j]]=[real[j],real[i]];[imag[i],imag[j]]=[imag[j],imag[i]]}
 }
 for(let len=2;len<=size;len*=2){
  let theta=(inverse?1:-1)*TAU/len,cr=Math.cos(theta),ci=Math.sin(theta);
  for(let block=0;block<size;block+=len){
   let wr=1,wi=0;
   for(let j=0;j<len/2;j++){
    const a=block+j,b=a+len/2,br=wr*real[b]-wi*imag[b],bi=wr*imag[b]+wi*real[b];
    real[b]=real[a]-br;imag[b]=imag[a]-bi;real[a]+=br;imag[a]+=bi;
    const next=wr*cr-wi*ci;wi=wr*ci+wi*cr;wr=next;
   }
  }
 }
 if(inverse)for(let i=0;i<size;i++){real[i]/=size;imag[i]/=size}
}
const taps=[[2,6],[3,7],[4,8],[5,9],[1,9],[2,10],[1,8],[2,9],[3,10],[2,3],[3,4],[5,6],[6,7],[7,8],[8,9],[9,10],[1,4],[2,5],[3,6],[4,7],[5,8],[6,9],[1,3],[4,6],[5,7],[6,8],[7,9],[8,10],[1,6],[2,7],[3,8],[4,9]];
const cached=new Map();
function ca(prn){
 if(!Number.isInteger(prn)||!taps[prn-1])throw Error(tx('PRN 1–32 aralığında olmalı.|PRN must be in the range 1–32.'));
 if(cached.has(prn))return cached.get(prn);
 let a=1023,b=1023;const [u,v]=taps[prn-1], code=[],g1=[],g2=[],s1=[],s2=[];
 for(let i=0;i<N;i++){
  const g=a>>9,z=((b>>(u-1))^(b>>(v-1)))&1;
  s1.push(a);s2.push(b);g1.push(g);g2.push(z);code.push(g^z);
  a=((a<<1)&1023)|(((a>>2)^(a>>9))&1);
  b=((b<<1)&1023)|(((b>>1)^(b>>2)^(b>>5)^(b>>7)^(b>>8)^(b>>9))&1);
 }
 const bipolar=code.map(q=>1-2*q),refR=new Float64Array(2048),refI=new Float64Array(2048);
 for(let i=0;i<N;i++)refR[i]=bipolar[mod(-i,N)];
 fft(refR,refI);
 const result={code,bipolar,g1,g2,s1,s2,refR,refI};cached.set(prn,result);return result;
}
function cyclic(real,imag,ref){
 const r=new Float64Array(2048),q=new Float64Array(2048);
 r.set(real);if(imag)q.set(imag);fft(r,q);
 for(let i=0;i<2048;i++){
  const re=r[i]*ref.refR[i]-q[i]*ref.refI[i];
  q[i]=r[i]*ref.refI[i]+q[i]*ref.refR[i];r[i]=re;
 }
 fft(r,q,true);
 return range(N,i=>[r[i]+r[i+N],q[i]+q[i+N]]);
}
const bits=(v,len)=>range(len,i=>(v>>i)&1);
function registerHTML(name,state,len,selected){
 return '<p><b>'+name+'</b> '+bits(state,len).map((b,i)=>'<code title="'+(i+1)+'" style="display:inline-block;padding:3px 6px;margin:1px;border:1px solid currentColor;'+(selected.includes(i+1)?'color:var(--orange,#ff7900)':'')+'">'+b+'</code>').join('')+'</p>';
}
Lab.register(1,{
 fields:[n('prn','GPS PRN',1,1,32),n('cross','Karşılaştırma PRN|Comparison PRN',2,1,32),select('mode','Gösterim|Representation','bin',[['bin','İkili|Binary'],['bi','Bipolar'] ],true),n('window','Pencere (chip)|Window (chips)',32,8,128,1,true)],
 formula:'C/A[n] = G1₁₀[n] ⊕ G2ₐ[n] ⊕ G2ᵦ[n]',
 theory:'Her saat darbesinden hemen önce G1 ve G2 yazmaçlarının çıkışı okunur. Başlangıç durumu her iki yazmaç için on adet birdir. G1 geri beslemesi 3 ve 10, G2 geri beslemesi 2, 3, 6, 8, 9 ve 10 numaralı kademeleri kullanır. Seçilen PRN, G2 çıkışına giren iki kademeyi belirler. Üretilen 1023 chip 1 ms sonra tekrar eder. Bipolar eşlemede 0, +1 olur. Periyodik özkorelasyon sıfır kaymada bire ulaşır; başka PRN seçildiğinde aynı uyum görülmez.|Outputs are read before each clock edge. Both ten-stage registers start with all ones. G1 feeds back stages 3 and 10, and G2 feeds back stages 2, 3, 6, 8, 9 and 10. The selected PRN determines two G2 output taps. Each 1023-chip sequence repeats after 1 ms. Binary zero maps to +1. Periodic autocorrelation reaches unity at zero delay. A different satellite code does not give the same coherent peak.',
 sources:[gps],
 calc(p,t=0){
  const a=ca(+p.prn),b=ca(+p.cross),i=mod(t,N),start=Math.min(i,N-p.window),xy=range(N),mode=v=>p.mode==='bi'?1-2*v:v;
  const waves=[a.g1,a.g2,a.code].map((row,j)=>bitplot(['G1','G2 ('+taps[p.prn-1].join(' ⊕ ')+')','C/A'][j],row.slice(start,start+p.window).map(mode)));
  const ac=cyclic(a.bipolar,null,a),cc=cyclic(a.bipolar,null,b);
  return {metrics:[metric('Chip',i),metric('Saat|Clock',t),metric('C/A',mode(a.code[i])),metric('Kod periyodu|Code period',1,'ms'),metric('Chip hızı|Chip rate',CHIP/1e6,'Mcps'),metric('RF',carriers[0][2],'MHz')],plots:[...waves,plot('Periyodik korelasyon|Periodic correlation','Kayma (chip)|Lag (chips)','R/N',series('Rₓₓ',xy,ac.map(z=>z[0]/N)),series('Rₓᵧ',xy,cc.map(z=>z[0]/N)))],html:registerHTML('G1',a.s1[i],10,[3,10])+registerHTML('G2',a.s2[i],10,taps[p.prn-1])+'<p>G1₁₀ ⊕ G2('+taps[p.prn-1].join(' ⊕ ')+') = '+a.g1[i]+' ⊕ '+a.g2[i]+' = '+a.code[i]+'</p><details><summary>1023 chip · PRN '+p.prn+'</summary><p style="overflow-wrap:anywhere;font-family:monospace">'+a.code.join('')+'</p></details><button data-chipcsv>CSV · 1023 chip</button><details><summary>GPS PRN 1–32 · G2</summary>'+table(['PRN','G2 a','G2 b'],taps.map(([a,b],i)=>[i+1,a,b]))+'</details>',transfer:{id:7,params:{prn:+p.prn,local:+p.prn}}};
 },
 mount(el,p){const btn=el.querySelector('[data-chipcsv]');if(btn)btn.onclick=()=>{const a=ca(+p.prn);download('PRN-'+p.prn+'.csv','chip,G1,G2,C_A,bipolar\n'+a.code.map((v,i)=>[i,a.g1[i],a.g2[i],v,a.bipolar[i]].join(',')).join('\n'))}}
});
function download(name,data){
 const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function lfsr(p){
 const len=+p.len,initial=String(p.seed).trim(),mask=(1<<len)-1;
 if(!/^[01]+$/.test(initial)||initial.length>len)throw Error(tx('Tohum ikili olmalı ve yazmaca sığmalı.|Seed must be binary and fit in the register.'));
 const taps=String(p.taps).trim().split(/[ ,;]+/).map(Number);
 if(taps.some(i=>!Number.isInteger(i)||i<1||i>len)||new Set(taps).size!==taps.length)throw Error(tx('Her tap 1 ile yazmaç uzunluğu arasında benzersiz bir tam sayı olmalı.|Each tap must be a unique integer between 1 and the register length.'));
 let state=parseInt(initial,2),seen=new Int32Array(1<<len).fill(-1),states=[],output=[];
 while(seen[state]===-1){
  seen[state]=states.length;states.push(state);const bit=(state>>(len-1))&1;output.push(bit);
  if(p.form==='fib'){
   const f=taps.reduce((z,j)=>z^((state>>(j-1))&1),p.op==='xnor'?1:0);
   state=((state<<1)&mask)|f;
  }else{
   state=(state<<1)&mask;
   if(bit)for(const j of taps)state^=1<<(len-j);
  }
 }
 return {states,output,period:states.length-seen[state],transient:seen[state],taps};
}
Lab.register(2,{
 fields:[n('len','Yazmaç uzunluğu (bit)|Register length (bits)',5,2,16),textField('seed','İkili tohum (MSB … LSB)|Binary seed (MSB … LSB)','1'),textField('taps','Polinom üsleri|Polynomial exponents','2,5'),select('form','Yapı|Structure','fib',[['fib','Fibonacci'],['gal','Galois']]),select('op','Fibonacci işlemi|Fibonacci operation','xor',['xor','xnor'],true)],
 formula:'Nₘₐₓ = 2ⁿ − 1',
 theory:'Her adımda en yüksek bit dışarı çıkar. Fibonacci yapısında seçilen kademeler XOR veya XNOR ile birleşip ilk kademeye girer. Galois yapısında çıkan bit seçilmiş iç kademelere XOR ile dağıtılır. Aynı polinom ve aynı sayısal tohum iki yapıda farklı fazlar üretebilir. Durumlar tekrar görülene kadar izlenir; döngüden önceki geçici adımlar periyoda eklenmez. Sıfır tohum XOR yapısını kilitler. 16 bit sınırı en çok 65536 durum tutar.|The highest bit is emitted on each shift. Fibonacci feedback combines the tapped stages with XOR or XNOR. In Galois form the outgoing bit is XORed into internal stages. The same polynomial and numeric seed can start the two structures at different phases. The simulation counts states until repetition and excludes the transient prefix from the period. A zero seed locks an XOR register. The 16-bit limit bounds storage at 65536 states.',
 sources:[gps,['A. Menezes, P. van Oorschot, S. Vanstone · Handbook of Applied Cryptography (1996), ch. 6','https://cacr.uwaterloo.ca/hac/about/chap6.pdf']],
 calc(p,t=0){
  const r=lfsr(p),i=t<r.states.length?t:r.transient+mod(t-r.transient,r.period),len=+p.len;
  const poly='P(x) = 1 + '+r.taps.map(j=>'x<sup>'+j+'</sup>').join(' + '),idx=range(24,j=>t+j);
  const at=j=>j<r.states.length?j:r.transient+mod(j-r.transient,r.period);
  return {metrics:[metric('Periyot|Period',r.period),metric('Geçici adım|Transient length',r.transient),metric('Maksimum dizilim|Maximal sequence',tx(r.period===(1<<len)-1?'Evet|Yes':'Hayır|No')),metric('Çıkış biti|Output bit',r.output[i])],plots:[bitplot('Çıkış|Output',idx.map(j=>r.output[at(j)]))],html:'<p>'+poly+'</p>'+registerHTML('LFSR',r.states[i],len,r.taps)+range(len,j=>'<button type="button" data-tap="'+(j+1)+'" aria-pressed="'+r.taps.includes(j+1)+'">'+(r.taps.includes(j+1)?'● ':'○ ')+(j+1)+'</button>').join(' ')+(r.states[i]===0?'<p>'+tx('Sıfır durumuna ulaşıldı.|All-zero state reached.')+'</p>':'')+table(['Saat|Clock','Durum (MSB … LSB)|State (MSB … LSB)','Bit'],idx.slice(0,8).map(j=>[j,r.states[at(j)].toString(2).padStart(len,'0'),r.output[at(j)]]))+'<button data-statecsv>CSV</button> <button data-maxpoly>'+tx('Maksimum periyotlu polinom|Maximal-period polynomial')+'</button>'};
 },
 mount(el,p){
  el.querySelectorAll('[data-tap]').forEach(b=>b.onclick=()=>{const input=document.querySelector('[name="taps"]');if(!input)return;const a=new Set(String(p.taps).split(/[ ,;]+/).map(Number)),j=+b.dataset.tap;if(a.has(j)){if(a.size===1)return;a.delete(j)}else a.add(j);input.value=[...a].sort((x,y)=>x-y).join(',');input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))});
  const auto=el.querySelector('[data-maxpoly]');if(auto)auto.onclick=()=>{
   const primitive={2:'1,2',3:'1,3',4:'1,4',5:'2,5',6:'1,6',7:'1,7',8:'2,3,4,8',9:'4,9',10:'3,10',11:'2,11',12:'1,4,6,12',13:'1,3,4,13',14:'1,6,10,14',15:'1,15',16:'2,3,5,16'};
   const input=document.querySelector('[name="taps"]');if(input){input.value=primitive[p.len];input.dispatchEvent(new Event('input',{bubbles:true}))}
  };
  const b=el.querySelector('[data-statecsv]');if(b)b.onclick=()=>{const a=lfsr(p);download('lfsr.csv','clock,state,bit\n'+a.states.map((v,i)=>[i,v.toString(2).padStart(+p.len,'0'),a.output[i]].join(',')).join('\n'))};
 }
});

// Frequencies in MHz; chip rates in Mcps; rates refer to named data components.
const carriers=[
 ['GPS','L1 C/A',1575.42,1.023,'BPSK',50],['GPS','L2C',1227.60,1.023,'TDM CM/CL',25],['GPS','L5 I',1176.45,10.23,'BPSK(I)',50],
 ['Galileo','E1 B',1575.42,1.023,'CBOC',125],['Galileo','E5a I',1176.45,10.23,'AltBOC · I',25],['Galileo','E5b I',1207.14,10.23,'AltBOC · I',125],['Galileo','E5',1191.795,10.23,'AltBOC(15,10)',null],['Galileo','E6 B',1278.75,5.115,'BPSK(B)',null],
 ['BeiDou','B1I',1561.098,2.046,'BPSK(I)',null],['BeiDou','B1C',1575.42,1.023,'BOC/QMBOC',null],['BeiDou','B2a',1176.45,10.23,'BPSK(I/Q)',null],['BeiDou','B2b',1207.14,10.23,'BPSK(I/Q)',null],['BeiDou','B3I',1268.52,10.23,'BPSK(I)',null],
 ['GLONASS','G1',1602,.511,'FDMA BPSK',50],['GLONASS','G2',1246,.511,'FDMA BPSK',50],['GLONASS','G3',1202.025,10.23,'CDMA I/Q',null],
 ['QZSS','L1 C/A',1575.42,1.023,'BPSK',50],['QZSS','L2C',1227.6,1.023,'TDM CM/CL',25],['QZSS','L5 I',1176.45,10.23,'BPSK(I)',50],['QZSS','L6',1278.75,5.115,'CSK',null],
 ['NavIC','L5 SPS',1176.45,1.023,'BPSK',25],['NavIC','S SPS',2492.028,1.023,'BPSK',25]
];
const refSignals=[gps,['European GNSS Service Centre · Galileo OS SIS ICD v2.2 (2025)','https://www.gsc-europa.eu/electronic-library/programme-reference-documents/galileo-in-force/open-service'],['QZSS · IS-QZSS-PNT-006 (2024)','https://qzss.go.jp/en/technical/ps-is-qzss/ps-is-qzss.html'],['ISRO · IRNSS SPS ICD v1.1 (2017)','https://www.isro.gov.in/media_isro/pdf/Publications/Vispdf/Pdf2017/irnss_sps_icd_version1.1-2017.pdf'],nav('BeiDou Signal Plan','BeiDou_Signal_Plan'),nav('GLONASS Signal Plan','GLONASS_Signal_Plan')];
const freqOptions=carriers.map((row,i)=>[String(i),row[0]+' '+row[1]]);
Lab.register(3,{
 fields:[select('signal','Sistem ve sinyal|System and signal','0',freqOptions),n('prn','GPS C/A PRN',1,1,32),n('amp','Genlik (V)|Amplitude (V)',1,.01,10,.01),n('phase','Faz (°)|Phase (°)',0,-180,180,1,true),n('doppler','Doppler (Hz)',1000,-10000,10000,100,true),n('spc','Chip başına örnek|Samples per chip',8,4,32,1,true),n('ifreq','Ara frekans / chip hızı|IF / chip rate',.5,0,1,.01,true),n('dataRate','Model veri hızı (bit/s)|Model data rate (bit/s)',50,1,50000,1,true),n('noise','AWGN σ (V)',0,0,3,.01,true)],
 formula:'s(t) = A D(t) C(t) b(t) cos[2π(fIF + fD)t + φ] + w(t)',
 theory:'Gerçek RF taşıyıcısı katalogda verilir. Simülasyon düşük ara frekansta en az bir tam C/A kod periyodu kadar örnek üretir. GPS L1 C/A için seçilen kod tam 1023 chip dizisidir. Diğer bantlar aynı C/A dizisini ve kendi chip hızlarını kullanan öğretici örneklerdir. Galileo E1 ve BeiDou B1C örnekleri BOC(1,1) alt taşıyıcı kullanır. Navigasyon biti kullanıcı hızında işaret değiştirir. Tek taraflı periodogram Hann pencere enerjisi ile normalize edilir; bu kısa kesit alıcının analog bant süzmesini içermez.|The catalog gives the physical RF carrier. A low intermediate frequency is sampled at enough points to span at least one spreading-code period. GPS L1 C/A uses the selected authentic 1023-chip code. Other signals use the same teaching code and the corresponding chip rate. Galileo E1 and BeiDou B1C use a BOC(1,1) illustration. Data polarity alternates at the user-selected bit rate. The one-sided periodogram is normalized by the Hann-window energy. This short record excludes analog receiver filtering.',
 sources:[base,...refSignals],
 calc(p,t=0){
  const row=carriers[Number(p.signal)],rc=row[3]*1e6,fs=rc*p.spc,ifHz=rc*p.ifreq+p.doppler;
  const len=2**Math.ceil(Math.log2(N*p.spc)),offset=t*64,prn=ca(+p.prn).bipolar;
  const boc=['CBOC','BOC/QMBOC'].includes(row[4]),rand=normal(8723+t);
  const re=new Float64Array(len),im=new Float64Array(len);
  const x=[],carrier=[],chips=[],modulated=[],subcarrier=[];
  const scope=Math.min(len,Math.ceil(12e-6*fs)+1);
  let windowPower=0;
  for(let i=0;i<len;i++){
    const sample=offset+i,time=sample/fs;
    const cosine=p.amp*Math.cos(TAU*ifHz*time+p.phase*Math.PI/180);
    const chip=prn[Math.floor(sample/p.spc)%N],bit=Math.floor(time*p.dataRate)%2?-1:1;
    const sub=boc&&Math.floor(2*sample/p.spc)%2?-1:1;
    const value=cosine*chip*bit*sub+(p.noise?p.noise*rand():0);
    const win=.5-.5*Math.cos(TAU*i/(len-1));windowPower+=win*win;re[i]=win*value;
    if(i<scope){x.push(i/fs*1e6);carrier.push(cosine);chips.push(chip);subcarrier.push(sub);modulated.push(value)}
  }
  fft(re,im);
  const freq=[],psd=[],group=Math.max(1,Math.floor(len/512)),last=len/2;
  for(let k=0;k<last;k+=group){
    const end=k+group>=last?last+1:k+group;let power=0;
    for(let j=k;j<end;j++)power+=(re[j]**2+im[j]**2)*(j===0||j===last?1:2)/(fs*windowPower);
    freq.push((k+end-1)*.5*fs/len/1e6);psd.push(db(Math.max(1e-30,power/(end-k))));
  }
  const start=offset/fs,bitIndex=Math.floor(start*p.dataRate);
  const bitTime=[0],bitLevel=[bitIndex%2?-1:1];
  for(let j=1;j<=6;j++){bitTime.push(((bitIndex+j)/p.dataRate-start)*1000);bitLevel.push((bitIndex+j)%2?-1:1)}
  const sx='Pencere içi zaman (µs)|Time within window (µs)';
  const digital=(name,x,y)=>({...series(name,x,y),type:'step'});
  const wave=(title,unit,...ys)=>({...plot(title,sx,unit,...ys),yDomain:[-1,1]});
  const codes=[digital('C(t)',x,chips)];if(boc)codes.push(digital('b(t)',x,subcarrier));
  const driftTime=range(81,i=>i/80);
  return {metrics:[metric('RF',row[2],'MHz'),metric('Chip hızı|Chip rate',row[3],'Mcps'),metric('fₛ',fs/1e6,'MHz'),metric('IF + Doppler',ifHz/1e6,'MHz'),metric('Bit süresi|Bit duration',1000/p.dataRate,'ms'),metric('FFT Δf',fs/len,'Hz'),metric('Model',+p.signal===0?'GPS C/A BPSK':tx('Temsili|Teaching')+' '+(boc?'BOC(1,1)':'BPSK'))],
    plots:[
     wave('Ara frekans taşıyıcısı|Intermediate-frequency carrier','V',series('A cos(θ)',x,carrier)),
     wave('Yayma kodu|Spreading code','±1',...codes),
     wave('Modüle edilmiş sinyal|Modulated signal','V',series('s(t)',x,modulated)),
     {...plot('Navigasyon verisi · örnek bit dizisi|Navigation data · example bit sequence','Pencere içi zaman (ms)|Time within window (ms)','±1',digital('D(t)',bitTime,bitLevel)),yDomain:[-1,1]},
     plot('Doppler kaynaklı faz birikimi|Phase accumulation from Doppler','t (ms)','Δφ (°)',series('Δφ',driftTime,driftTime.map(ms=>p.phase+360*p.doppler*ms/1000))),
     plot('Tek taraflı güç spektral yoğunluğu|One-sided power spectral density','IF frekansı (MHz)|IF frequency (MHz)','dB(V²/Hz)',series('PSD',freq,psd))
    ],
    html:'<p>'+tx('İlk üç grafik aynı 12 µs aralığını gösterir. Kod işareti değiştiğinde taşıyıcının fazı tersine döner. Örnek veri bitleri daha uzun bir zaman ölçeğinde gösterilir. Faz birikimi nominal IF taşıyıcısına göredir. Spektrumda komşu FFT kutularının gücü dB dönüşümünden önce ortalanır.|The first three plots share a 12 µs interval. A code sign change reverses the carrier phase. Example data bits use a longer time scale. Phase accumulation is relative to the nominal IF carrier. The spectrum averages adjacent FFT bins in linear power before conversion to dB.')+'</p>'};
 }


});
Lab.register(4,{
 fields:[select('system','Takımyıldız|Constellation','all',[['all','Tümü|All'],...new Set(carriers.map(r=>r[0]))]),n('fmin','Alt frekans (MHz)|Minimum frequency (MHz)',1100,0,3000,.001),n('fmax','Üst frekans (MHz)|Maximum frequency (MHz)',2600,1,3500,.001),n('channel','GLONASS FDMA kanalı k|GLONASS FDMA channel k',0,-7,6,1,true)],
 formula:'λ = c / f   ·   fG1 = 1602 + 0.5625k MHz   ·   fG2 = 1246 + 0.4375k MHz',
 theory:'Merkez frekansından dalga boyu hesaplanır. Aynı merkezi kullanan sistemler ayrı kod ve mesajlara sahip olabilir. FDMA kanal numarası GLONASS G1 ve G2 taşıyıcılarını kaydırır. Spektrum her bileşenin merkezini işaretler. Yalnız dikdörtgen chip ile BPSK için iki ilk sıfır arasındaki teorik genişlik 2Rc olarak tabloda verilir. Gerçek yayıcı süzmesi ve resmi tahsisli bant farklıdır. Çok bileşenli ya da mesaja bağlı veri hızları boş bırakılır.|Wavelength follows from the carrier centre frequency. Systems sharing a carrier may use distinct codes and messages. FDMA channel number changes the GLONASS G1 and G2 carriers. The spectrum marks component centres. The table gives theoretical first-null to first-null bandwidth of 2Rc only for rectangular-chip BPSK components. Actual transmitter filtering and allocated bandwidth differ. Rates depending on message or composite signal are left unspecified.',
 sources:refSignals,
 calc(p){
  if(p.fmin>p.fmax)throw Error(tx('Alt frekans üst frekansı aşamaz.|Minimum frequency must not exceed maximum.'));
  const rows=carriers.map(([sys,sig,f,rc,mode,rate])=>[sys,sig,f+(sys==='GLONASS'?(sig==='G1'?.5625:sig==='G2'?.4375:0)*p.channel:0),rc,mode,rate]).filter(r=>(p.system==='all'||r[0]===p.system)&&r[2]>=p.fmin&&r[2]<=p.fmax);
  return {metrics:[metric('Sinyal|Signals',rows.length),metric('Merkez frekansı sayısı|Distinct centres',new Set(rows.map(r=>r[2])).size)],plots:rows.length?[{...plot('Taşıyıcı merkezleri|Carrier centres','f (MHz)','Sistem|System',...rows.map(r=>series(r[0]+' '+r[1],[r[2]],[['GPS','Galileo','BeiDou','GLONASS','QZSS','NavIC'].indexOf(r[0])]))),yCategories:['GPS','Galileo','BeiDou','GLONASS','QZSS','NavIC'],yDomain:[0,5]}]:[],html:table(['Sistem|System','Sinyal|Signal','f (MHz)','λ (cm)','Rc (Mcps)','Mod.','Rᵦ (bit/s)','2Rc (MHz)'],rows.map(([system,signal,f,rc,mode,rate])=>[system,signal,f.toFixed(3),(100*c/(f*1e6)).toFixed(3),rc,mode,rate??'—',mode.includes('BPSK')?(2*rc).toFixed(3):'—']))};
 }
});
const rfRef=['ITU-R · P.525-5 (2024), Calculation of free-space attenuation','https://www.itu.int/rec/R-REC-P.525/en'];
const noiseRef=['H. T. Friis · Noise Figures of Radio Receivers (1944)','https://doi.org/10.1109/JRPROC.1944.232049'];
const block=(names)=>'<div style="display:flex;flex-wrap:wrap;align-items:center;gap:.45em">'+names.map(n=>'<span style="border:1px solid currentColor;border-radius:.35em;padding:.35em .55em">'+tx(n)+'</span>').join(' → ')+'</div>';
Lab.register(5,{
 fields:[n('freq','Frekans (MHz)|Frequency (MHz)',1575.42,1,40000,.001),n('dist','Eğik mesafe (km)|Slant range (km)',20200,.001,1000000,.001),select('powerMode','Verici girişi|Transmitter input','pt',[['pt','Pₜ (dBW)'],['eirp','EIRP (dBW)']]),n('pt','Giriş gücü (dBW)|Input power (dBW)',14,-100,100,.1),n('gt','Gₜ (dBi)',13,-30,80,.1),n('gr','Gᵣ (dBi)',0,-30,80,.1),n('lt','Verici kaybı (dB)|Transmitter loss (dB)',0,0,30,.1,true),n('atm','Atmosfer (dB)|Atmosphere (dB)',.6,0,30,.1,true),n('pol','Polarizasyon (dB)|Polarization (dB)',.5,0,30,.1,true),n('cable','Kablo (dB)|Cable (dB)',1,0,30,.1,true),n('conn','Konnektör (dB)|Connector (dB)',.3,0,30,.1,true),n('filter','Filtre (dB)|Filter (dB)',1,0,30,.1,true),n('gain','LNA G (dB)',26,0,70,.1,true),n('lnanf','LNA NF (dB)',1,0,25,.1,true),n('rxnf','RX NF (dB)',5,0,50,.1,true),select('chain','RF bileşen sırası|RF stage order','cfl',[['cfl','Kablo → filtre → LNA|Cable → filter → LNA'],['lfc','LNA → filtre → kablo|LNA → filter → cable'],['flc','Filtre → LNA → kablo|Filter → LNA → cable']],true),n('ta','Anten sıcaklığı (K)|Antenna temperature (K)',130,1,10000,1,true),n('bw','B (MHz)',2,.001,100,.001,true),n('threshold','Edinim eşiği (dB-Hz)|Acquisition threshold (dB-Hz)',30,0,70,.1,true)],
 formula:'Lfs = 20 log₁₀(4πdf/c)   ·   F = F₁ + (F₂−1)/G₁ + …',
 theory:'Serbest uzay zayıflaması izotropik antenler için hesaplanır. EIRP seçilirse verici kazanç ve kaybı zaten dahildir. Alıcı anteninden sonraki pasif bileşen 290 K sıcaklıkta kabul edilir; lineer gürültü faktörü kaybına eşittir. Friis toplamında her kademenin ek gürültüsü önceki kademelerin güç kazancına bölünür. Bu nedenle LNA öncesi kayıp sistem sıcaklığını daha çok etkiler. Marj, anten girişine indirgenmiş C/N₀ ile seçilen edinim eşiğinin farkıdır.|Free-space loss assumes isotropic reference antennas. An entered EIRP already includes transmitter gain and loss. Passive receiver stages are at 290 K, so noise factor equals linear loss. Friis divides the added noise of each stage by all preceding power gain. Loss ahead of the LNA therefore has a larger temperature penalty. Margin is antenna-referred C/N₀ minus the selected acquisition threshold.',
 sources:[rfRef,noiseRef],
 calc(p){
  const fs=20*Math.log10(4*Math.PI*p.dist*1000*p.freq*1e6/c),eirp=p.powerMode==='eirp'?p.pt:p.pt+p.gt-p.lt,ant=eirp+p.gr-fs-p.atm-p.pol;
  const stage={c:['Kablo + konnektör|Cable + connector',-p.cable-p.conn,p.cable+p.conn],f:['Filtre|Filter',-p.filter,p.filter],l:['LNA',p.gain,p.lnanf]};
  let pre=1,F=1,signal=ant,lnaIn=ant,lnaOut=ant;
  const powers=[ant],names=['Anten|Antenna'];
  for(const key of p.chain){
   const [name,gain,nf]=stage[key];if(key==='l')lnaIn=signal;
   F+=(pow(nf)-1)/pre;pre*=pow(gain);signal+=gain;if(key==='l')lnaOut=signal;
   powers.push(signal);names.push(name);
  }
  F+=(pow(p.rxnf)-1)/pre;
  const tsys=p.ta+290*(F-1),cn=ant-db(k*tsys);
  return {metrics:[metric('EIRP',eirp,'dBW'),metric('FSPL',fs,'dB'),metric('Anten gücü|Antenna power',ant,'dBW'),metric('LNA giriş|LNA input',lnaIn,'dBW'),metric('LNA çıkış|LNA output',lnaOut,'dBW'),metric('RX',signal+30,'dBm'),metric('G',db(pre),'dB'),metric('NF',db(F),'dB'),metric('Tsys',tsys,'K'),metric('C/N₀',cn,'dB-Hz'),metric('SNR',cn-db(p.bw*1e6),'dB'),metric('Marj|Margin',cn-p.threshold,'dB')],plots:[{...plot('RF kademelerinde güç|RF stage power','Kademe|Stage','P (dBW)',series('P',range(powers.length),powers)),xCategories:names}],html:block(names)+table(['Kademe|Stage','dBW','dBm'],names.map((v,i)=>[i+' · '+tx(v),powers[i].toFixed(3),(powers[i]+30).toFixed(3)])),transfer:{id:6,params:{carrier:ant,tsys,mode:'direct',bw:p.bw}}};
 }
});
Lab.register(6,{
 fields:[n('carrier','Taşıyıcı gücü (dBW)|Carrier power (dBW)',-158.5,-250,30,.01),select('mode','Sıcaklık modeli|Temperature model','direct',[['direct','Doğrudan Tsys|Direct Tsys'],['nf','Anten + alıcı NF|Antenna + receiver NF']]),n('tsys','Tsys (K)',290,.1,100000,.1),n('ta','Anten sıcaklığı (K)|Antenna temperature (K)',130,.1,5000,.1,true),n('nf','Alıcı NF (dB)|Receiver NF (dB)',2,0,40,.1,true),n('bw','B (MHz)',2,.001,100,.001,true),n('integration','Koherent entegrasyon (ms)|Coherent integration (ms)',1,.01,100,.01,true)],
 formula:'N₀ = kTsys    ·    C/N₀ = C − 10 log₁₀(kTsys)    ·    SNR = C/N₀ − 10 log₁₀ B',
 theory:'Sistem sıcaklığı anten girişine indirgenir. Doğrudan girişte yalnızca Tsys kullanılır. Bileşen modunda Tsys = Ta + 290(F−1) olur. kTsys güç spektral yoğunluğudur. Bant genişliği B ile çarpıldığında gürültü gücü elde edilir. Aynı taşıyıcı gücünde daha geniş bant daha fazla gürültü toplar. İdeal koherent entegrasyon SNR değeri C/N₀ × T ile ölçeklenir; veri biti geçişi, frekans hatası ve kuantalama kayıpları hariçtir.|System temperature is referred to the antenna input. Direct mode uses only Tsys. Component mode evaluates Tsys = Ta + 290(F−1). kTsys is noise power spectral density. Multiplying by bandwidth gives integrated noise power. A wider bandwidth collects more noise for the same carrier power. Ideal coherent integration SNR scales with C/N₀ times T, assuming no bit transitions, residual frequency error or quantization loss.',
 sources:[noiseRef,nav('Correlators','Correlators')],
 calc(p){
  const t=p.mode==='direct'?p.tsys:p.ta+290*(pow(p.nf)-1),n0=db(k*t),cn=p.carrier-n0,b=p.bw*1e6,time=p.integration/1000,bands=range(61,i=>p.bw*10**((i-30)/30)),dur=range(61,i=>p.integration*10**((i-30)/30));
  return {metrics:[metric('Tsys',t,'K'),metric('N₀',n0,'dBW/Hz'),metric('N',n0+db(b),'dBW'),metric('C/N₀',cn,'dB-Hz'),metric('SNR',cn-db(b),'dB'),metric('SNRᵢ',cn+db(time),'dB'),metric('Gₚ',db(b*time),'dB')],plots:[plot('Bant genişliği ve SNR|Bandwidth and SNR','B (MHz)','SNR (dB)',series('SNR',bands,bands.map(x=>cn-db(x*1e6))),series('Seçili B|Selected B',[p.bw],[cn-db(b)] )),plot('Koherent entegrasyon|Coherent integration','T (ms)','SNRᵢ (dB)',series('SNRᵢ',dur,dur.map(x=>cn+db(x/1000))),series('Seçili T|Selected T',[p.integration],[cn+db(time)])),plot('Sıcaklık ve C/N₀|Temperature and C/N₀','Tsys (K)','C/N₀ (dB-Hz)',series('C/N₀',range(51,i=>t*(.5+.03*i)),range(51,i=>p.carrier-db(k*t*(.5+.03*i)))),series('Seçili sıcaklık|Selected temperature',[t],[cn]))]};
 }
});
function acquisition(p){
 const src=ca(+p.prn).bipolar,ref=ca(+p.local),epochs=+p.epochs,len=N*epochs,rand=normal(+p.seed);
 const re=new Float64Array(len),im=new Float64Array(len);
 for(let i=0;i<len;i++){
  const chip=src[mod(i-p.delay,N)],phase=TAU*p.doppler*i/CHIP;
  re[i]=p.amp*chip*Math.cos(phase)+p.noise*rand();im[i]=p.amp*chip*Math.sin(phase)+p.noise*rand();
 }
 const bins=range(9,i=>p.center+(i-4)*p.bin),rows=[];
 let best=-1,delay=0,band=0;
 for(let b=0;b<bins.length;b++){
  const r=new Float64Array(N),q=new Float64Array(N);
  for(let i=0;i<len;i++){
   const angle=TAU*bins[b]*i/CHIP,x=Math.cos(angle),y=Math.sin(angle),j=i%N;
   r[j]+=re[i]*x+im[i]*y;q[j]+=im[i]*x-re[i]*y;
  }
  const vals=cyclic(r,q,ref).map(([x,y])=>Math.hypot(x,y)/len);
  for(let j=0;j<N;j++)if(vals[j]>best){best=vals[j];delay=j;band=b}
  rows.push(vals);
 }
 const side=Math.max(...rows[band].filter((_,i)=>Math.min(mod(i-delay,N),mod(delay-i,N))>1));
 return {re,ref:ref.bipolar,bins,rows,best,delay,band,psr:best&&side?20*Math.log10(best/side):null};
}
let lastAcq='';
let acqResult;
Lab.register(7,{
 animated:false,
 fields:[n('prn','Alınan PRN|Received PRN',1,1,32),n('local','Yerel PRN|Local PRN',1,1,32),n('delay','Kod gecikmesi (chip)|Code delay (chips)',84,0,1022),n('doppler','Sinyal Doppler (Hz)|Signal Doppler (Hz)',500,-10000,10000,25),n('center','Arama merkezi (Hz)|Search centre (Hz)',0,-10000,10000,25,true),n('bin','Doppler adımı (Hz)|Doppler bin (Hz)',250,25,2000,25,true),n('amp','Genlik|Amplitude',1,.001,10,.001,true),n('epochs','Koherent süre (ms)|Coherent interval (ms)',1,1,10,1,true),n('noise','I/Q AWGN σ',.2,0,10,.01,true),n('seed','Tohum|Seed',42,1,65535,1,true)],
 formula:'R[k,f] = (1/N) Σ r[n] c[(n−k) mod 1023] exp(−j2πfn/fₛ)',
 theory:'Bir chip başına bir kompleks örnek üretilir. Kod geciktirilir, Doppler fazı ve her I/Q eksenine bağımsız Gauss gürültüsü eklenir. Dokuz frekans hipotezinin her birinde taşıyıcı silinir. Ardışık kod periyotları koherent toplanır. FFT evrişimi ve modüler katlama 1023 kaymanın tamamını sınar. En güçlü hücre edinim tahminidir. Grafik genliği birim genlikli gürültüsüz eşleşmede bire ulaşır. Yan tepe oranı aynı frekans satırında tepe çevresindeki ±1 chip hariç tutularak hesaplanır. Periyodik korelasyon uçları sarar; doğrusal korelasyon uçlarda sıfır doldurur. Arama örnek-altı gecikmeyi çözmez.|One complex sample per chip is generated with code delay, Doppler rotation and independent Gaussian noise in I and Q. Nine carrier hypotheses wipe off frequency in turn. Repeated code periods are added coherently. FFT convolution and cyclic folding test all 1023 delays. The strongest cell estimates acquisition. The normalized magnitude is one for a unit-amplitude noiseless match. Peak-to-sidelobe ratio excludes ±1 chip around the peak in its Doppler row. Periodic correlation wraps at the boundary while linear correlation zero-pads. Subchip delay cannot be resolved here.',
 sources:[gps,base,nav('Acquisition','Acquisition')],
 calc(p){
  const key=JSON.stringify(p);if(key!==lastAcq){acqResult=acquisition(p);lastAcq=key}
  const r=acqResult;
  return {metrics:[metric('Kod fazı|Code phase',r.delay,'chip'),metric('Doppler',r.bins[r.band],'Hz'),metric('Tepe genliği|Peak amplitude',r.best),metric('PSR',r.psr??'—','dB')],plots:[plot('En güçlü Doppler kesiti|Strongest Doppler slice','Kod fazı (chip)|Code phase (chips)','abs(R)',series('R',range(N),r.rows[r.band])),plot('Alınan ve yerel kod|Received and local code','Chip','Genlik|Amplitude',series('RX I',range(60),Array.from(r.re.slice(0,60))),{...series('PRN',range(60),r.ref.slice(0,60)),type:'step'})],html:'<p>'+tx('Edinim haritası · renk = korelasyon genliği|Acquisition map · colour = correlation magnitude')+'</p><canvas data-heat style="width:100%;height:210px" role="img" aria-label="'+tx('Kod fazı ve Doppler edinim haritası|Code phase and Doppler acquisition map')+'"></canvas>',transfer:(+p.local===+p.prn&&Math.abs(((r.delay-p.delay+N*1.5)%N)-N/2)<=2)?{id:8,params:{initial:((r.delay-p.delay+N*1.5)%N)-N/2}}:null};
 },
 mount(el){
  const canvas=el.querySelector('[data-heat]');if(!canvas||!acqResult)return;
  const w=canvas.width=1100,h=canvas.height=240,ctx=canvas.getContext('2d'),r=acqResult,ox=82,oy=12,plotH=174;
  const scales=Lab.chartScales[7]??=[],step=Math.abs(r.bins[1]-r.bins[0]);
  const lo=Math.min(...r.bins)-step/2,hi=Math.max(...r.bins)+step/2;
  if(!scales.heat)scales.heat={reference:[lo,hi],peak0:Math.max(1e-12,r.best)};
  const heat=scales.heat;
  heat.range=Lab.chartRange(Math.min(heat.reference[0],lo),Math.max(heat.reference[1],hi),heat.range,.12);
  [heat.low,heat.high]=heat.range;heat.peak=Math.max(heat.peak0,r.best);
  function draw(){
   const {low,high,peak}=scales.heat,py=hz=>oy+plotH*(high-hz)/(high-low);
   ctx.fillStyle='#14191c';ctx.fillRect(0,0,w,h);ctx.font='13px monospace';
   ctx.save();ctx.beginPath();ctx.rect(ox,oy,N,plotH);ctx.clip();
   for(let j=0;j<r.bins.length;j++){
    const y=py(r.bins[j]+step/2),height=plotH*step/(high-low);
    for(let i=0;i<N;i++){
     const a=Math.sqrt(Math.min(1,r.rows[j][i]/peak));
     ctx.fillStyle='rgb('+Math.floor(22+233*a)+','+Math.floor(28+100*a)+','+Math.floor(33*(1-a))+')';ctx.fillRect(ox+i,y,1,height);
    }
   }
   ctx.restore();ctx.fillStyle='white';
   for(let i=0;i<=4;i++){const hz=low+(high-low)*i/4;ctx.fillText(Number(hz.toFixed(2))+' Hz',2,py(hz)+4)}
   for(const i of [0,256,512,768,1022])ctx.fillText(i,Math.min(w-32,ox+i),oy+plotH+19);
   ctx.fillText(tx('Kod fazı (chip)|Code phase (chips)'),w/2-55,h-9);
  }
  draw();
 }
});
const tri=x=>Math.max(0,1-Math.abs(x));
function dllRun(p,t){
 const T=p.integration/1000,h=p.spacing/2,alpha=1-Math.exp(-4*p.bandwidth*T);
 const rand=normal(+p.seed),noise=p.noise*Math.sqrt(1/(2*pow(p.cn)*T)),off=[-h,0,h];
 const chol=range(3,()=>[0,0,0]);
 for(let i=0;i<3;i++)for(let j=0;j<=i;j++){
  let a=tri(off[i]-off[j]);for(let z=0;z<j;z++)a-=chol[i][z]*chol[j][z];
  chol[i][j]=i===j?Math.sqrt(Math.max(0,a)):a/chol[j][j];
 }
 const phase=p.mpphase*Math.PI/180,components=x=>[tri(x)+p.mp*tri(x-p.mpdelay)*Math.cos(phase),p.mp*tri(x-p.mpdelay)*Math.sin(phase)];
 const ideal=x=>Math.hypot(...components(x)),disc=(E,L)=>E+L>1e-12?(E-L)/(E+L):0;
 let e=p.initial,streak=0,lockedAt=null;const hist=[],early=[],prompt=[],late=[];
 const count=Math.min(4000,1+t);
 for(let i=0;i<count;i++){
  const zr=off.map(()=>rand()),zi=off.map(()=>rand());
  const vals=off.map((o,j)=>{const z=components(e+o);for(let a=0;a<=j;a++){z[0]+=noise*chol[j][a]*zr[a];z[1]+=noise*chol[j][a]*zi[a]}return Math.hypot(...z)});
  const [E,P,L]=vals;hist.push(e);early.push(E);prompt.push(P);late.push(L);
  if(Math.abs(e)<.08&&P>.35){streak++;if(streak===5&&lockedAt===null)lockedAt=(i-4)*T}else streak=0;
  e-=alpha*(1-h)*disc(E,L)+p.rate*T;
 }
 return {hist,early,prompt,late,streak,lockedAt,ideal,disc,T};
}
Lab.register(8,{
 fields:[n('initial','Başlangıç faz hatası (chip)|Initial phase error (chips)',.32,-2,2,.001),n('spacing','E–L tam aralığı (chip)|Full E–L spacing (chips)',.5,.05,1.5,.01),n('bandwidth','Döngü bant genişliği (Hz)|Loop bandwidth (Hz)',8,.1,50,.1),n('integration','Entegrasyon (ms)|Integration (ms)',1,.1,20,.1),n('cn','C/N₀ (dB-Hz)',45,15,70,.1,true),n('noise','Gürültü çarpanı|Noise multiplier',1,0,3,.01,true),n('mp','Yansıma genliği|Echo amplitude',0,0,1,.01,true),n('mpdelay','Yansıma gecikmesi (chip)|Echo delay (chips)',.35,0,2,.01,true),n('mpphase','Yansıma fazı (°)|Echo phase (°)',0,-180,180,1,true),n('rate','Kod sürüklenmesi (chip/s)|Code drift (chips/s)',0,-5,5,.01,true),n('seed','Tohum|Seed',42,1,65535,1,true)],
 formula:'e = τ̂ − τ    ·    D = (E − L)/(E + L)    ·    Δτ̂ = −(1−s/2)(1−e⁻⁴ᴮᵀ)D',
 theory:'E ve L sırasıyla tahmini gecikmenin s/2 öncesi ve sonrasındaki replika zarflarıdır. Dikdörtgen BPSK chip ana lobu üçgendir. I/Q gürültüsü, ortak örnekleri kullanan korelatörler arasındaki kovaryansla üretilir. Ayrıştırıcıdaki pozitif fark yerel gecikmenin fazla olduğunu gösterir. Birinci derece filtrenin düzeltmesi kod NCO fazına eklenir. Sabit kod sürüklenmesi ve tek bir kompleks yansıma izleme yanlılığı oluşturabilir. Beş ardışık örnekte mutlak hata < 0.08 chip ve P > 0.35 ise kilit bildirilir. Eşik eğitim amaçlıdır. Tarihçe 4000 adımla sınırlıdır.|E and L are replica envelopes half the full spacing before and after the estimated delay. A rectangular BPSK chip gives a triangular main lobe. I/Q noise includes covariance between correlators sharing samples. A positive discriminator means excessive estimated delay. A first-order loop filter feeds the correction to the code NCO phase. Constant drift and one complex reflection can bias tracking. Lock requires five consecutive samples with absolute error below 0.08 chip and prompt magnitude above 0.35. This is an illustrative criterion. History is limited to 4000 steps.',
 sources:[dll,nav('Correlators','Correlators')],
 calc(p,t=0){
  const r=dllRun(p,Math.max(t,120)),i=Math.min(t,r.hist.length-1),progress=t<120?dllRun(p,t):r,x=range(r.hist.length,j=>j*r.T*1000),sc=range(241,j=>j/80-1.5);
  const labels=['E/P/L','Ayrıştırıcı|Discriminator','Döngü filtresi|Loop filter','Kod NCO|Code NCO'];
  return {metrics:[metric('Hata|Error',r.hist[i],'chip'),metric('Hata|Error',r.hist[i]*c/CHIP,'m'),metric('D',r.disc(r.early[i],r.late[i])),metric('Durum|Status',tx(progress.streak>=5?'Kilitli|Locked':'İzleniyor|Tracking')),metric('İlk kilit|First lock',progress.lockedAt===null?'—':progress.lockedAt*1000,'ms')],plots:[plot('Takip hatası|Tracking error','t (ms)','e (chip)',series('e',x,r.hist),series('Adım|Step',[x[i]],[r.hist[i]])),plot('Korelatör zarfları|Correlator envelopes','t (ms)','Genlik|Amplitude',series('E',x,r.early),series('P',x,r.prompt),series('L',x,r.late),series('Adım · P|Step · P',[x[i]],[r.prompt[i]])),plot('S eğrisi|S-curve','e (chip)','D',series('D',sc,sc.map(e=>r.disc(r.ideal(e-p.spacing/2),r.ideal(e+p.spacing/2)))))],html:'<svg viewBox="0 0 660 62" role="img" aria-label="DLL">'+labels.map((name,j)=>'<g transform="translate('+(j*165+2)+',4)"><rect width="138" height="45" rx="5" fill="none" stroke="currentColor"/><text x="69" y="28" text-anchor="middle" fill="currentColor" font-size="14">'+tx(name)+'</text>'+(j<3?'<path d="M139 22h22m-5 -5 5 5 -5 5" fill="none" stroke="#ff7900"/>':'')+'</g>').join('')+'</svg>'};
 }
});
Lab.signalMath={ca,lfsr,cyclic,fft,acquisition,dllRun};
})();


