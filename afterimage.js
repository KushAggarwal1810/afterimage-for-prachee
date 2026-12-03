(() => {
  'use strict';
  const $=id=>document.getElementById(id), data=window.pracheeAlbum, N=data.length, pad=n=>String(n).padStart(2,'0'), mod=n=>(n%N+N)%N;
  const scene=$('cinema'),surface=$('stage'),photo=$('heroPhoto'),music=$('music'),dialog=$('gallery'),sheet=$('sheet'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const images=data.map((_,n)=>{const im=new Image();im.decoding='async';im.src='assets/photo-'+pad(n+1)+'.jpeg';return im;});
  const safe=f=>{try{return f();}catch{return null;}};
  const tunnel=safe(()=>window.createFilmVortex($('vortex'),{images,onPick:i=>{if(Number.isInteger(i))select(i,true);}}));
  const prism=safe(()=>window.createPrismPortrait($('prism'),photo));
  const mosaic=safe(()=>window.createMicroprint($('micro'),images));
  let current=8,mode='tunnel',split=false,held=false,film=false,phase=false,userMute=false,blocked=false,attempt=0,version=0;
  let timer=0,phaseTimer=0,beatTimer=0,analyzing=false,envelope=null,drag=null,holdTimer=0;
  const bars=[],tiles=[];
  data.forEach(([alt],n)=>{
    const b=document.createElement('button');b.type='button';b.className='tile';b.setAttribute('aria-label','View photo '+(n+1)+': '+alt);
    const im=new Image();im.src=images[n].src;im.loading='lazy';im.alt='';const label=document.createElement('span');label.textContent=pad(n+1);b.append(im,label);sheet.append(b);tiles.push(b);
    b.addEventListener('click',()=>{select(n,true);dialog.close();});
    const bar=document.createElement('i');$('timeline').append(bar);bars.push(bar);
    images[n].addEventListener('load',()=>{if(mode==='mosaic')mosaic?.refresh();});
  });
  const tunnelGuide='Hold the portrait to scatter it. Swipe to change frame.';
  function updateEffects(){
    const w=mode==='tunnel'&&!reduce.matches&&(split||held||phase);
    prism?.setWarp(w?1:0);tunnel?.setWarp(w?1:0);
    $('split').setAttribute('aria-pressed',String(!!w));$('split').textContent=w?'✧ Gather the light':'✧ Split the light';
    const allowSplit=mode==='tunnel'&&!reduce.matches&&!!prism&&$('prism').dataset.rendering==='true';
    $('split').disabled=!allowSplit;
    $('guide').textContent=mode==='mosaic'?'Move across the print. Each tiny tile is one of her photos.':reduce.matches?'Still projection · choose any frame or explore the mosaic.':allowSplit?tunnelGuide:'Swipe to change frame, or choose a photo from Frames.';
  }
  const watch=new MutationObserver(updateEffects);
  watch.observe($('prism'),{attributes:true,attributeFilter:['data-rendering']});
  function active(){return !document.hidden&&!dialog.open;}
  function updateActive(){const on=active();tunnel?.setActive(on);prism?.setActive(on&&mode==='tunnel');if(!on){held=false;phase=false;clearTimeout(holdTimer);drag=null;}updateEffects();schedule();clock();}
  function displayMode(m){
    if(m==='mosaic'&&!mosaic)return;mode=m;scene.dataset.mode=m;scene.dataset.print='pending';split=false;held=false;phase=false;
    $('mode').setAttribute('aria-pressed',String(m==='mosaic'));$('mode').textContent=m==='mosaic'?'▧ Back to tunnel':'▧ Mosaic lens';$('viewStamp').textContent=m==='mosaic'?'Photographic loupe':'Volumetric film';
    mosaic?.activate(m==='mosaic');updateActive();
  }
  function select(n,manual=false,initial=false){
    if(manual)setFilm(false);
    current=mod(n);const i=current,seq=++version,im=images[i];held=false;split=false;phase=false;updateEffects();
    $('photoNo').textContent='Frame '+pad(i+1)+' / '+N;$('caption').textContent=data[i][1];if(manual)$('status').textContent='Frame '+(i+1)+'. '+data[i][0];
    tiles.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));bars.forEach((b,j)=>b.classList.toggle('on',i===j));
    tunnel?.setIndex(i,initial||reduce.matches);
    const show=()=>{if(version!==seq||!im.naturalWidth)return;photo.src=im.src;photo.alt=data[i][0];prism?.setPhoto(im,i,initial||reduce.matches);mosaic?.setPhoto(im,i);scene.dataset.frame=String(i+1);updateEffects();};
    if(im.complete&&im.naturalWidth)show();else im.addEventListener('load',show,{once:true});
  }
  function schedule(){clearTimeout(timer);clearTimeout(phaseTimer);
    if(!film||!active())return;
    if(mode==='tunnel'&&!reduce.matches)phaseTimer=setTimeout(()=>{phase=true;updateEffects();},3300);
    timer=setTimeout(()=>{select(current+1);schedule();},5000);
  }
  function setFilm(on){film=on;phase=false;$('play').setAttribute('aria-pressed',String(on));$('playLabel').textContent=on?'Pause film':'Play film';$('playIcon').textContent=on?'Ⅱ':'▶';updateEffects();schedule();}
  function updateSound(){const on=!music.paused&&!userMute;$('sound').dataset.playing=String(on);$('soundLabel').textContent=on?'Sound on':userMute?'Sound off':blocked?'Tap for sound':'Play sound';$('sound').setAttribute('aria-label',on?'Mute Dekha Tenu':'Play Dekha Tenu');}
  function startSound(){if(userMute||document.hidden||!music.paused)return;const t=++attempt;music.play().catch(()=>{if(t===attempt){blocked=true;updateSound();}});}
  // Read the amplitude of the locally supplied recording without rerouting its audible output.
  async function getEnvelope(){
    const C=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!C||analyzing||envelope||location.protocol==='file:')return;
    analyzing=true;try{const bytes=await fetch(music.currentSrc||music.src);if(!bytes.ok)return;
      const ctx=new C(1,1,16000),buffer=await ctx.decodeAudioData(await bytes.arrayBuffer()),pcm=buffer.getChannelData(0),stride=Math.round(buffer.sampleRate/24),out=new Float32Array(Math.ceil(pcm.length/stride));
      for(let j=0;j<out.length;j++){let sum=0,lo=0;const end=Math.min(pcm.length,(j+1)*stride);for(let n=j*stride;n<end;n+=2){lo+=.18*(pcm[n]-lo);sum+=lo*lo;}out[j]=Math.sqrt(2*sum/stride);}
      const ref=Array.from(out).sort((a,b)=>a-b)[Math.floor(out.length*.94)]||1;for(let j=0;j<out.length;j++)out[j]=Math.min(1,out[j]/ref);envelope=out;
    }catch{/* The soundtrack also works on browsers without audio analysis. */}}
  function clock(){clearInterval(beatTimer);if(!active()||music.paused||reduce.matches){tunnel?.setEnergy(0);prism?.setEnergy(0);return;}
    beatTimer=setInterval(()=>{if(!envelope)return;const energy=envelope[Math.min(envelope.length-1,Math.floor(music.currentTime*24))]||0;tunnel?.setEnergy(energy);prism?.setEnergy(energy);},85);}
  music.addEventListener('playing',()=>{blocked=false;updateSound();getEnvelope();clock();});music.addEventListener('pause',()=>{updateSound();clock();});
  $('sound').addEventListener('click',()=>{if(!music.paused){userMute=true;attempt++;music.pause();}else{userMute=false;startSound();}updateSound();});
  document.addEventListener('click',e=>{if(e.isTrusted&&!e.target.closest('#sound'))startSound();},true);
  $('play').onclick=()=>{setFilm(!film);if(film)startSound();};$('prev').onclick=()=>select(current-1,true);$('next').onclick=()=>select(current+1,true);
  $('split').onclick=()=>{setFilm(false);split=!split;held=false;updateEffects();};
  $('mode').onclick=()=>{setFilm(false);displayMode(mode==='tunnel'?'mosaic':'tunnel');};
  $('frames').onclick=()=>{dialog.showModal();updateActive();$('close').focus();};
  $('close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{updateActive();$('frames').focus({preventScroll:true});});
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
  function point(e){const r=surface.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1;if(mode==='mosaic')mosaic?.pointer(x,y);else{tunnel?.setPointer(x,y);prism?.setPointer(x,y);}}
  surface.addEventListener('pointerdown',e=>{if(!e.isPrimary||e.button!==0)return;startSound();point(e);drag={id:e.pointerId,x:e.clientX,y:e.clientY,stayed:true};surface.setPointerCapture?.(e.pointerId);
    if(mode==='tunnel'&&!reduce.matches)holdTimer=setTimeout(()=>{setFilm(false);held=true;updateEffects();},160);});
  surface.addEventListener('pointermove',e=>{if(!e.isPrimary)return;point(e);if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>14){drag.stayed=false;clearTimeout(holdTimer);}});
  const release=(e,cancel)=>{if(!drag||drag.id!==e.pointerId)return;clearTimeout(holdTimer);const dx=e.clientX-drag.x,dy=e.clientY-drag.y,wasHeld=held;held=false;drag=null;updateEffects();
    if(!cancel&&!wasHeld&&mode==='tunnel'&&Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3)select(current+(dx<0?1:-1),true);};
  surface.addEventListener('pointerup',e=>release(e,false));surface.addEventListener('pointercancel',e=>release(e,true));surface.addEventListener('lostpointercapture',e=>release(e,true));
  document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey||dialog.open)return;
    if(['ArrowRight','ArrowLeft','Home','End'].includes(e.key)){e.preventDefault();select(e.key==='Home'?0:e.key==='End'?N-1:current+(e.key==='ArrowRight'?1:-1),true);}
    else if(e.code==='Space'&&e.target===surface&&!e.repeat&&!reduce.matches&&mode==='tunnel'){e.preventDefault();setFilm(false);held=true;updateEffects();startSound();}});
  document.addEventListener('keyup',e=>{if(e.code==='Space'&&held){held=false;updateEffects();}});
  window.addEventListener('blur',()=>{clearTimeout(holdTimer);held=false;drag=null;updateEffects();});
  document.addEventListener('visibilitychange',()=>{updateActive();if(!document.hidden)startSound();});
  window.addEventListener('resize',()=>mosaic?.refresh());reduce.addEventListener?.('change',()=>{setFilm(false);split=false;updateActive();});
  if(!mosaic)$('mode').hidden=true;displayMode('tunnel');select(8,false,true);updateSound();startSound();
})();
