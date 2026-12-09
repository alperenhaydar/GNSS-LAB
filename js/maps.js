'use strict';
Lab.localMap=function(map){
 const light=document.body.classList.contains('light');
 map.getContainer().style.background=light?'#dce8ed':'#16242d';
 return L.geoJSON(OrbitData.world,{interactive:false,style:{color:light?'#96a7ac':'#718797',weight:.7,fillColor:light?'#f3efe5':'#354d5b',fillOpacity:1},attribution:'<a href="https://www.naturalearthdata.com/">Natural Earth</a>'}).addTo(map);
};
// An orthographic projection of the ground points on the globe. The same
// geographic coordinates feed both views, including past and future tracks.
Lab.makeGlobe=function(canvas,view,choose,onProject){
 const ctx=canvas.getContext('2d'),light=document.body.classList.contains('light'),rad=Math.PI/180;
 const tex=document.createElement('canvas');tex.width=1024;tex.height=512;const paint=tex.getContext('2d');
 paint.fillStyle=light?'#dce8ed':'#1d394b';paint.fillRect(0,0,1024,512);paint.lineWidth=.7;paint.strokeStyle=light?'#9aaeb2':'#7b929b';paint.fillStyle=light?'#eeeee0':'#48616a';
 for(const f of OrbitData.world.features){const polygons=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;for(const poly of polygons){paint.beginPath();for(const ring of poly){ring.forEach(([x,y],i)=>paint[i?'lineTo':'moveTo']((x+180)*1024/360,(90-y)*512/180));paint.closePath()}paint.fill('evenodd');paint.stroke()}}
 const pixels=paint.getImageData(0,0,1024,512).data, surface=document.createElement('canvas');
 let key='',points=[],lines=[],selected=null,labels=false,hit=[],drag=null,frame=0;
 function draw(){
  if(!canvas.clientWidth||!canvas.clientHeight)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  const R=Math.min(w,h)*.44*view.scale, lat=view.lat*rad,lon=view.lon*rad, A=Math.cos(lat),B=Math.sin(lat);
  const size=Math.min(drag?220:620,Math.max(160,Math.ceil(R*2))),next=[size,lat,lon].join('/');
  if(next!==key){key=next;surface.width=surface.height=size;const sc=surface.getContext('2d'),im=sc.createImageData(size,size);
   for(let j=0;j<size;j++)for(let i=0;i<size;i++){const x=(i+.5)*2/size-1,y=1-(j+.5)*2/size,z2=1-x*x-y*y;if(z2<0)continue;const z=Math.sqrt(z2),phi=Math.asin(Math.min(1,Math.max(-1,B*z+A*y))),lambda=lon+Math.atan2(x,A*z-B*y),u=((Math.floor((lambda/Math.PI/2+.5)*1024)%1024)+1024)%1024,v=Math.min(511,Math.floor((.5-phi/Math.PI)*512)),src=(v*1024+u)*4,dst=(j*size+i)*4,shade=.78+.22*z;for(let k=0;k<3;k++)im.data[dst+k]=pixels[src+k]*shade;im.data[dst+3]=255}sc.putImageData(im,0,0)}
  ctx.drawImage(surface,w/2-R,h/2-R,2*R,2*R);
  function project([phi,lambda]){const a=phi*rad,b=lambda*rad-lon,c=Math.cos(a),s=Math.sin(a),d=c*Math.cos(b);return [w/2+R*c*Math.sin(b),h/2-R*(A*s-B*d),B*s+A*d]}
  for(const {line,future} of lines){ctx.beginPath();let visible=false;for(const p of line){const [x,y,z]=project(p);if(z>=0){ctx[visible?'lineTo':'moveTo'](x,y)}visible=z>=0}ctx.lineWidth=2;ctx.strokeStyle=future?'#ff912d':light?'#344854':'#f0f0df';ctx.setLineDash(future?[5,4]:[]);ctx.stroke()}
  ctx.setLineDash([]);hit=[];ctx.font='12px Segoe UI, sans-serif';
  for(const item of points){const [x,y,z]=project(item.point);if(z<0)continue;const active=item.id===selected;ctx.beginPath();ctx.arc(x,y,active?7:4,0,Math.PI*2);ctx.fillStyle=active?'#fff2da':item.color;ctx.fill();ctx.strokeStyle=active?'#ff7900':'#37424a';ctx.lineWidth=active?3:1;ctx.stroke();if(labels||active){ctx.fillStyle=light?'#172028':'#fff';ctx.fillText(item.name,x+8,y-5)}hit.push({x,y,id:item.id})}
  onProject(hit.find(p=>p.id===selected));
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,lat:view.lat,lon:view.lon,moved:false}};
 canvas.onpointermove=e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>3)drag.moved=true;if(!drag.moved)return;const f=100/(Math.min(canvas.clientWidth,canvas.clientHeight)*.44*view.scale);view.lon=(drag.lon-dx*f)%360;view.lat=Math.max(-89,Math.min(89,drag.lat+dy*f));schedule()};
 canvas.onpointerup=e=>{if(!drag)return;const moved=drag.moved;drag=null;if(!moved){const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;const pick=hit.map(p=>[Math.hypot(p.x-x,p.y-y),p.id]).sort((a,b)=>a[0]-b[0])[0];if(pick&&pick[0]<=10)choose(pick[1])}schedule()};
 canvas.onpointercancel=()=>{drag=null;schedule()};canvas.onwheel=e=>{e.preventDefault();view.scale=Math.min(4,Math.max(.6,view.scale*Math.exp(-Math.sign(e.deltaY)*.12)));schedule()};
 return {update(items,tracks,id,names){points=items;lines=tracks;selected=id;labels=names;schedule()},focus(point){[view.lat,view.lon]=point;schedule()},resize:schedule,close(){cancelAnimationFrame(frame)}};
};

