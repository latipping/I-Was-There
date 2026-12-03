/* I Was There — offline A4 PDF writer. One canvas is reused for each page;
   images and Unicode text are rendered locally, and web links remain clickable. */
'use strict';
const IWTBookPDF=(()=>{
 const W=595.28,H=841.89,S=2.5,M=42,END=H-52,INK='#24352f',GREEN='#173d32',MUTED='#66716b',GOLD='#a38a51';
 const encoder=new TextEncoder(), bytes=s=>encoder.encode(s);
 const round=n=>Number(n.toFixed(2));
 function makePDF(pages){
  const chunks=[bytes('%PDF-1.4\n% I Was There\n')], offsets=[0];let length=chunks[0].length,next=3;
  const add=x=>{let v=typeof x==='string'?bytes(x):x;chunks.push(v);length+=v.length};
  function obj(id,parts){offsets[id]=length;add(`${id} 0 obj\n`);for(const p of parts)add(p);add('\nendobj\n')}
  function stream(id,dict,data){obj(id,[`<< ${dict} /Length ${data.length} >>\nstream\n`,data,'\nendstream'])}
  const ids=[];
  for(const p of pages){
   const img=next++,content=next++,page=next++,anns=[];
   stream(img,`/Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,p.jpeg);
   stream(content,'',bytes(`q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`));
   for(const link of p.links){let u;try{u=new URL(link.url);if(!['http:','https:'].includes(u.protocol))continue}catch{continue}
    const uri=Array.from(bytes(u.href)).map(b=>b.toString(16).padStart(2,'0')).join('');const id=next++;anns.push(id);
    obj(id,[`<< /Type /Annot /Subtype /Link /Rect [${round(link.x)} ${round(H-link.y-link.h)} ${round(link.x+link.w)} ${round(H-link.y)}] /Border [0 0 0] /A << /S /URI /URI <${uri}> >> >>`]);
   }
   obj(page,[`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${content} 0 R ${anns.length?'/Annots ['+anns.map(i=>i+' 0 R').join(' ')+']':''} >>`]);ids.push(page);
  }
  obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);obj(2,[`<< /Type /Pages /Count ${ids.length} /Kids [${ids.map(i=>i+' 0 R').join(' ')}] >>`]);
  const xref=length;add(`xref\n0 ${next}\n0000000000 65535 f \n`);for(let i=1;i<next;i++)add(`${String(offsets[i]).padStart(10,'0')} 00000 n \n`);add(`trailer\n<< /Size ${next} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks,{type:'application/pdf'});
 }
 async function generate(book,progress=()=>{},cancelled=()=>false){
  const canvas=document.createElement('canvas');canvas.width=Math.round(W*S);canvas.height=Math.round(H*S);const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('PDF rendering is unavailable on this device.');ctx.scale(canvas.width/W,canvas.height/H);ctx.textBaseline='top';
  const pages=[];let y=M,links=[],open=false,unreadable=0;
  const font=(size,bold=false,serif=false)=>`${bold?'bold ':''}${size}px ${serif?'Georgia, serif':'Arial, sans-serif'}`;
  function wrap(value,max,f){ctx.font=f;let out=[];for(const para of String(value??'').replace(/\r\n?/g,'\n').split('\n')){if(!para.trim()){out.push('');continue}let line='';for(const word of para.trim().split(/\s+/)){let candidate=line?line+' '+word:word;if(ctx.measureText(candidate).width<=max){line=candidate;continue}if(line)out.push(line);line='';if(ctx.measureText(word).width<=max){line=word;continue}for(const ch of word){if(line&&ctx.measureText(line+ch).width>max){out.push(line);line=''}line+=ch}}if(line)out.push(line)}return out;}
  function textAt(text,x,top,f,color=INK){ctx.font=f;ctx.fillStyle=color;ctx.fillText(text,x,top)}
  function rule(at){ctx.strokeStyle='#d7d8ce';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(M,at);ctx.lineTo(W-M,at);ctx.stroke()}
  function start(cover=false){ctx.fillStyle=cover?GREEN:'#ffffff';ctx.fillRect(0,0,W,H);links=[];open=true;y=M;if(!cover){textAt('I WAS THERE',M,24,font(9,true),GOLD);rule(37);y=52}}
  async function finish(cover=false){if(!open)return;if(cancelled())throw Error('PDF creation cancelled.');if(!cover){rule(H-38);textAt('Every game. Every ground. Every memory.',M,H-30,font(8),MUTED);ctx.font=font(9);let n=String(pages.length+1);textAt(n,W-M-ctx.measureText(n).width,H-30,font(9),MUTED)}
   const jpeg=await new Promise((resolve,reject)=>{try{canvas.toBlob(b=>b?resolve(b):reject(Error('This device could not render the PDF page.')), 'image/jpeg',.92)}catch(e){reject(e)}});pages.push({w:canvas.width,h:canvas.height,jpeg:new Uint8Array(await jpeg.arrayBuffer()),links});open=false;progress(pages.length,book.events.length);await new Promise(r=>setTimeout(r,0));
  }
  async function room(n){if(!open)start();if(y+n>END){await finish();start()}}
  async function block(value,{size=12,bold=false,serif=false,color=INK,gap=5,url=''}={}){if(value===undefined||value===null||value==='')return;let f=font(size,bold,serif),lh=size*1.36;for(const l of wrap(value,W-2*M,f)){await room(lh);textAt(l,M,y,f,color);if(url&&l){ctx.font=f;links.push({url,x:M,y,w:Math.min(W-2*M,ctx.measureText(l).width),h:lh})}y+=lh}y+=gap;}
  function loadPhoto(data){return new Promise(resolve=>{if(!/^data:image\/[a-z0-9.+-]+;base64,/i.test(data||''))return resolve(null);const img=new Image(),timer=setTimeout(()=>resolve(null),15000);img.onload=()=>{clearTimeout(timer);resolve(img)};img.onerror=()=>{clearTimeout(timer);resolve(null)};img.src=data})}
  try{
   start(true);ctx.strokeStyle='#c7a65d';ctx.lineWidth=1.4;ctx.strokeRect(24,24,W-48,H-48);ctx.strokeRect(29,29,W-58,H-58);
   const centred=(str,top,f,color)=>{ctx.font=f;textAt(str,(W-ctx.measureText(str).width)/2,top,f,color)};
   centred('I WAS THERE',155,font(14,true),'#e6d0a0');const title=String(book.title||'My Sporting Life');let sz=39,ls=wrap(title,W-120,font(sz,true,true));while(ls.length>7&&sz>16){sz-=2;ls=wrap(title,W-120,font(sz,true,true))}if(ls.length>10){ls=ls.slice(0,9).concat('…')}
   let top=240;for(const l of ls){centred(l,top,font(sz,true,true),'#fff9e9');top+=sz*1.24}top+=24;centred(book.range||'',top,font(19),'#e6d0a0');centred(`${book.events.length} sporting ${book.events.length===1?'memory':'memories'}`,top+42,font(13),'#fff9e9');centred('Every game. Every ground. Every memory.',H-130,font(13),'#e6d0a0');await finish(true);
   for(let i=0;i<book.events.length;i++){
    if(cancelled())throw Error('PDF creation cancelled.');const e=book.events[i],compact=book.style==='catalogue';if(!compact&&open)await finish();await room(105);
    await block(`${String(i+1).padStart(3,'0')}  ·  ${e.sport||'Sport'}  ·  ${e.date||'Date unknown'}`,{size:10,bold:true,color:GOLD,gap:8});
    await block(e.title,{size:compact?20:25,bold:true,serif:true,color:GREEN,gap:7});await block(e.result,{size:compact?18:29,bold:true,serif:true,color:GREEN});await block(e.meta,{color:MUTED});if(e.days)await block('Days attended: '+e.days);if(e.companions)await block('With '+e.companions);
    for(const [k,v] of Object.entries(e.fields||{}))if(v)await block(k+': '+v);
    if(e.notes){await room(42);await block('My memories',{bold:true,color:GREEN,size:14,gap:4});await block(e.notes,{size:12,gap:10})}
    for(const p of e.photos||[]){if(cancelled())throw Error('PDF creation cancelled.');let img=await loadPhoto(p.data);if(!img||!img.naturalWidth||!img.naturalHeight){unreadable++;await block(`[${p.category||'Photograph'}: preview unavailable; original retained in archive]`,{size:10,color:MUTED});continue}
     let scale=Math.min((W-2*M)/img.naturalWidth,(compact?180:330)/img.naturalHeight),w=img.naturalWidth*scale,h=img.naturalHeight*scale;await room(h+42);ctx.fillStyle='#f4f3ed';ctx.fillRect(M,y,W-2*M,h);ctx.drawImage(img,(W-w)/2,y,w,h);y+=h+5;await block([p.category,p.caption].filter(Boolean).join(' · ')||'Photograph',{size:10,color:MUTED,gap:12});img.src='';}
    if(e.links?.length){await room(42);await block('Relive & research',{bold:true,size:14,color:GREEN});for(const l of e.links){await block(l.title||l.url,{bold:true,color:GREEN,size:11,url:l.url,gap:2});if(l.title&&l.title!==l.url)await block(l.url,{size:9,color:MUTED,url:l.url,gap:6})}}
    if(compact){if(y+14<=END){rule(y);y+=17}}else await finish();
   }
   if(open)await finish();if(cancelled())throw Error('PDF creation cancelled.');return {blob:makePDF(pages),pages:pages.length,unreadable};
  }finally{canvas.width=1;canvas.height=1}
 }
 return {generate};
})();
