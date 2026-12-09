'use strict';
(() => {
 const {t}=Lab;
 const actions={jam:'Jamming başlat|Start jamming',spoof:'Spoofing başlat|Start spoofing',normal:'Normale döndür|Restore normal'};
 const events={jam:'Jamming başladı|Jamming started',spoof:'Spoofing başladı|Spoofing started',normal:'Normal alıma dönüldü|Normal reception restored'};
 function session(){return {rows:[],actions:[],jam:false,spoof:false,onset:0}}
 let live=session();
 function apply(type,i){
  if(type==='jam')live.jam=true;
  if(type==='spoof'){if(!live.spoof)live.onset=i;live.spoof=true}
  if(type==='normal'){live.jam=false;live.spoof=false}
  live.actions.push({i,type});if(live.actions.length>60)live.actions.shift();
 }
 function point(i){return {east:68*Math.sin(i/38),north:27*Math.sin(2*i/38+.28)}}
 function path(rows,observed){
  let d='',last=null;
  for(const r of rows){
   if(observed&&!r.fix){last=null;continue}
   const x=280+2.15*(observed?r.obsE:r.east),y=120-2.15*(observed?r.obsN:r.north);
   const continuous=last&&(!observed||!(last.spoof&&!r.spoof));
   d+=(continuous?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);last=r;
  }return d;
 }
 const route=path(Array.from({length:242},(_,j)=>point(j*Math.PI*76/241)),false);
 function map(p,rows){
  const r=rows.at(-1),prev=rows.at(-2),x=280+2.15*r.east,y=120-2.15*r.north;
  const gx=280+2.15*r.obsE,gy=120-2.15*r.obsN,sea=p.environment==='coast';
  const ground=sea?'<rect width="600" height="250" fill="#163442"/><path d="M0 0h165l-37 24-51 10-26 42L0 88z" fill="#405446"/><g stroke="#345a69" fill="none"><path d="M17 176q12-5 24 0t24 0m408-141q12-5 24 0t24 0m-64 156q12-5 24 0t24 0"/></g>':'<rect width="600" height="250" fill="#263a33"/><path d="m0 190 125-38 89 8L440 15l160 8M30 0l49 77 87 37 67 136" fill="none" stroke="#435447" stroke-width="12"/><path d="m0 67 106-29 90 11-91 51zM480 207l120-57v100H463z" fill="#334d3e"/>';
  const blocks=p.environment==='urban'?'<g fill="#586662" stroke="#83918b">'+Array.from({length:12},(_,j)=>'<rect x="'+(16+Math.floor(j/3)*155)+'" y="'+(22+(j%3)*73)+'" width="26" height="14" rx="2"/>').join('')+'</g>':'';
  function motion(a,b,c,d){return prev&&!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches)?'<animateTransform attributeName="transform" type="translate" from="'+a+' '+b+'" to="'+c+' '+d+'" dur=".18s" fill="freeze"/>':''}
  const receiver=sea?'<path d="M-12 0l6-5h11l7 5-7 5H-6z" fill="#9ce5ce" stroke="#163129"/><path d="M-3-3h7v6h-7z" fill="#397767"/>':'<rect x="-10" y="-6" width="20" height="12" rx="4" fill="#a6e2c9"/><path d="M-4-4h7v8h-7z" fill="#3a7464"/>';
  const marker=r.fix?'<g class="ew-fix" transform="translate('+gx+' '+gy+')">'+(prev?.fix&&prev.spoof===r.spoof?motion(280+2.15*prev.obsE,120-2.15*prev.obsN,gx,gy):'')+'<circle r="9" fill="none" stroke="#ffc174" stroke-width="2"/><circle r="3" fill="#ff943d"/></g>':'';
  return '<section class="ew-route"><h3>'+t('Hareketli rota|Moving route')+'</h3><svg viewBox="0 0 600 250" role="img" aria-label="'+t('Gerçek araç ve bildirilen GNSS konumu|Actual vehicle and reported GNSS position')+'">'+ground+blocks+'<path d="'+route+'" fill="none" stroke="#9eada5" stroke-width="2" stroke-dasharray="4 6"/><path d="'+path(rows,false)+'" fill="none" stroke="#75ccb2" stroke-width="3"/><path class="ew-fixtrail" d="'+path(rows,true)+'" fill="none" stroke="#ffa358" stroke-width="2" stroke-dasharray="5 3"/><g transform="translate('+x+' '+y+')">'+(prev?motion(280+2.15*prev.east,120-2.15*prev.north,x,y):'')+receiver+'</g>'+marker+'</svg><div class="ew-mapkey"><span>┄ '+t('Planlanan rota|Planned route')+'</span><span>◆ '+t('Gerçek araç|Actual vehicle')+'</span><span>◎ '+t(r.fix?'GNSS konumu|GNSS position':'GNSS konumu yok|GNSS fix lost')+'</span></div><p>'+t('Bu senaryoda araç GNSS ile yönlendirilir. Konum kaybında tahmini yönle ilerler, hatalı konumda rotayı düzeltmeye çalışır.|In this scenario the vehicle uses GNSS guidance. It follows an estimated heading after fix loss and steers to correct a biased position.')+'</p></section>';
 }
 Lab.ewLive={get state(){return live},reset(){live=session()},apply,actions,events,point,map};
})();
