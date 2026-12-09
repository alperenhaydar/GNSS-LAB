'use strict';
(() => {
const {t,esc,icon,catalog:book,categories:groups}=Lab;
const $=s=>document.querySelector(s),main=$('#main'),dialog=$('#dialog'),states={},frames={},speeds={};
let current=0,cleanup=null,plots=[],timer=0,query='',pending=null,rerun=null;
document.body.classList.toggle('light',Lab.get('theme','dark')==='light');
document.body.classList.toggle('navclosed',Lab.get('navclosed',innerWidth<=900));
const safeUrl=url=>/^https?:\/\//i.test(url)?esc(url):'#';
function openDialog(title,html){dialog.querySelector('div').innerHTML='<h2>'+esc(title)+'</h2>'+html;if(!dialog.open)dialog.showModal()}
dialog.querySelector('button').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
const iconButton=(id,name,label,cls='')=>'<button id="'+id+'" class="iconbtn '+cls+'" title="'+esc(t(label))+'" aria-label="'+esc(t(label))+'">'+icon(name,18)+'</button>';
function header(){
 document.documentElement.lang=Lab.lang;
 $('#top').innerHTML=iconButton('menu','menu','Araç menüsü|Tool menu')+'<a href="#home" class="brand"><img src="assets/brand.svg" alt=""><span>GNSS <em>LAB</em></span></a><div class="topright">'+iconButton('home','home','Ana sayfa|Home','top-home')+iconButton('find','search','Araç ara|Search tools')+'<div class="language">'+['tr','en'].map(l=>'<button data-lang="'+l+'" class="'+(l===Lab.lang?'active':'')+'">'+l.toUpperCase()+'</button>').join('')+'</div>'+iconButton('theme',document.body.classList.contains('light')?'moon':'sun','Temayı değiştir|Switch theme')+iconButton('about','info','Proje hakkında|About the project')+'</div>';
 $('#menu').onclick=toggleNav;$('#home').onclick=()=>location.hash='home';$('#find').onclick=focusSearch;$('#theme').onclick=()=>{Lab.save('theme',document.body.classList.toggle('light')?'light':'dark');render()};$('#about').onclick=()=>openDialog('GNSS LAB','<p>'+esc(t('GNSS sinyal üretimi, uydu geometrisi ve konum hesaplamaları için tarayıcıda çalışan 21 mühendislik aracı. Her laboratuvarda modele ait denklemler ve teknik kaynaklar yer alır.|Twenty-one browser-based engineering tools for GNSS signal generation, satellite geometry and positioning. Each laboratory includes model equations and technical references.'))+'</p>');
 for(const b of document.querySelectorAll('[data-lang]'))b.onclick=()=>{Lab.lang=b.dataset.lang;Lab.save('lang',Lab.lang);render()};
 $('#menu').setAttribute('aria-expanded',String(!document.body.classList.contains('navclosed')));
 $('#footer').innerHTML='<div><b>GNSS LAB</b> · GNSS Engineering, Simulation &amp; Satellite Tracking Platform</div><div>Developed by <b>ALPEREN HAYDAR IŞIK</b></div>';
}
function toggleNav(){Lab.save('navclosed',document.body.classList.toggle('navclosed'));$('#menu').setAttribute('aria-expanded',String(!document.body.classList.contains('navclosed')));window.dispatchEvent(new Event('resize'))}
$('#shade').onclick=toggleNav;
function nav(){const nav=$('#nav'),scroll=nav.scrollTop;nav.innerHTML='<a class="nav-home '+(!current?'active':'')+'" href="#home">'+icon('grid',17)+t('Araç kütüphanesi|Tool library')+'</a><div class="navsep"></div>'+groups.map((g,k)=>'<div class="navgroup">'+t(g)+'</div>'+book.map(([slug,group,name,d,i],idx)=>group===k?'<a class="navlink '+(current===idx+1?'active':'')+'" href="#'+slug+'">'+icon(i,15)+esc(t(name))+'</a>':'').join('')).join('');nav.scrollTop=scroll;nav.onclick=e=>{if(innerWidth<=900&&e.target.closest('a')&&!document.body.classList.contains('navclosed'))toggleNav()}}
function focusSearch(){if(current)location.hash='home';setTimeout(()=>$('#search')?.focus(),30)}
document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();focusSearch()}});
function home(){
 main.innerHTML='<section class="hero home-intro"><div class="hero-copy"><h1>GNSS <em>LAB</em></h1><h2>'+t('GNSS Mühendisliği, Simülasyon ve Uydu Takip Platformu|GNSS Engineering, Simulation & Satellite Tracking Platform')+'</h2><p>'+t('Sinyal üretimini, konum çözümünü ve gerçek uydu yörüngelerini etkileşimli mühendislik araçlarıyla inceleyin.|Explore signal generation, positioning algorithms and real satellite orbits through interactive engineering tools.')+'</p></div></section><div class="hero-actions feature-pair"><a href="#live-tracking" class="feature-live"><img src="assets/globe.svg" alt=""><strong>'+t('Canlı Uydu Takibi|Live Satellite Tracking')+'</strong></a><a href="#elektronik-harp" class="feature-ew"><svg viewBox="0 0 320 130" aria-hidden="true"><g fill="none" stroke="#967551" opacity=".55"><path d="M7 84q48-130 103-20m-80 32q40-92 73-29m104 13q47-95 108-25m-99 36q46-63 85-28"/></g><g transform="translate(162 62) scale(1.05)">'+Lab.receiverVisual.device('helix',true)+'</g></svg><strong>'+t('Elektronik Harp Simülatörü|Electronic Warfare Simulator')+'</strong></a></div><section class="loc-card"></section><section><div class="catalog-head"><div><h2>'+t('Araç kütüphanesi|Tool library')+'</h2><p class="library-meta" id="match"></p></div><label class="searchbox">'+icon('search',17)+'<input id="search" type="search" aria-label="'+t('Araç ara|Search tools')+'" placeholder="'+t('Araç veya kavram ara…|Search tools or keywords…')+'"><kbd>/</kbd></label></div><div id="cards"></div></section>';
 cleanup=Lab.homeLocation($('.loc-card'));
 const input=$('#search');input.value=query;input.oninput=()=>{query=input.value;cards()};cards()
}
const fold=s=>s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i');
function cards(){let count=0,groupCount=0;const html=groups.map((group,g)=>{const matches=book.filter(row=>row[1]===g&&fold(row.join(' ')+' '+group).includes(fold(query.trim())));count+=matches.length;if(!matches.length)return '';groupCount++;return '<div class="group-head"><h3>'+esc(t(group))+'</h3><span class="count">'+String(matches.length).padStart(2,'0')+'</span></div><div class="cards">'+matches.map(([slug,g,name,desc,ico])=>'<a class="card" href="#'+slug+'"><span class="tool-icon">'+icon(ico)+'</span><span><strong>'+esc(t(name))+'</strong><small>'+esc(t(desc))+'</small></span><span class="chevron">'+icon('chev',13)+'</span></a>').join('')+'</div>'}).join('');
 $('#cards').innerHTML=html||'<p>'+t('Eşleşen araç bulunamadı.|No matching tools.')+'</p>';$('#match').textContent=count+' '+t('araç|tools')+'  /  '+groupCount+' '+t('kategori|categories')}
