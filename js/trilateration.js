'use strict';
(() => {
const {t,esc}=Lab;
const dist=(p,a)=>Math.hypot(p.x-a.x,p.y-a.y);
const letters=['A','B','C'];
function intersections(a,b){
 const d=dist(a,b);
 if(!d||d>a.r+b.r+1e-9||d<Math.abs(a.r-b.r)-1e-9)return [];
 const u=(a.r*a.r-b.r*b.r+d*d)/(2*d),h=Math.sqrt(Math.max(0,a.r*a.r-u*u));
 const dx=(b.x-a.x)/d,dy=(b.y-a.y)/d,x=a.x+dx*u,y=a.y+dy*u;
 return (h<1e-8?[0]:[-h,h]).map(v=>({x:x-dy*v,y:y+dx*v}));
}
function solve(a){
 const [A,B,C]=a,u=B.x-A.x,v=B.y-A.y,w=C.x-A.x,z=C.y-A.y;
 const det=u*z-v*w,span=Math.max(1,dist(A,B),dist(A,C),dist(B,C));
 if(Math.abs(det)<1e-10*span*span)return null;
 const b1=(u*u+v*v+A.r*A.r-B.r*B.r)/2,b2=(w*w+z*z+A.r*A.r-C.r*C.r)/2;
 const linear={x:A.x+(z*b1-v*b2)/det,y:A.y+(u*b2-w*b1)/det};
 const residuals=p=>a.map(q=>dist(p,q)-q.r);
 const cost=p=>residuals(p).reduce((sum,r)=>sum+r*r,0);
 const centroid={x:(A.x+B.x+C.x)/3,y:(A.y+B.y+C.y)/3};
 const starts=[linear,centroid,...intersections(A,B),...intersections(B,C),...intersections(A,C)];
 let best=linear,score=cost(best);
 for(let p of starts){
  let f=cost(p),lambda=1e-4;
  for(let k=0;k<100&&f>1e-20;k++){
   let xx=lambda,yy=lambda,xy=0,gx=0,gy=0;
   for(const q of a){const d=dist(p,q);if(d<1e-12)continue;const jx=(p.x-q.x)/d,jy=(p.y-q.y)/d,e=d-q.r;
    xx+=jx*jx;xy+=jx*jy;yy+=jy*jy;gx+=jx*e;gy+=jy*e}
   const m=xx*yy-xy*xy;if(m<=0)break;
   const dx=(xy*gy-yy*gx)/m,dy=(xy*gx-xx*gy)/m;
   if(Math.hypot(dx,dy)<1e-10)break;
   const next={x:p.x+dx,y:p.y+dy},nf=cost(next);
   if(nf<f){p=next;f=nf;lambda=Math.max(1e-10,lambda*.3)}else lambda*=8;
  }
  if(f<score){best=p;score=f}
 }
 return {...best,residuals:residuals(best),rms:Math.sqrt(score/3)};
}
const fmt=n=>Number(n.toFixed(3)).toLocaleString(Lab.lang,{maximumFractionDigits:3});
const fields=letters.map(k=>({key:'r'+k,label:k+' · Ölçülen mesafe (m)|'+k+' · Measured range (m)',value:50,min:0,max:250,step:.1}));
for(const [i,k] of letters.entries())for(const axis of ['x','y'])fields.push({key:axis+k,label:k+' · '+axis+' (m)',value:axis==='x'&&i===1?80:axis==='y'&&i===2?60:0,min:-150,max:150,step:.1,other:true});
function drawing(a,p,candidates){
 const W=580,H=370,pad=24,colors=['#ff9039','#40b9c3','#ab87e8'];
 // A common metre-to-pixel ratio preserves the circular range loci.
 const xs=[-54,134],ys=[-55,115];for(const q of a){xs.push(q.x-q.r,q.x+q.r);ys.push(q.y-q.r,q.y+q.r)}
 if(p){xs.push(p.x);ys.push(p.y)}
 const lo=Math.min(...xs),hi=Math.max(...xs),bot=Math.min(...ys),top=Math.max(...ys);
 const scale=Math.min((W-2*pad)/(hi-lo),(H-2*pad)/(top-bot));
 const X=x=>W/2+(x-(lo+hi)/2)*scale,Y=y=>H/2-(y-(bot+top)/2)*scale;
 const unit=10**Math.floor(Math.log10(45/scale)),step=([1,2,5,10].find(k=>k*unit*scale>=45)||10)*unit;
 const out=['<svg class="tri-diagram" viewBox="0 0 580 370" role="img" aria-label="'+t('Mesafe çemberleri ve konum çözümü|Range circles and position solution')+'">'];
 for(let x=Math.ceil(((lo+hi)/2-W/(2*scale))/step)*step;X(x)<W;x+=step)out.push('<path d="M'+X(x)+' 0v370" stroke="var(--line)"/><text x="'+(X(x)+3)+'" y="365">'+x+'</text>');
 for(let y=Math.ceil(((bot+top)/2-H/(2*scale))/step)*step;Y(y)>0;y+=step)out.push('<path d="M0 '+Y(y)+'h580" stroke="var(--line)"/><text x="3" y="'+(Y(y)-3)+'">'+y+'</text>');
 a.forEach((q,i)=>out.push('<circle cx="'+X(q.x)+'" cy="'+Y(q.y)+'" r="'+q.r*scale+'" fill="none" stroke="'+colors[i]+'" stroke-width="2"/><circle cx="'+X(q.x)+'" cy="'+Y(q.y)+'" r="4" fill="'+colors[i]+'"/><text x="'+(X(q.x)+7)+'" y="'+(Y(q.y)-6)+'">'+letters[i]+'</text>'));
 for(const q of candidates)out.push('<circle cx="'+X(q.x)+'" cy="'+Y(q.y)+'" r="6" fill="none" stroke="var(--muted)" stroke-dasharray="3 2"/>');
 if(p){const x=X(p.x),y=Y(p.y);out.push('<path d="M'+x+' '+(y-5)+'l5 5-5 5-5-5z" fill="#ff7900" stroke="var(--text)" stroke-width="1.7"/>')}
 out.push('</svg>');return out.join('');
}
Lab.formulaTerms[20]={'rᵢ':'i. referansa ölçülen mesafe (m)|Measured range to anchor i (m)','x':'Alıcının doğu koordinatı (m)|Receiver east coordinate (m)','y':'Alıcının kuzey koordinatı (m)|Receiver north coordinate (m)','xᵢ':'Referansın doğu koordinatı (m)|Anchor east coordinate (m)','yᵢ':'Referansın kuzey koordinatı (m)|Anchor north coordinate (m)','εᵢ':'Hesaplanan mesafe eksi ölçülen mesafe (m)|Computed range minus measured range (m)'};
Lab.register(20,{fields,formula:'εᵢ = √((x − xᵢ)² + (y − yᵢ)²) − rᵢ',
 theory:'Her ölçülen mesafe, alıcının bulunabileceği bir çember tanımlar. İki çember iki noktada kesişebilir. Üçüncü mesafe bu adayları ayırır. Başlangıç örneğinde A ve B için iki aday (40, 30) ve (40, −30) metredir. C noktasına 50 metre uzaklıkta olan aday (40, 30) olur. Önce yalnızca C mesafesini 55 metreye çıkarıp kestirimin ve kalanların nasıl değiştiğine bakın. Ölçümler uyuşmadığında araç, üç mesafe kalanının kareleri toplamını küçülten sayısal bir kestirim üretir. Referanslar aynı doğru üzerindeyse genel durumda ayna belirsizliği vardır. Bu deney ortak bir düzlemde geometrik mesafeler kullanır. GNSS’de üç uzaysal koordinata ek olarak alıcı saat sapması da kestirilir. Bu durumu WLS konum çözümü aracında inceleyebilirsiniz.|Each measured range defines a circle of possible receiver locations. Two circles can intersect at two points. A third range distinguishes the candidates. In the initial example, A and B give (40, 30) and (40, −30) metres. Only (40, 30) is 50 metres from C. Increase the C range to 55 metres and observe the estimate and residuals. For inconsistent measurements the tool numerically minimizes the sum of squared range residuals. Collinear anchors generally admit a mirror ambiguity. This experiment uses geometric ranges in one plane. GNSS also estimates the receiver clock bias along with three spatial coordinates, as illustrated in the WLS positioning tool.',
 sources:[['ESA Navipedia · An intuitive approach to the GNSS positioning','https://gssc.esa.int/navipedia/index.php/An_intuitive_approach_to_the_GNSS_positioning']],
 calc(params){
  const a=letters.map(k=>({x:params['x'+k],y:params['y'+k],r:params['r'+k]})),p=solve(a),candidates=intersections(a[0],a[1]);
  const html='<h3>'+t('Mesafe çemberleri · x doğu, y kuzey (m)|Range circles · x east, y north (m)')+'</h3>'+drawing(a,p,candidates)+'<p>'+t('Kesikli halkalar A ve B ölçümlerinin kesişimlerini, turuncu baklava üç ölçümden bulunan konumu gösterir.|Dashed rings mark intersections of ranges A and B. The orange diamond marks the position estimated from all three ranges.')+'</p>';
  if(!p)return {html:html+'<p class="error">'+t('Referanslar çakışıyor veya aynı doğru üzerinde. Tekil olmayan bir çözüm için bir referansı doğrunun dışına taşıyın.|Anchors coincide or are collinear. Move one anchor off the line to resolve the geometry.')+'</p>',metrics:[],plots:[]};
  const status=p.rms<1e-7?'Ortak kesişim|Common intersection':'En küçük kareler kestirimi|Least-squares estimate';
  return {metrics:[['x',fmt(p.x),'m'],['y',fmt(p.y),'m'],['RMS',fmt(p.rms),'m'],['Çözüm|Solution',t(status),'']],html:html+'<table><thead><tr>'+['Nokta|Anchor','Ölçülen (m)|Measured (m)','Hesaplanan (m)|Computed (m)','Kalan (m)|Residual (m)'].map(s=>'<th>'+esc(t(s))+'</th>').join('')+'</tr></thead><tbody>'+a.map((q,i)=>'<tr><td>'+letters[i]+'</td><td>'+fmt(q.r)+'</td><td>'+fmt(dist(q,p))+'</td><td>'+fmt(p.residuals[i])+'</td></tr>').join('')+'</tbody></table>',plots:[]};
 }});
})();
