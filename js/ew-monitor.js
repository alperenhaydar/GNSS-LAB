'use strict';
(() => {
const {t,esc}=Lab;
const select=(key,label,value,options,other=false)=>({key,label,value,options,other});
const fields=[
 select('source','Senaryoda bildirilen kaynak|Reported source in scenario','land',[['land','Kara platformu|Land platform'],['sea','Deniz platformu|Maritime platform'],['unknown','Bilinmiyor|Unknown']]),
 select('environment','Alıcının bulunduğu ortam|Receiver environment','open',[['open','Açık arazi|Open terrain'],['urban','Yapılı çevre|Built-up area'],['coast','Kıyı / deniz|Coastal / maritime']]),
 select('antenna','Alıcı anteni|Receiving antenna','patch',[['patch','Yama anten (patch)|Patch antenna'],['ring','Choke-ring anten|Choke-ring antenna'],['helix','Helisel anten|Helical antenna'],['dipole','Dipol anten|Dipole antenna'],['cross','Çapraz dipol|Crossed dipole'],['turnstile','Bükülmüş çapraz dipol|Bent crossed dipole']]),
 {key:'severity',label:'Jamming şiddeti (%)|Jamming intensity (%)',value:80,min:0,max:100,step:1},
 {key:'seed',label:'Tekrarlanabilir kayıt tohumu|Repeatable record seed',value:42,min:1,max:65535,step:1,other:true},
 {key:'limit',label:'Konum farkı uyarı eşiği (m)|Position discrepancy alert threshold (m)',value:12,min:1,max:100,step:1,other:true}
];
const runtime=Lab.ewLive;
function sample(p,i){
 const {jam,spoof,onset}=runtime.state;
 let state=(p.seed+Math.imul(i,2654435761))>>>0;
 const noise=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return 2*(state+.5)/4294967296-1};
 const multipath=({open:.6,urban:3.4,coast:2})[p.environment]*({patch:1,ring:.6,helix:.85,dipole:1.2,cross:.95,turnstile:.9})[p.antenna];
  const phase=i*.19, reflection=multipath*Math.sin(phase);
  const profile={patch:[0,1],ring:[1.4,3],helix:[2,5],dipole:[-2,7],cross:[.8,2],turnstile:[-.5,4]}[p.antenna];
  const intensity=jam?p.severity/100:0;
  const channels=Array.from({length:10},(_,j)=>41+4*Math.sin(.71*j+.014*i)+.65*noise()+reflection*.45+profile[0]+3*Math.cos(.72*j+profile[1])-intensity*(25+2*Math.sin(.13*i)));
  const tracked=channels.filter(v=>v>=29).length,fix=tracked>=4;
  const route=runtime.point(i),history=runtime.state.rows;
  const prev=history.at(-1)?.i===i?history.at(-2):history.at(-1);
  const drift=spoof?Math.min(1,(i-onset+1)/20):0;
  // Illustrative guidance response during fix loss, biased tracking and recovery.
  const offsetE=.92*(prev?.offsetE||0)+.08*((fix?0:30*intensity)-34*drift);
  const offsetN=.92*(prev?.offsetN||0)+.08*((fix?0:18*intensity)-18*drift);
  const east=route.east+offsetE,north=route.north+offsetN;
  const obsE=east+reflection+noise()+ (spoof?40*Math.min(1,(i-onset+1)/20):0);
  const obsN=north+.45*reflection+.8*noise()+(spoof?14*Math.min(1,(i-onset+1)/20):0);
  // An independent, noisy reference avoids equating the monitor with ground truth.
  const refE=east+.9*noise(),refN=north+.9*noise();
  const delta=fix?Math.hypot(obsE-refE,obsN-refN):null;
  const error=fix?Math.hypot(obsE-east,obsN-north):null;
  const cn=channels.reduce((sum,v)=>sum+v,0)/channels.length;
  const alert=!fix?'lost':delta>p.limit?'discrepancy':cn<34?'weak':'ok';
  return {i,offsetE,offsetN,jam,spoof,channels,cn,tracked,fix,delta,error,east,north,obsE,obsN,refE,refN,alert};
}
const alerts={ok:'İzleme normal|Monitor nominal',weak:'Sinyal zayıflığı|Low signal level',lost:'Konum çözümü yok|No position fix',discrepancy:'Konum tutarsızlığı|Position discrepancy'};

const plot=(title,ylabel,...series)=>({title,xlabel:'Zaman (s)|Time (s)',ylabel,series});
const sourceUrl='https://www.easa.europa.eu/en/domains/air-operations/global-navigation-satellite-system-outages-and-alterations';
Lab.formulaTerms[21]={'Δp':'GNSS ile bağımsız referans arasındaki yatay konum farkı (m)|Horizontal discrepancy between GNSS and independent reference (m)','Eɢ':'GNSS doğu koordinatı (m)|GNSS east coordinate (m)','Nɢ':'GNSS kuzey koordinatı (m)|GNSS north coordinate (m)','Eᵣ':'Bağımsız referansın doğu koordinatı (m)|Independent reference east coordinate (m)','Nᵣ':'Bağımsız referansın kuzey koordinatı (m)|Independent reference north coordinate (m)'};
Lab.register(21,{fields,animated:true,autoPlay:true,fixedSpeed:5,resetRun:()=>runtime.reset(),actionLabels:runtime.actions,onAction:(key,tick)=>runtime.apply(key,tick),formula:'Δp = √((Eɢ − Eᵣ)² + (Nɢ − Nᵣ)²)',
 theory:'Bu laboratuvar, düğmelere bastığınız andan itibaren sentetik alıcı gözlemleri üretir. Son 120 saniyelik rota ve ölçümler gösterilir. Karıştırma örneğinde kanalların C/N₀ değerleri düşer ve bazı zamanlarda dört kanalın altına inildiği için çözüm kesilir. Aldatma örneğinde alıcı konum üretmeye devam ederken bağımsız konum referansıyla fark büyür. Uyarı, bu belirtileri sınıflandırır; tek başına olayın nedenini kanıtlamaz. Bağımsız referansın kendisi de gürültülüdür.\n\nAlıcı ortamı ve anten seçimi bu öğretici modelde kanal seviyelerini ve çok yollu yayılımı etkiler. Katsayılar örnektir; belirli bir antenin ölçülmüş performansı değildir. Bildirilen kaynak, olay kaydında verilen senaryo bilgisidir. Alıcı bu bilgiden bir konum ya da tehdit tipi çıkarmaz. Grafiklerdeki boşluklar konum çözümünün bulunmadığı saniyelerdir.|This lab generates synthetic receiver observations as you activate events and displays a rolling 120-second history. In the jamming example, channel C/N₀ falls and fixes are lost whenever fewer than four channels remain. In the spoofing example, fixes continue while disagreement with an independent position reference grows. The monitor classifies observed symptoms; these alone cannot establish their cause. The independent reference also contains noise.\n\nReceiver environment and antenna choice affect illustrative channel levels and multipath. The coefficients do not represent measured antenna performance. Reported source is scenario metadata supplied with the record. It is not inferred by the receiver. Gaps indicate times with no position fix.',
 sources:[['EASA · Global Navigation Satellite System (GNSS) Outages and Alterations',sourceUrl],['ESA Navipedia · Multipath','https://gssc.esa.int/navipedia/index.php/Multipath']],
 calc(p,tick=0){
  const {rows,actions}=runtime.state,i=tick,current=sample(p,i);
  if(rows.at(-1)?.i===i)rows[rows.length-1]=current;else rows.push(current);
  while(rows.length&&rows[0].i<i-119)rows.shift();
  const time=rows.map(v=>v.i),series=(name,y,type)=>({name,x:time,y,type}),fixes=rows.filter(v=>v.fix);
  const marker=(v)=>({name:'İncelenen an|Inspection time',x:[i],y:[v]});
  const describe=key=>t(fields.find(f=>f.key===key).options.find(([v])=>v===p[key])[1]);
  const recentActions=actions.filter(event=>event.i>=time[0]);
  const html='<h3>'+t('Alıcı olay kaydı|Receiver event log')+'</h3>'+(recentActions.length
   ? '<ol>'+recentActions.map(event=>'<li>'+esc(t(runtime.events[event.type]))+'</li>').join('')+'</ol>'
   : '<p>'+t('Son 120 saniyede olay yok.|No events in the last 120 seconds.')+'</p>');
  const bars=current.channels.map((v,j)=>'<span class="rx-channel '+(v>=29?'locked':'unlocked')+'" title="CH '+(j+1)+' · '+v.toFixed(1)+' dB-Hz"><i style="height:'+Math.max(3,Math.min(100,v*2))+'%"></i><b>'+String(j+1).padStart(2,'0')+'</b></span>').join('');
  const baseline=p.antenna==='patch'?current:sample({...p,antenna:'patch'},i);
  const difference=current.cn-baseline.cn;
  const comparison='<div class="rx-caption"><span>'+t('Aynı anda yama antene göre fark (örnek model)|Difference from patch at this instant (illustrative model)')+'</span><b>'+(difference>=0?'+':'')+difference.toFixed(1)+' dB · '+current.tracked+' / '+baseline.tracked+' '+t('kanal (seçili / yama)|channels (selected / patch)')+'</b></div>';
  const channels='<div class="rx-channels"><div>'+t('Alıcı kanalları|Receiver channels')+'<small>'+current.tracked+' / 10 · '+t('kilitli|locked')+'</small></div><div class="rx-bank">'+bars+'</div></div>';
  const lead='<section class="rx-observation"><header class="rx-status status-'+current.alert+'"><div><small>'+t('Alıcı durumu|Receiver status')+'</small><h2>'+esc(t(alerts[current.alert]))+'</h2></div><time>'+i+' s</time></header><div class="rx-instruments">'+Lab.receiverVisual.scene(p,current)+channels+'</div><div class="rx-caption"><b>'+esc(describe('environment'))+' · '+esc(describe('antenna'))+' · '+current.cn.toFixed(1)+' dB-Hz</b><span>'+t(current.jam&&current.spoof?'Karıştırma ve aldatma etkin|Jamming and spoofing active':current.jam?'Karıştırma etkin|Jamming active':current.spoof?'Aldatma etkin|Spoofing active':'Nominal kayıt aralığı|Nominal interval')+'</span></div>'+comparison+'</section>';
  return {activeActions:[current.jam&&'jam',current.spoof&&'spoof',!current.jam&&!current.spoof&&'normal'].filter(Boolean),lead:lead+runtime.map(p,rows),metrics:[['t',i,'s'],['C/N₀',current.cn.toFixed(1),'dB-Hz'],['İzlenen kanal|Tracked channels',current.tracked,'/ 10'],['Δp',current.fix?current.delta.toFixed(1):'—',current.fix?'m':''],['Çözüm kullanılabilirliği|Fix availability',(100*fixes.length/rows.length).toFixed(1),'%']],html,plots:[
   plot('Ortalama kanal C/N₀|Mean channel C/N₀','dB-Hz',series('C/N₀',rows.map(v=>v.cn)),marker(current.cn)),
   {...plot('İzlenen kanallar|Tracked channels','Kanal|Channels',series('Kanal|Channels',rows.map(v=>v.tracked),'step'),series('Çözüm alt sınırı|Minimum for fix',time.map(()=>4)),marker(current.tracked)),yDomain:[0,10]},
   plot('Konum bütünlüğü|Position integrity','m',series('Δp',rows.map(v=>v.delta)),series('Uyarı eşiği|Alert threshold',time.map(()=>p.limit)),series('Gerçek yatay hata|True horizontal error',rows.map(v=>v.error)),marker(current.delta)),
  ]};
 }});
})();