function state(id){if(!states[id]){states[id]={};const saved=Lab.get('p'+id,{});for(const f of Lab.modules[id]?.fields||[])states[id][f.key]=saved[f.key]??f.value}return states[id]}
Lab.go=(id,values={})=>{if(!book[id-1])return;Object.assign(state(id),values);Lab.save('p'+id,state(id));pending={id,keys:Object.keys(values)};if(current===id)render();else location.hash=book[id-1][0]};
function field(f,p){const val=p[f.key],key=esc(f.key),name='name="'+key+'"',type=f.type||'number';let input;
 if(f.options)input='<select '+name+'>'+f.options.map(o=>{const [v,l]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(v)+'" '+(String(val)===String(v)?'selected':'')+'>'+esc(t(l))+'</option>'}).join('')+'</select>';
 else if(type==='textarea')input='<textarea '+name+'>'+esc(val)+'</textarea>';
 else if(type==='checkbox')input='<input '+name+' type="checkbox" '+(val?'checked':'')+'>';
 else{const attrs=['min','max','step'].filter(a=>f[a]!=null).map(a=>a+'="'+esc(f[a])+'"').join(' ');input='<input type="'+esc(type)+'" '+name+' value="'+esc(val)+'" '+attrs+'>';if(type==='number'){
  const stepButton=(sign,label)=>'<button type="button" data-nudge="'+sign+'" aria-label="'+esc(t(label)+' · '+t(f.label))+'">'+(sign>0?'+':'−')+'</button>';
  input='<div class="stepper">'+input+stepButton(-1,'Azalt|Decrease')+stepButton(1,'Artır|Increase')+'</div>';
 }if(type==='number'&&f.min!=null&&f.max!=null&&f.step!=='any'&&(f.max-f.min)<=1e6)input+='<input aria-label="'+esc(t(f.label))+'" data-slider="'+key+'" type="range" '+attrs+' value="'+esc(val)+'">'}
 const id='param-'+key; input=input.replace(name,name+' id="'+id+'"');return '<div class="field"><label for="'+id+'">'+esc(t(f.label))+'</label>'+input+'</div>'
}
function clearPlots(){for(const fn of plots)fn();plots=[]}
function stop(){clearInterval(timer);timer=0}
function clear(){stop();clearPlots();if(typeof cleanup==='function')cleanup();cleanup=null;rerun=null}
function referenceBlock(m){return '<section class="knowledge">'+(m.theory?'<h3>'+t('Teorik bilgiler|Theory')+'</h3><p>'+esc(t(m.theory))+'</p>':'')+'<h3>'+t('Teknik kaynaklar|Technical references')+'</h3>'+(m.sources||[]).map(([title,url])=>'<a class="source" href="'+safeUrl(url)+'" target="_blank" rel="noopener noreferrer">'+esc(t(title))+' ↗</a>').join('')+'</section>'}
function formula(m,p,id){return '<section class="knowledge"><h3>'+t('Matematiksel model|Mathematical model')+'</h3><div class="formula">'+Lab.inlineFormula(m,id)+'</div></section>'}
function tool(id){
 const m=Lab.modules[id],[slug,g,name,desc]=book[id-1],p=state(id);frames[id]??=0;
 main.innerHTML='<div class="toolhead"><div class="crumb"><a href="#home">'+t('Araç kütüphanesi|Tool library')+'</a>'+icon('chev',12)+esc(t(groups[g]))+'</div><h1>'+esc(t(name))+'</h1><p>'+esc(t(desc))+'</p></div><div id="workspace"></div>';
 if(!m){$('#workspace').textContent=t('Araç dosyası yüklenemedi.|Tool file could not be loaded.');return}
 const ws=$('#workspace');
 const scales=Lab.chartScales[id]??=[];
 if(m.custom){ws.innerHTML='<div id="custom"></div>'+referenceBlock(m);cleanup=m.custom($('#custom'),p);return}
 const fields=m.fields||[],animated=m.animated??[1,2,3,7,8,10,11].includes(id);
 const fieldPanel=(other,title)=>{const list=fields.filter(f=>!!f.other===other);return list.length?'<section class="panel"><h3>'+t(title)+'</h3><div class="'+(other?'otherfields':'mainfields')+'">'+list.map(f=>field(f,p)).join('')+'</div></section>':''};
 ws.innerHTML=(pending?.id===id?'<p class="transfernote">'+t('Aktarılan parametreler|Transferred parameters')+' · '+esc(pending.keys.map(k=>t(fields.find(f=>f.key===k)?.label||k)).join(', '))+'</p>':'')+'<div class="workbench"><div class="settings">'+fieldPanel(false,'Ana ayarlar|Main settings')+fieldPanel(true,'Diğer ayarlar|Other settings')+(m.actionLabels?'<div class="panel ew-actions">'+Object.entries(m.actionLabels).map(([k,l])=>'<button data-ew="'+k+'">'+t(l)+'</button>').join('')+'</div>':'')+'<div class="panel controls">'+(animated?'<button id="play" class="primary"></button><button id="step">'+t('Adım|Step')+'</button><button id="reset">'+t('Sıfırla|Reset')+'</button>'+(m.fixedSpeed?'<span>'+m.fixedSpeed+'×</span>':'<select id="speed" aria-label="'+t('Simülasyon hızı|Simulation speed')+'">'+[.5,1,2,5].map(v=>'<option '+(v===(speeds[id]||1)?'selected':'')+'>'+v+'×</option>').join('')+'</select>'):'')+'<button id="defaults">'+t('Varsayılan ayarlar|Default settings')+'</button></div></div><div id="results" class="results" aria-live="off"></div></div>'+formula(m,p,id)+referenceBlock(m);
 function sync(){
  const form=ws.querySelector('.settings');for(const f of fields){const el=form.querySelector('[name="'+CSS.escape(f.key)+'"]');if(!el)continue;
   if(el.type==='number'){const n=el.valueAsNumber;if(!Number.isFinite(n)||n<f.min||n>f.max||(Number.isInteger(f.step)&&f.step>=1&&!Number.isInteger(n)))throw Error(t(f.label)+' · '+t('Geçerli bir sayı girin|Enter a valid number')+' ('+f.min+' … '+f.max+')');p[f.key]=n}
   else p[f.key]=el.type==='checkbox'?el.checked:el.value;
  }Lab.save('p'+id,p)
 }
 function refresh(){clearPlots();const out=$('#results');try{sync();const r=m.calc(p,frames[id]);if(r.activeActions){for(const b of ws.querySelectorAll('[data-ew]')){const active=r.activeActions.includes(b.dataset.ew);b.disabled=active;b.setAttribute('aria-pressed',String(active))}}out.innerHTML=(r.lead||'')+'<div class="metrics">'+(r.metrics||[]).map(([label,val,unit])=>'<div class="metric"><small>'+esc(t(label))+'</small><strong>'+esc(t(val))+'</strong> <span>'+esc(t(unit))+'</span></div>').join('')+'</div><div class="extra panel">'+(r.html||'')+'</div><div class="plots"></div><div class="transfer"></div>';
 for(const [i,plot] of (r.plots||[]).entries())plots.push(Lab.plot(out.querySelector('.plots'),plot,scales[i]??={}));if(r.transfer){const transfer=r.transfer;const b=document.createElement('button');b.textContent=t(book[transfer.id-1][2])+' · '+t('Verileri aktar|Transfer data');b.onclick=()=>Lab.go(transfer.id,transfer.params);out.querySelector('.transfer').append(b)}
 if(m.mount)m.mount(out,p,refresh);
 }catch(error){stop();playLabel();out.innerHTML='<p role="alert" class="error">'+esc(error.message)+'</p>'}}
 rerun=refresh;
 ws.querySelector('.settings').addEventListener('click',e=>{
  const b=e.target.closest('[data-nudge]');if(!b)return;
  const input=b.parentElement.querySelector('input'),dir=Number(b.dataset.nudge);
  if(input.step==='any'){
   const val=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:0;
   const delta=val!==0&&Math.abs(val)<1?10**Math.floor(Math.log10(Math.abs(val))):1;
   input.value=String(Math.min(input.max===''?Infinity:Number(input.max),Math.max(input.min===''?-Infinity:Number(input.min),Number((val+dir*delta).toPrecision(15)))));
  }else if(dir>0)input.stepUp();else input.stepDown();
  input.dispatchEvent(new Event('input',{bubbles:true}));
 });
 ws.querySelector('.settings').addEventListener('input',e=>{const el=e.target;if(el.matches('[data-slider]'))ws.querySelector('[name="'+CSS.escape(el.dataset.slider)+'"]').value=el.value;else if(el.name){const slider=ws.querySelector('[data-slider="'+CSS.escape(el.name)+'"]');if(slider)slider.value=el.value}if(el.name||el.dataset.slider)refresh()});
 $('#defaults').onclick=()=>{m.resetRun?.();delete Lab.chartScales[id];delete states[id];Lab.save('p'+id,{});frames[id]=0;pending=null;render()};
 function playLabel(){if($('#play'))$('#play').textContent=timer?t('Duraklat|Pause'):frames[id]?t('Sürdür|Resume'):t('Başlat|Start')}
 if(animated){const tick=()=>{frames[id]++;refresh()};$('#step').onclick=()=>{stop();tick();playLabel()};$('#reset').onclick=()=>{stop();m.resetRun?.();frames[id]=0;refresh();playLabel()};const start=()=>{timer=setInterval(tick,Math.max(90,(m.autoPlay?1000:650)/(m.fixedSpeed||speeds[id]||1)))};$('#play').onclick=()=>{if(timer)stop();else start();playLabel()};if($('#speed'))$('#speed').onchange=e=>{speeds[id]=parseFloat(e.target.value);if(timer){stop();start()}};if(m.autoPlay)start();playLabel();for(const b of ws.querySelectorAll("[data-ew]"))b.onclick=()=>{m.onAction(b.dataset.ew,frames[id]);if(!timer)start();playLabel();refresh()}}
 refresh();bindVars();
 function bindVars(){ws.querySelectorAll('[data-symbol]').forEach(b=>b.onclick=()=>{
  const symbol=b.dataset.symbol,definition=Lab.formulaTerms[id][symbol],field=definition.startsWith('@')?m.fields.find(f=>f.key===definition.slice(1)):null;
  const constant=definition==='$c'?['Işık hızı|Speed of light',Lab.C.c+' m/s']:definition==='$k'?['Boltzmann sabiti|Boltzmann constant',Lab.C.k+' J/K']:null;
  const metrics=[...ws.querySelectorAll('.metric')],metric=metrics.find(node=>node.querySelector('small').textContent===symbol);
  const value=field?p[field.key]:constant?constant[1]:metric?metric.querySelector('strong').textContent+' '+metric.querySelector('span').textContent:null;
  openDialog(symbol,'<p>'+esc(t(field?.label||constant?.[0]||definition))+'</p>'+(value!=null?'<p>'+t('Güncel değer|Current value')+' · <b>'+esc(value)+'</b></p>':'')+(m.sources?.[0]?'<a target="_blank" rel="noopener" href="'+safeUrl(m.sources[0][1])+'">'+esc(m.sources[0][0])+' ↗</a>':''))
 })}
}
function render(){clear();const slug=location.hash.slice(1);current=book.findIndex(r=>r[0]===slug)+1;header();nav();if(current)tool(current);else home();document.title=current?t(book[current-1][2])+' · GNSS LAB':'GNSS LAB';Lab.save('last',current)}
addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});render();
})();
