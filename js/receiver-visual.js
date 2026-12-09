'use strict';
// The same instrument drawing is used in the simulator and its home card.
Lab.receiverVisual=(()=>{
 const antennas={
  patch:'<path d="m-15-3 17-8 17 6-17 9z" fill="#ffd396"/><path d="m-15-3 17 7 17-9v5L2 9l-17-6z" fill="#cc8b4c"/>',
  ring:'<g fill="#607582" stroke="#c6d8db"><ellipse rx="22" ry="8"/><ellipse cy="-3" rx="17" ry="6"/><ellipse cy="-6" rx="12" ry="4"/><ellipse cy="-8" rx="6" ry="2"/></g>',
  helix:'<path d="M0 2v-36" stroke="#75899a" stroke-width="3"/><path d="M-6 0q22-5 6-10t0-10t0-10" fill="none" stroke="#ffc477" stroke-width="4"/>',
  cross:'<g stroke="#f4c490" stroke-width="4"><path d="M0 2v-12m-20-7 39 13m-31 1 28-17"/></g>',
  dipole:'<path d="M0 1v-13m-22-4 44 7" fill="none" stroke="#ffd396" stroke-width="4"/>',
  turnstile:'<g fill="none" stroke="#ffbb74" stroke-width="3"><path d="M0 1v-17m0 0-18-8v-8m18 16 17 6v8m-17-14 15-10v-7m-15 17-17 7v7"/></g>'
 };
 // Front, side and top faces of the receiver enclosure in axonometric view.
 function device(type,ok){return '<g stroke-linejoin="round"><path d="m-48-3 53-24 43 15-52 25z" fill="#8b9ba1" stroke="#c8d3d6"/><path d="m-48-3 44 16v43l-44-17z" fill="#394951" stroke="#889fa9"/><path d="m-4 13 52-25v44L-4 56z" fill="#26343b" stroke="#8297a0"/><path d="m-39 8 28 10v17l-28-10z" fill="#10242c" stroke="#849ca2"/><path d="m-36 17 5 2 2-4 3 8 4-4 8 3" fill="none" stroke="'+(ok?'#83e0bd':'#ffa05e')+'" stroke-width="2"/><g stroke="#91a8ac" stroke-width="2"><path d="m5 20 33-15m-33 21 33-15m-33 21 33-15"/></g><circle cx="-35" cy="31" r="2" fill="'+(ok?'#84ddb7':'#ff8055')+'"/><g transform="translate(3 -19)">'+antennas[type]+'</g></g>'}
 function sat(x,y){return '<g transform="translate('+x+' '+y+') rotate(-20)" stroke="#b3c9d3" stroke-width="1.6"><path d="M-24-6h15V6h-15zm33 0h15V6H9z" fill="#415e70"/><path d="M-17-6V6m34-12V6M-24 0H24"/><rect x="-6" y="-5" width="12" height="12" rx="2" fill="#d0b18d"/></g>'}
 function landscape(env){
  if(env==='coast')return '<path d="M0 150q65-10 128 0t128 0t128 0t128 0t128 0v100H0z" fill="#193948"/><g stroke="#5990a2" fill="none" opacity=".7"><path d="M0 183q43-10 76 0t76 0m239 10q30-8 68 0t75 0m-466 17q28-9 66 0t74 0"/></g><path d="M174 171h221l-45 29H208z" fill="#718189" stroke="#b9c9ca"/><path d="M232 171v-12h68l18 12" fill="#96abad"/>';
  const horizon=env==='urban'?'<path d="M0 135h38v-41h25v41h15v-60h29v60h21V95h35v40h35v-51h23v51h164v-32h32v32h19V78h28v57h28v-36h31v36h37v-50h23v50h45v30H0z" fill="#35434e"/>':'<path d="m0 146 65-39 52 30 80-54 73 49 78-28 54 32 67-44 131 46v34H0z" fill="#2e4145"/>';
  return horizon+'<path d="m0 153 97-15 140 16 171-16 192 17v95H0z" fill="#34453f"/><path d="m254 166-13 40m41-40 19 40m-34-41 5 44" stroke="#a9b6ad" stroke-width="4"/>';
 }
 function scene(p,row){
  const sea=p.environment==='coast',bad=row.jam,off=row.spoof,accent=bad?'#ff9b56':off?'#dbadff':'#76d6c2';
  const sats=[[111,44],[281,30],[458,48]];
  const links=sats.map(([x,y],i)=>'<path class="rx-link" d="M'+x+' '+(y+9)+' L275 114" stroke="'+accent+'" stroke-width="'+(bad?1.4:2)+'" opacity="'+(bad?.55:.84)+'" stroke-dasharray="'+(bad?'3 11':off?'10 4':'5 4')+'"/>'+sat(x,y)).join('');
  const dx=(row.obsE-row.refE)*.8,dy=-(row.obsN-row.refN)*.8;
  const effects=bad?'<path d="m178 97 9-7 7 14 7-25 8 38 7-22 6 8 7-2m90 1 7-10 7 20 7-33 7 23 10-9" stroke="#ffa65e" fill="none" stroke-width="2.7"/>':off?'<g fill="none" stroke="#e0afff"><path d="M376 157l'+dx+' '+dy+'" stroke-dasharray="3 3"/><circle cx="376" cy="157" r="6"/><path d="M'+(376+dx)+' '+(151+dy)+'l6 6-6 6-6-6z"/></g>':'';
  const source=p.source==='sea'?'<path d="M3 17h33l-7 9H9zM14 17v-6h10v6" fill="#8eb8c9"/>':p.source==='land'?'<path d="m0 24 13-15 8 9 5-7 14 13z" fill="#a1b5a6"/>':'<text x="14" y="23" fill="white">?</text>';
  const sig=row.jam?'Bozulmuş alım|Degraded reception':row.spoof?'Referanstan sapan konum|Position diverging from reference':'Nominal alım|Nominal reception';
  return '<svg class="rx-scene" viewBox="0 0 600 221" role="img" aria-label="'+Lab.esc(Lab.t(sig))+'"><defs><linearGradient id="rxSky" x2="0" y2="1"><stop stop-color="#10212d"/><stop offset="1" stop-color="#344958"/></linearGradient></defs><rect width="600" height="221" fill="url(#rxSky)"/>'+landscape(p.environment)+links+effects+'<g transform="translate(273 129) scale(.72)">'+device(p.antenna,row.fix)+'</g><g transform="translate(14 180)"><rect width="154" height="30" rx="5" fill="#12212b"/>'+source+'<text x="44" y="20" fill="#edf1ed" font-size="12">'+Lab.t(p.source==='sea'?'Kaynak: deniz|Source: sea':p.source==='land'?'Kaynak: kara|Source: land':'Kaynak: bilinmiyor|Source: unknown')+'</text></g></svg>';
 }
 return {device,scene};
})();
