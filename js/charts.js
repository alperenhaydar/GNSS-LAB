'use strict';
Lab.download=function(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
Lab.csvCell=v=>'"'+String(v??'').replaceAll('"','""')+'"';
// Keep a comparison interval while the reference and the measurement fit.
// Replace an obsolete interval after a large excursion so small signals recover.
Lab.chartRange=function(min,max,old,margin=.18){
 if(!Number.isFinite(min)||!Number.isFinite(max))return [-1,1];
 const span=max-min||Math.abs(min)*.2||1;
 const pad=span*margin;
 if(old && min>=old[0]+pad*.12 && max<=old[1]-pad*.12 && old[1]-old[0]<span*6)return old;
 const raw=span*(1+2*margin)/10,unit=10**Math.floor(Math.log10(raw));
 const tick=([1,2,2.5,5,10].find(k=>k*unit>=raw)||10)*unit;
 return [Math.floor((min-pad)/tick)*tick, Math.ceil((max+pad)/tick)*tick];
};
function sameCurve(a,b){
 if(!a||a.type!==b.type||a.y.length!==b.y.length)return false;
 for(let i=0;i<b.y.length;i++)if(a.y[i]!==b.y[i]||(a.x?.[i]??i)!==(b.x?.[i]??i))return false;
 return true;
}

Lab.chartScales={};
Lab.plot=function(parent,data,view){
  const {t,esc}=Lab;
  const section=document.createElement('section');section.className='plot panel';
  const palette=['#ff902c','#4dbcc1','#a38bea','#6095df','#d36582','#82bd70'];
  const colors=data.series.map((s,i)=>s.color||palette[i%palette.length]);
  section.innerHTML='<header><h3>'+esc(t(data.title))+'</h3><span><button data-do="ref">'+t('Referans al|Set reference')+'</button><button data-do="reset">↺</button><button data-do="csv">CSV</button><button data-do="png">PNG</button></span></header><div class="plotarea"><canvas></canvas><output hidden></output></div><div class="legend"></div>';
  parent.append(section);
  const canvas=section.querySelector('canvas'),ctx=canvas.getContext('2d'),tip=section.querySelector('output');
  const reset=section.querySelector('[data-do=reset]');reset.title=t('Yakınlaştırmayı sıfırla|Reset zoom');reset.setAttribute('aria-label',reset.title);
  data.series.forEach((s,i)=>{const label=document.createElement('span'),swatch=document.createElement('i');swatch.style.background=colors[i];label.append(swatch,document.createTextNode(t(s.name)));section.lastChild.append(label)});
  const format=v=>v===0?'0':Math.abs(v)<.001||Math.abs(v)>=1e6?v.toExponential(2):Number(v.toPrecision(5)).toString();
  if(!view.reference)view.reference=data.series;
  let xmin,xmax,W,H,referenceCurves=[];
  const left=76,top=16,bottom=44,right=25;
  const note=document.createElement('small');note.className='comparison-note';section.append(note);
  function prepare(){
    referenceCurves=view.reference.filter((s,i)=>!sameCurve(s,data.series[i]||{y:[]}));
    let xlo=Infinity,xhi=-Infinity,ylo=Infinity,yhi=-Infinity;
    for(const s of [...data.series,...referenceCurves]){
      const bar=s.type==='bar';
      for(let i=0;i<s.y.length;i++){
        const x=s.x?.[i]??i,y=s.y[i];if(!Number.isFinite(x)||!Number.isFinite(y))continue;
        const half=bar&&s.x?.length>1?Math.abs(s.x[1]-s.x[0])*.5:0;
        xlo=Math.min(xlo,x-half);xhi=Math.max(xhi,x+half);ylo=Math.min(ylo,y);yhi=Math.max(yhi,y);
      }
      if(bar){ylo=Math.min(ylo,0);yhi=Math.max(yhi,0)}
    }
    if(data.yDomain){ylo=Math.min(ylo,data.yDomain[0]);yhi=Math.max(yhi,data.yDomain[1])}
    view.xRange=Lab.chartRange(xlo,xhi,view.xRange,.12);view.yRange=Lab.chartRange(ylo,yhi,view.yRange);
    [view.left,view.right]=view.xRange;[view.ymin,view.ymax]=view.yRange;
    if(!view.zoom||view.zoom[1]<xlo||view.zoom[0]>xhi)view.zoom=null;
    [xmin,xmax]=view.zoom||view.xRange;
    note.textContent=referenceCurves.length?t('Kesikli çizgi / soluk işaretler: referans ölçüm. Renkli: güncel ölçüm.|Dashed line / faint markers: reference measurement. Colour: current measurement.'):'';
    note.hidden=!referenceCurves.length;
  }
  prepare();

  const px=x=>left+(x-xmin)/(xmax-xmin)*(W-left-right),py=y=>H-bottom-(y-view.ymin)/(view.ymax-view.ymin)*(H-bottom-top);
  function draw(){
    W=Math.max(180,canvas.clientWidth);H=canvas.clientHeight;const scale=Math.min(2,window.devicePixelRatio||1);canvas.width=W*scale;canvas.height=H*scale;ctx.setTransform(scale,0,0,scale,0,0);
    const css=getComputedStyle(document.body);ctx.fillStyle=css.getPropertyValue('--panel');ctx.fillRect(0,0,W,H);ctx.font='11px ui-monospace,monospace';
    function ticks(min,max,count){
      const target=(max-min)/count,power=10**Math.floor(Math.log10(target)),step=([1,2,2.5,5,10].find(v=>v*power>=target)||10)*power;
      const out=[];for(let j=Math.ceil(min/step);j<=Math.floor(max/step);j++)out.push(j*step);return out;
    }
    const xs=data.xCategories?data.xCategories.map((_,i)=>i):ticks(xmin,xmax,Math.max(2,Math.min(7,Math.floor((W-left-right)/70))));
    const ys=data.yCategories?data.yCategories.map((_,i)=>i):ticks(view.ymin,view.ymax,5);
    ctx.strokeStyle=css.getPropertyValue('--line');ctx.fillStyle=css.getPropertyValue('--muted');
    for(const x of xs){if(x<xmin||x>xmax)continue;ctx.beginPath();ctx.moveTo(px(x),top);ctx.lineTo(px(x),H-bottom);ctx.stroke();ctx.textAlign='center';ctx.fillText(data.xCategories?t(data.xCategories[x]):format(x),px(x),H-bottom+16,data.xCategories?Math.max(25,(W-left-right)/xs.length):70)}
    for(const y of ys){ctx.beginPath();ctx.moveTo(left,py(y));ctx.lineTo(W-right,py(y));ctx.stroke();ctx.textAlign='right';ctx.fillText(data.yCategories?t(data.yCategories[y]):format(y),left-7,py(y)+4)}
    ctx.textAlign='center';ctx.fillText(t(data.xlabel),(left+W-right)/2,H-5);ctx.save();ctx.translate(14,H/2);ctx.rotate(-Math.PI/2);ctx.fillText(t(data.ylabel),0,0);ctx.restore();ctx.save();ctx.beginPath();ctx.rect(left,top,W-left-right,H-bottom-top);ctx.clip();
    function trace(s,color,reference){
      const scatter=s.type==='scatter'||s.scatter||s.mode==='markers',bar=s.type==='bar';
      ctx.beginPath();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=reference?1.3:1.8;
      ctx.setLineDash(reference?[5,4]:[]);ctx.globalAlpha=reference?.62:1;
      let previous=false,lastY=0;
      for(let i=0;i<s.y.length;i++){
        const x=s.x?.[i]??i,y=s.y[i];if(!Number.isFinite(x)||!Number.isFinite(y)){previous=false;continue}
        const xx=px(x),yy=py(y);
        if(scatter||s.y.length===1){ctx.beginPath();ctx.arc(xx,yy,s.y.length===1?4.5:2,0,2*Math.PI);if(reference)ctx.stroke();else ctx.fill()}
        else if(bar){
          const bw=s.x?.length>1?Math.max(1,Math.abs(px(s.x[1])-px(s.x[0]))*.83):6;
          if(reference)ctx.strokeRect(xx-bw/2,yy,bw,py(0)-yy);else ctx.fillRect(xx-bw/2,yy,bw,py(0)-yy);
        }else{
          if(!previous)ctx.moveTo(xx,yy);else{if(s.type==='step')ctx.lineTo(xx,lastY);ctx.lineTo(xx,yy)}
          lastY=yy;previous=true;
        }
      }
      if(!scatter&&!bar&&s.y.length>1)ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
    }
    referenceCurves.forEach(s=>trace(s,css.getPropertyValue('--muted'),true));
    data.series.forEach((s,i)=>trace(s,colors[i],false));ctx.restore()}

  const ro=new ResizeObserver(draw);ro.observe(canvas);draw();
  canvas.onwheel=e=>{e.preventDefault();const u=Math.min(1,Math.max(0,(e.offsetX-left)/(W-left-right))),anchor=xmin+u*(xmax-xmin),width=view.right-view.left,range=Math.max(width/1000,Math.min(width,(xmax-xmin)*(e.deltaY>0?1.35:.75)));view.xmin=xmin=Math.max(view.left,Math.min(view.right-range,anchor-u*range));view.xmax=xmax=xmin+range;view.zoom=range>=width?null:[xmin,xmax];draw()};
  reset.onclick=()=>{view.zoom=null;[xmin,xmax]=view.xRange;draw()};
  section.querySelector('[data-do=ref]').onclick=()=>{view.reference=data.series;view.zoom=null;prepare();draw()};
  canvas.onpointermove=e=>{let nearest=null,dist=Infinity;for(const s of data.series)for(let j=0;j<s.y.length;j++){const x=s.x?.[j]??j,y=s.y[j];if(!Number.isFinite(x)||!Number.isFinite(y)||x<xmin||x>xmax)continue;const d=Math.hypot(px(x)-e.offsetX,py(y)-e.offsetY);if(d<dist){dist=d;nearest=[s.name,x,y]}}tip.hidden=!nearest;if(nearest)tip.textContent=t(nearest[0])+' · '+format(nearest[1])+', '+format(nearest[2])};canvas.onpointerleave=()=>tip.hidden=true;
  section.querySelector('[data-do=csv]').onclick=()=>{const rows=[['series',t(data.xlabel),t(data.ylabel)]];for(const s of data.series)s.y.forEach((y,j)=>rows.push([t(s.name),s.x?.[j]??j,y]));Lab.download('GNSS-LAB.csv',new Blob(['\ufeff'+rows.map(r=>r.map(Lab.csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))};
  section.querySelector('[data-do=png]').onclick=()=>canvas.toBlob(b=>b&&Lab.download('GNSS-LAB.png',b),'image/png');
  return ()=>ro.disconnect()
};

