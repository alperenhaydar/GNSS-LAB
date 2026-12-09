/* GNSS LAB · browser-local orbit mechanics and GP catalogue service */
(() => {
'use strict';
const {t,esc} = Lab;
const rad = Math.PI / 180, tau = 2 * Math.PI, hour = 3600000;
const mu = Lab.C.mu, earth = Lab.C.a / 1000;
const catalogUrl = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=gnss&FORMAT=csv';
const sources = [
  ['CelesTrak · GP data formats (T. S. Kelso, 2020–2026)', 'https://celestrak.org/NORAD/documentation/gp-data-formats.php'],
  ['Vallado et al. · Revisiting Spacetrack Report #3 (AIAA 2006-6753)', 'https://celestrak.org/publications/AIAA/2006-6753/'],
  ['CelesTrak · Usage policy', 'https://celestrak.org/usage-policy.php']
];
const skyColors = {GPS:'#ff9639',GLONASS:'#ed686c',Galileo:'#5ba7ff',BeiDou:'#5ac483',QZSS:'#b58cfa',NavIC:'#e9ca4a'};
const inputError = message => new Error(t(message));
const number = (x, n=2) => Number.isFinite(x) ? x.toFixed(n) : '—';
const iso = ms => new Date(ms).toISOString().slice(0,19).replace('T',' ')+' UTC';
const read = key => {try{return JSON.parse(localStorage.getItem('gnss-orbit-'+key));}catch{return null;}};
const write = (key,value) => {try{localStorage.setItem('gnss-orbit-'+key,JSON.stringify(value));}catch{/* storage may be unavailable in private mode */}};
const knownGlo = new Set(OrbitData.glonass.map(String));
function systemOf(row) {
  const name = String(row.OBJECT_NAME).toUpperCase();
  if (/^GPS\b/.test(name)) return 'GPS';
  if (knownGlo.has(String(row.NORAD_CAT_ID)) || /GLONASS|GLONASS-K/.test(name)) return 'GLONASS';
  if (/GALILEO|^GSAT\d/.test(name)) return 'Galileo';
  if (/BEIDOU|BDS-/.test(name)) return 'BeiDou';
  if (/QZSS|^QZS-/.test(name)) return 'QZSS';
  if (/NAVIC|IRNSS|^NVS-/.test(name)) return 'NavIC';
  return null;
}
// RFC 4180 subset with escaped quotes, quoted delimiters and CRLF.
function csvRows(source) {
  const rows = [], cells = [];
  let buf='', quoted=false;
  source = source.replace(/^\uFEFF/,'');
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(ch==='"') {
      if(quoted && source[i+1]==='"'){buf+='"';i++;}
      else quoted=!quoted;
    } else if(!quoted && ch===','){cells.push(buf.trim());buf='';}
    else if(!quoted && (ch==='\n'||ch==='\r')){
      if(ch==='\r'&&source[i+1]==='\n') i++;
      cells.push(buf.trim()); if(cells.some(Boolean)) rows.push(cells.splice(0)); else cells.length=0;
      buf='';
    } else buf+=ch;
  }
  if(quoted) throw inputError('CSV tırnakları eşleşmiyor.|Unmatched CSV quote.');
  cells.push(buf.trim()); if(cells.some(Boolean)) rows.push(cells);
  const keys=rows.shift()||[];
  return rows.map(r=>Object.fromEntries(keys.map((key,i)=>[key,r[i]])));
}
const numericFields = ['NORAD_CAT_ID','MEAN_MOTION','ECCENTRICITY','INCLINATION','RA_OF_ASC_NODE','ARG_OF_PERICENTER','MEAN_ANOMALY','BSTAR','MEAN_MOTION_DOT','MEAN_MOTION_DDOT'];
function parseCatalogue(source){
  const rows=/^\s*[\[{]/.test(source)?JSON.parse(source):csvRows(source);
  const records=[], ids=new Set(); let skipped=0;
  for(const raw of Array.isArray(rows)?rows:[rows]){
    if(!raw || typeof raw!=='object'){skipped++;continue;}
    const row={...raw};
    const sys=systemOf(row);
    if(!sys || !row.OBJECT_NAME || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z?$/.test(row.EPOCH)
      || numericFields.some(k=>row[k]===undefined || row[k]===null || String(row[k]).trim()==='' || !Number.isFinite(Number(row[k])))
      || (row.REF_FRAME && row.REF_FRAME!=='TEME') || (row.CENTER_NAME && row.CENTER_NAME!=='EARTH') || (row.TIME_SYSTEM && row.TIME_SYSTEM!=='UTC') || (row.MEAN_ELEMENT_THEORY && row.MEAN_ELEMENT_THEORY!=='SGP4')){skipped++;continue;}
    for(const k of numericFields) row[k]=Number(row[k]);
    const epoch=Date.parse(row.EPOCH.replace(/Z?$/,'Z'));
    if(!Number.isFinite(epoch)||!Number.isSafeInteger(row.NORAD_CAT_ID)||row.NORAD_CAT_ID<=0||row.MEAN_MOTION<=0||row.MEAN_MOTION>18||row.ECCENTRICITY<0||row.ECCENTRICITY>=1||row.INCLINATION<0||row.INCLINATION>180||ids.has(row.NORAD_CAT_ID)){skipped++;continue;}
    row.EPOCH=row.EPOCH.replace(/Z$/,''); // satellite.js 6 appends Z when parsing OMM.
    const satrec=satellite.json2satrec(row);
    const trial=satellite.propagate(satrec,new Date(epoch));
    if(!trial?.position || !Number.isFinite(trial.position.x)){skipped++;continue;}
    ids.add(row.NORAD_CAT_ID);
    records.push({row,sys,satrec,epoch,id:row.NORAD_CAT_ID,name:String(row.OBJECT_NAME),prn:String(row.OBJECT_NAME).match(/PRN\s*(\d+)/i)?.[1],svn:String(row.OBJECT_NAME).match(/SVN\s*(\d+)/i)?.[1]});
  }
  if(!records.length) throw inputError('Desteklenen sistemler için geçerli GP kaydı bulunamadı.|No valid GP records for supported constellations.');
  return {records,skipped};
}
function position(record,ms,observer){
  const date=new Date(ms), pv=satellite.propagate(record.satrec,date);
  if(!pv?.position || !pv.velocity) return null;
  const gmst=satellite.gstime(date), geo=satellite.eciToGeodetic(pv.position,gmst);
  const look=observer?satellite.ecfToLookAngles(observer,satellite.eciToEcf(pv.position,gmst)):null;
  const point=[geo.latitude/rad,geo.longitude/rad];
  if(!point.every(Number.isFinite)) return null;
  return {point,alt:geo.height,v:Math.hypot(pv.velocity.x,pv.velocity.y,pv.velocity.z),az:look?.azimuth/rad,el:look?.elevation/rad,range:look?.rangeSat};
}
function splitTrack(points) {
  const chunks=[]; let chunk=[];
  for(const pt of points){
    if(!pt || (chunk.length && Math.abs(chunk[chunk.length-1][1]-pt[1])>180)){
      if(chunk.length>1) chunks.push(chunk); chunk=[];
    }
    if(pt) chunk.push(pt);
  }
  if(chunk.length>1) chunks.push(chunk);
  return chunks;
}
function orbitPath(record,ms,direction){
  const halfPeriod=43200000/record.row.MEAN_MOTION;
  return splitTrack(Array.from({length:91},(_,k)=>position(record,ms+direction*halfPeriod*k/90)?.point));
}
const prefs=read('view')||{};
const mapState={center:Array.isArray(prefs.center)&&prefs.center.length===2&&prefs.center.every(Number.isFinite)?prefs.center:[22,10],zoom:Math.max(1,Math.min(12,Number(prefs.zoom)||2)),mode:prefs.mode==='3d'?'3d':'2d',systems:new Set(Array.isArray(prefs.systems)?prefs.systems:Object.keys(skyColors)),names:!!prefs.names,id:prefs.id||null,frozen:null,speed:1};
const globeView={lat:22,lon:10,scale:1};
function persistView(){const {center,zoom,mode,systems,names,id}=mapState;write('view',{center,zoom,mode,systems:[...systems],names,id});}
let sessionAttempt=0, currentCatalog=null, pendingDownload=null;
function initialData(){
  if(currentCatalog) return currentCatalog;
  let stored=read('catalog');
  if(stored && typeof stored.source==='string'){
    try{currentCatalog={...parseCatalogue(stored.source),source:stored.source,stamp:stored.stamp,origin:stored.origin};return currentCatalog;}catch{/* use packaged snapshot for incompatible cache */}
  }
  currentCatalog={...parseCatalogue(OrbitData.csv),source:OrbitData.csv,stamp:Date.parse(OrbitData.retrieved),origin:'snapshot'};
  return currentCatalog;
}
async function download(){
  if(pendingDownload) return pendingDownload;
  const last=Math.max(Number(read('attempt')||0),sessionAttempt);
  if(Date.now()-last<2*hour) throw inputError('İki saatlik istek aralığı henüz dolmadı. Mevcut katalog kullanılabilir.|The two-hour request interval is still active. The current catalogue remains available.');
  sessionAttempt=Date.now(); write('attempt',sessionAttempt);
  pendingDownload=(async()=>{
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),18000);
    try{
      const response=await fetch(catalogUrl,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok) throw new Error('HTTP '+response.status);
      const source=await response.text(), result=parseCatalogue(source);
      const meta={source,stamp:Date.now(),origin:'CelesTrak'};
      write('catalog',meta); currentCatalog={...meta,...result};return currentCatalog;
    } finally {clearTimeout(timeout);}
  })().finally(()=>{pendingDownload=null;});
  return pendingDownload;
}
function tracker(host){
  const s=mapState, label=(txt)=>esc(t(txt));
  let data=initialData(),alive=true, clockBase=s.frozen??Date.now(),clockWall=Date.now(), trackKey='', tracks=[],renderId=0;
  const now=()=>s.frozen!==null?s.frozen:clockBase+(Date.now()-clockWall)*s.speed;
  const action=(id,txt)=>'<button type="button" data-action="'+id+'">'+label(txt)+'</button>';
  const check=(id,txt,on)=>'<label><input type="checkbox" data-flag="'+id+'" '+(on?'checked':'')+'>'+label(txt)+'</label>';
  host.innerHTML='<div class="orb-tracker"><div class="orb-search"><label for="orb-search">'+label('Uydu ara|Satellite search')+'</label><input id="orb-search" type="search" autocomplete="off" placeholder="'+label('Ad, sistem, PRN veya NORAD kimliği|Name, system, PRN or NORAD ID')+'" role="combobox" aria-autocomplete="list" aria-controls="orb-results" aria-expanded="false"><div class="orb-results" id="orb-results" role="listbox"></div></div>'+
    '<div class="orb-mapwrap"><div class="orb-map" role="region" aria-label="'+label('Uydu konum haritası|Satellite position map')+'"></div><canvas class="orb-globe" aria-label="'+label('Döndürülebilir Dünya|Rotatable globe')+'"></canvas><div class="orb-floating">'+action('full','Tam ekran|Fullscreen')+action('two','2D')+action('three','3D')+'</div><div class="sat-popup" role="dialog" aria-label="'+label('Uydu özellikleri|Satellite properties')+'" hidden><button class="sat-close" data-action="dismiss" aria-label="'+label('Kapat|Close')+'">×</button><div data-details></div></div></div>'+
    '<div class="orb-controls orb-filters">'+Object.entries(skyColors).map(([k,c])=>'<label style="--sys:'+c+'"><input data-system="'+k+'" type="checkbox" '+(s.systems.has(k)?'checked':'')+'><i></i>'+k+'</label>').join('')+action('all','Tümü|Show all')+'</div>'+
    '<div class="orb-controls">'+check('names','Uydu adları|Satellite labels',s.names)+'</div>'+
    '<div class="orb-controls">'+action('pause','Duraklat|Pause')+action('now','Şimdi|Now')+'<label>UTC <input type="datetime-local" step="1" data-date></label><label>'+label('Hız|Speed')+' <select data-speed>'+[1,10,60,100].map(x=>'<option value="'+x+'">'+x+'×</option>').join('')+'</select></label><output data-utc></output></div>'+
    '<div class="orb-controls">'+action('refresh','CelesTrak güncelle|Refresh CelesTrak')+'<label>'+label('GP CSV / OMM JSON içe aktar|Import GP CSV / OMM JSON')+' <input type="file" accept=".csv,.json,text/csv,application/json" data-file></label></div><p data-status role="status"></p></div>';
  const q=sel=>host.querySelector(sel),qa=sel=>[...host.querySelectorAll(sel)];
  const status=msg=>{if(alive) q('[data-status]').textContent=msg;};
  const origin=()=>data.origin==='snapshot'?t('Paketlenmiş CelesTrak kataloğu|Packaged CelesTrak catalogue'):data.origin==='file'?t('İçe aktarılan dosya|Imported file'):t('CelesTrak önbelleği|CelesTrak cache');
  const report=()=>origin()+' · '+iso(data.stamp)+' · '+t('Kapsam dışı / geçersiz kayıtlar|Excluded or invalid records')+': '+data.skipped;
  status(report());
  const map=L.map(q('.orb-map'),{minZoom:1,maxZoom:12,inertia:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false,worldCopyJump:false}).setView(s.center,s.zoom);
  Lab.localMap(map);q('[data-speed]').value=String(s.speed);
  const bubble=q('.sat-popup'),wrap=q('.orb-mapwrap');let opened=false,anchor=null;
  function placeBubble(point){
   if(!opened||!point||point.x<0||point.y<0||point.x>wrap.clientWidth||point.y>wrap.clientHeight){bubble.hidden=true;return}
   bubble.hidden=false;
   const x=point.x+14+bubble.offsetWidth<=wrap.clientWidth?point.x+14:point.x-14-bubble.offsetWidth;
   bubble.style.left=Math.max(4,Math.min(wrap.clientWidth-bubble.offsetWidth-4,x))+'px';
   bubble.style.top=Math.max(4,Math.min(wrap.clientHeight-bubble.offsetHeight-4,point.y-bubble.offsetHeight*.5))+'px';
  }
  function place2D(){if(s.mode==='2d')placeBubble(anchor?map.latLngToContainerPoint(anchor):null)}
  map.on('move zoom resize',place2D);
  const globe=Lab.makeGlobe(q('.orb-globe'),globeView,id=>select(id,false),point=>{if(s.mode==='3d')placeBubble(point)});
  const dismissOnEscape=e=>{if(e.key==='Escape'){opened=false;bubble.hidden=true}};
  document.addEventListener('keydown',dismissOnEscape);
  function setMode(mode){s.mode=mode;q('.orb-map').hidden=mode!=='2d';q('.orb-globe').hidden=mode!=='3d';for(const [key,v] of [['two','2d'],['three','3d']])q('[data-action='+key+']').setAttribute('aria-pressed',String(mode===v));if(mode==='2d')map.invalidateSize({pan:false});persistView();}
  const points=L.layerGroup().addTo(map), paths=L.layerGroup().addTo(map), markers=new Map();
  const tooltipFor=rec=>esc(rec.name);
  const current=()=>data.records.find(r=>r.id===s.id);
  function setLabels(){
    for(const [id,m] of markers){
      const rec=data.records.find(r=>r.id===id);
      m.unbindTooltip();if(rec)m.bindTooltip(tooltipFor(rec),{permanent:s.names,direction:'top',className:'orb-name'});
    }
  }
  function select(id,fly=true){
    const rec=data.records.find(r=>r.id===id);if(!rec) return;
    s.id=id;opened=true;trackKey='';
    s.systems.add(rec.sys);qa('[data-system]').forEach(e=>e.checked=s.systems.has(e.dataset.system));
    const pos=position(rec,now());if(!pos) return;
    if(fly){if(s.mode==='3d')globe.focus(pos.point);else map.setView(pos.point,Math.max(3,map.getZoom()),{animate:false});}
    persistView();draw();
    q('#orb-search').value=rec.name; showSearch(false);
  }
  function popupContent(rec,pos,ms){
    const r=rec.row;
    const pairs=[['NORAD / COSPAR',rec.id+' / '+(r.OBJECT_ID||'—')],['PRN / SVN',(rec.prn||'—')+' / '+(rec.svn||'—')],['φ, λ (°)',pos.point.map(x=>number(x,3)).join(', ')],['h (km) / v (km/s)',number(pos.alt,1)+' / '+number(pos.v,3)],['i (°) / e',number(r.INCLINATION,3)+' / '+number(r.ECCENTRICITY,7)],['n (rev/d) / T (h)',number(r.MEAN_MOTION,6)+' / '+number(24/r.MEAN_MOTION,3)],['Ω / ω / M (°)',[r.RA_OF_ASC_NODE,r.ARG_OF_PERICENTER,r.MEAN_ANOMALY].map(x=>number(x,2)).join(' / ')],['Epoch',iso(rec.epoch)],['UTC',iso(ms)]];
    return '<div class="orb-pop"><strong>'+esc(rec.name)+'</strong><small>'+esc(rec.sys)+' · '+esc(origin())+'</small><dl>'+pairs.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(String(v))+'</dd>').join('')+'</dl>'+'</div>';
  }
  let index=-1, matches=[];
  function showSearch(open=true){
    const box=q('#orb-results'),input=q('#orb-search');
    const text=input.value.trim().toLowerCase();
    const tokens=text.split(/\s+/).filter(Boolean);
    matches=open&&text?data.records.filter(r=>{const key=[r.name,r.id,r.row.OBJECT_ID,r.sys,r.prn?'PRN '+Number(r.prn):'',r.svn?'SVN '+Number(r.svn):''].join(' ').toLowerCase();return tokens.every(tok=>key.includes(tok));}).slice(0,16):[];
    if(index>=matches.length) index=-1;
    box.innerHTML=matches.map((r,i)=>'<button id="orb-match-'+i+'" type="button" role="option" aria-selected="'+(i===index)+'" data-match="'+r.id+'">'+esc(r.name)+' <small>'+esc(r.sys)+' · '+r.id+'</small></button>').join('');
    if(open&&text&&!matches.length) box.textContent=t('Eşleşme yok.|No matches.');
    box.hidden=!(open&&text);input.setAttribute('aria-expanded',String(!box.hidden));
    if(index>=0){input.setAttribute('aria-activedescendant','orb-match-'+index);box.children[index]?.scrollIntoView({block:'nearest'});}else input.removeAttribute('aria-activedescendant');
  }
  q('#orb-search').oninput=()=>{index=-1;showSearch();};
  q('#orb-search').onkeydown=e=>{
    if(e.key==='Escape'){showSearch(false);return;}
    if(!matches.length) return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();index=(index+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length;showSearch();}
    if(e.key==='Enter'){e.preventDefault();select(matches[Math.max(0,index)].id);}
  };
  const hideSearch=e=>{if(!e.target.closest('.orb-search'))showSearch(false);};
  function draw(){
    if(!alive)return;
    const ms=now(), items=[], validIds=new Set();let selectedPosition=null;
    for(const rec of data.records){

      if(!s.systems.has(rec.sys))continue;
      const pos=position(rec,ms);if(!pos)continue;
      validIds.add(rec.id);
      items.push({point:pos.point,id:rec.id,name:rec.name,color:skyColors[rec.sys]});
      let m=markers.get(rec.id);
      if(!m){m=L.circleMarker(pos.point).addTo(points).bindTooltip(tooltipFor(rec),{permanent:s.names,direction:'top',className:'orb-name'});markers.set(rec.id,m);m.on('click',()=>select(rec.id,false));}
      const selected=rec.id===s.id;
      m.setLatLng(pos.point).setRadius(selected?8:4);
      m.setStyle({color:selected?'#ff7900':'#213039',weight:selected?3:1,fillColor:selected?'#fff1d9':skyColors[rec.sys],opacity:1,fillOpacity:selected?1:.9});
      if(selected)selectedPosition=pos;
    }
    for(const [id,m] of markers){if(!validIds.has(id)){points.removeLayer(m);markers.delete(id);}}
    const rec=current();
    anchor=selectedPosition?.point||null;
    if(opened&&selectedPosition)q('[data-details]').innerHTML=popupContent(rec,selectedPosition,ms);
    if(!anchor)bubble.hidden=true;else place2D();
    const key=selectedPosition?rec.id+':'+Math.floor(ms/60000):'';
    if(key!==trackKey){paths.clearLayers();tracks=[];trackKey=key;
      if(selectedPosition)for(const direction of [-1,1])for(const line of orbitPath(rec,ms,direction)){
        tracks.push({line,future:direction>0});
        L.polyline(line,{color:direction>0?'#ff9639':document.body.classList.contains('light')?'#344854':'#e3e7ec',weight:2,dashArray:direction>0?'5 5':null,interactive:false}).addTo(paths);
      }
    }
    if(s.mode==='3d')globe.update(items,tracks,s.id,s.names);
    q('[data-utc]').textContent=iso(ms);
    if(document.activeElement!==q('[data-date]'))q('[data-date]').value=new Date(ms).toISOString().slice(0,19);
    q('[data-action=pause]').textContent=t(s.frozen!==null?'Sürdür|Resume':'Duraklat|Pause');
  }
  function replaceData(result){
    if(!alive)return;
    data=result;points.clearLayers();markers.clear();paths.clearLayers();trackKey='';
    if(!current())s.id=null;
    draw();status(report());
  }
  const clicks=async e=>{
    const match=e.target.closest('[data-match]');if(match){select(Number(match.dataset.match));return;}
    const a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;
    if(a==='dismiss'){opened=false;bubble.hidden=true;return;}
    if(a==='all'){s.systems=new Set(Object.keys(skyColors));qa('[data-system]').forEach(x=>x.checked=true);persistView();}
    if(a==='full'){const el=q('.orb-tracker');try{if(document.fullscreenElement)await document.exitFullscreen();else await el.requestFullscreen();}catch{status(t('Tam ekran kullanılamıyor.|Fullscreen unavailable.'));}map.invalidateSize();}
    if(a==='two'||a==='three')setMode(a==='two'?'2d':'3d');
    if(a==='now'){clockBase=Date.now();clockWall=Date.now();s.frozen=null;s.speed=1;q('[data-speed]').value='1';}
    if(a==='pause'){if(s.frozen===null)s.frozen=now();else {clockBase=s.frozen;clockWall=Date.now();s.frozen=null;}}
    if(a==='refresh'){status(t('CelesTrak verileri alınıyor…|Fetching CelesTrak data…'));try{replaceData(await download());}catch(err){status(t('Güncelleme tamamlanamadı. Önbellek veya dosya kullanılabilir.|Update unavailable. Cached data or a local file can be used.')+' '+err.message+' · '+report());}}
    draw();
  };
  host.addEventListener('click',clicks);document.addEventListener('click',hideSearch);
  q('[data-file]').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      if(file.size>2000000)throw inputError('Dosya 2 MB sınırını aşıyor.|File exceeds the 2 MB limit.');
      const source=await file.text(),result=parseCatalogue(source),meta={source,stamp:Date.now(),origin:'file'};if(!alive)return;
      write('catalog',meta);currentCatalog={...meta,...result};replaceData(currentCatalog);
    }catch(err){status(t('Dosya okunamadı.|Could not import file.')+' '+err.message);}
  };
  qa('[data-system]').forEach(input=>input.onchange=()=>{
    if(input.checked)s.systems.add(input.dataset.system);else s.systems.delete(input.dataset.system);persistView();draw();
  });
  qa('[data-flag]').forEach(input=>input.onchange=()=>{s[input.dataset.flag]=input.checked;if(input.dataset.flag==='names')setLabels();persistView();draw();});
  q('[data-speed]').onchange=e=>{clockBase=now();clockWall=Date.now();s.speed=Number(e.target.value);draw();};
  q('[data-date]').onchange=e=>{const ms=Date.parse(e.target.value+'Z');if(!Number.isFinite(ms))return;s.frozen=ms;draw();};
  map.on('moveend',()=>{const c=map.getCenter();s.center=[c.lat,c.lng];s.zoom=map.getZoom();persistView();});
  const resize=new ResizeObserver(()=>{if(alive){if(s.mode==='2d')map.invalidateSize({pan:false});else globe.resize()}});resize.observe(q('.orb-mapwrap'));
  setMode(s.mode);
  draw();const timer=setInterval(draw,1000);renderId=requestAnimationFrame(()=>{if(s.mode==='2d')map.invalidateSize({pan:false});});
  // Fetch only when explicitly requested. A packaged real catalogue is usable on first open.
  return ()=>{alive=false;clearInterval(timer);cancelAnimationFrame(renderId);resize.disconnect();globe.close();document.removeEventListener('keydown',dismissOnEscape);document.removeEventListener('click',hideSearch);host.removeEventListener('click',clicks);map.remove();};
}
Lab.register(19,{
  fields:[],
  sources:[...sources,['Natural Earth · 1:110m countries (public domain)','https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/']],
  custom:tracker
});
Lab.orbit={parseCatalogue,position,splitTrack,systemOf};
})();


