'use strict';
(() => {
let indexLoad;
function loadCities(){
 if(Lab.cityIndex)return Promise.resolve(Lab.cityIndex);
 if(!indexLoad)indexLoad=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='data/cities.js';script.onload=()=>resolve(Lab.cityIndex);script.onerror=()=>{indexLoad=null;script.remove();reject(Error('City catalogue'))};document.head.append(script)});
 return indexLoad;
}
function contains(ring,lat,lon){
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [x,y]=ring[i],[a,b]=ring[j];
  if((y>lat)!==(b>lat)&&lon<(a-x)*(lat-y)/(b-y)+x)inside=!inside;
 }return inside;
}
function countryAt(lat,lon){
 for(const f of OrbitData.world.features){
  const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  if(polys.some(([outer,...holes])=>contains(outer,lat,lon)&&!holes.some(h=>contains(h,lat,lon))))return f.properties.name;
 }return '';
}
const aliases={'Turkey':'TR','Russia':'RU','United States of America':'US','South Korea':'KR','North Korea':'KP','Iran':'IR','Vietnam':'VN','Taiwan':'TW','Syria':'SY','Czechia':'CZ','United Republic of Tanzania':'TZ','Democratic Republic of the Congo':'CD','Republic of the Congo':'CG','Laos':'LA'};
function placeAt(cities,lat,lon){
 const country=countryAt(lat,lon),en=new Intl.DisplayNames(['en'],{type:'region'}),local=new Intl.DisplayNames([Lab.lang],{type:'region'});
 const codes=new Set(cities.map(r=>r[1])),code=aliases[country]||Array.from(codes).find(c=>en.of(c)===country);
 let best=null,min=Infinity;const rad=Math.PI/180,cos=Math.cos(lat*rad);
 for(const row of cities){if(code&&row[1]!==code)continue;
  const d=Math.sin((row[2]-lat)*rad/2)**2+cos*Math.cos(row[2]*rad)*Math.sin((row[3]-lon)*rad/2)**2;
  if(d<min){min=d;best=row}
 }
 const km=12742*Math.asin(Math.sqrt(Math.min(1,min)));
 if(best&&km<=75)return {name:best[0]+', '+(code?local.of(code):country||local.of(best[1])),km};
 return {name:code?local.of(code):country,km:null};
}
Lab.homeLocation=function(host){
 const {t,icon}=Lab;let active=true,requested=false;
 host.innerHTML='<div class="loc-copy"><h2>'+t('Şu anki konumunuz|Your current location')+'</h2><strong data-place></strong><p role="status"></p><button type="button">'+icon('target',15)+t('Konumumu göster|Show my location')+'</button></div><div class="loc-map" aria-label="'+t('Konum haritası|Location map')+'"></div>';
 const map=L.map(host.querySelector('.loc-map'),{zoomControl:false,attributionControl:true,scrollWheelZoom:false,dragging:false,doubleClickZoom:false,touchZoom:false,boxZoom:false,keyboard:false,zoomAnimation:false}).setView([18,10],1);
 map.attributionControl.setPrefix(false);Lab.localMap(map);
 const status=host.querySelector('[role=status]'),button=host.querySelector('button'),place=host.querySelector('[data-place]');let pin=null;
 status.textContent=t('Haritada görmek için konum erişimine izin verin.|Allow location access to see your position on the map.');
 async function locate(){
  if(requested||!active)return;
  if(!navigator.geolocation){status.textContent=t('Konum erişimi bu tarayıcıda kullanılamıyor.|Location access is unavailable in this browser.');return}
  requested=true;button.disabled=true;status.textContent=t('Konumunuz alınıyor…|Locating you…');
  navigator.geolocation.getCurrentPosition(async pos=>{
   if(!active)return;
   const {latitude:lat,longitude:lon,accuracy}=pos.coords;
   map.setView([lat,lon],5,{animate:false});
   if(pin)pin.remove();pin=L.circleMarker([lat,lon],{radius:7,color:'#fff',weight:3,fillColor:'#ff7900',fillOpacity:1}).addTo(map);
   status.textContent=lat.toFixed(4)+'°, '+lon.toFixed(4)+'° · ±'+Math.ceil(accuracy)+' m';
   try{const result=placeAt(await loadCities(),lat,lon);if(!active)return;
    place.textContent=result.name||t('Yerleşim yeri bulunamadı|No nearby place found');
    if(result.km!==null)status.textContent=t('Yaklaşık şehir konumu|Approximate city location')+' · '+status.textContent;
   }catch{if(active)place.textContent=t('Şehir adı alınamadı|City name unavailable')}
   if(active){button.disabled=false;requested=false}
  },err=>{if(!active)return;requested=false;button.disabled=false;
   status.textContent=t(err.code===1?'Konum izni kapalı. Tarayıcının site izinlerinden açabilirsiniz.|Location permission is off. You can enable it in your browser’s site settings.':err.code===3?'Konum isteği zaman aşımına uğradı. Yeniden deneyebilirsiniz.|Location request timed out. You can try again.':'Cihaz konumu alınamadı. Yeniden deneyebilirsiniz.|Device location is unavailable. You can try again.');
  },{enableHighAccuracy:false,maximumAge:60000,timeout:12000});
 }
 button.onclick=locate;navigator.permissions?.query({name:'geolocation'}).then(p=>{if(p.state==='granted'&&active)locate()}).catch(()=>{});
 return ()=>{active=false;map.remove()};
};
})();

