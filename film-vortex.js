// Photographs threaded on two airy spirals of colour. No external images or dependencies.
(() => {
  'use strict';
  const PI=Math.PI,TAU=2*PI,clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const empty=()=>{const f=()=>{};return {setIndex:f,setPointer:f,setWarp:f,setEnergy:f,setActive:f,draw:f,destroy:f};};
  window.createFilmVortex=function(canvas,{images=[],onPick}={}){
    let c;try{c=canvas?.getContext('2d',{alpha:false});}catch{}if(!c||!images.length)return empty();
    const count=images.length,mod=n=>((n%count)+count)%count,rm=matchMedia('(prefers-reduced-motion: reduce)');
    const tones=['#eeb187','#d6a5ca','#c5a6ed','#82c2ca','#a6bfe5','#e3bd7e','#db9daf'];
    const textures=Array(count),listeners=[],hits=[];
    let page=null,pens=[],w=1,h=1,dpr=1,mobile=false,dim=true,low=false,slow=0;
    let pos=0,dest=0,key=-1,wx=0,wy=0,px=0,py=0,warp=0,tw=0,energy=0,te=0;
    let raf=0,timer=0,prev=0,live=true,seen=true,dead=false,changedAt=0,lastBeat=0,t=0;
    let cx,cy,rx,ry,angle,ro,io;
    const canDraw=()=>live&&seen&&!dead&&!document.hidden;
    function stop(){cancelAnimationFrame(raf);clearTimeout(timer);raf=timer=0;prev=0;}
    function wake(){if(!canDraw())return;if(timer){clearTimeout(timer);timer=0;}if(!raf)raf=requestAnimationFrame(paint);}
    function settle(){changedAt=performance.now();wake();}
    // Scale each photograph once. The tilted planes are single textured blits, not a triangle mesh.
    function thumb(i){
      if(textures[i])return textures[i];const im=images[i];if(!im.complete||!im.naturalWidth)return null;
      const ratio=Math.min(1,248/Math.max(im.naturalWidth,im.naturalHeight));
      const x=Math.max(2,Math.round(im.naturalWidth*ratio)),y=Math.max(2,Math.round(im.naturalHeight*ratio));
      const tx=document.createElement('canvas');tx.width=x+4;tx.height=y+4;const g=tx.getContext('2d');if(!g)return null;
      g.fillStyle=tones[i%tones.length];g.fillRect(0,0,x+4,y+4);g.fillStyle='#302333';g.fillRect(1,1,x+2,y+2);
      g.drawImage(im,2,2,x,y);return textures[i]=tx;
    }
    images.forEach((im,i)=>{const f=()=>{textures[i]=null;wake();};im.addEventListener('load',f);listeners.push([im,f]);});
    function resize(){
      const r=canvas.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);mobile=w<720;
      dpr=Math.min(devicePixelRatio||1,mobile?1.15:1.28,Math.sqrt((mobile?475000:1150000)/(w*h)));
      canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));
      // The soft pigment, speckles and distant haze never need repainting at animation resolution.
      page=document.createElement('canvas');const s=Math.min(.62,770/w,560/h);page.width=Math.max(1,Math.round(w*s));page.height=Math.max(1,Math.round(h*s));
      const g=page.getContext('2d');g.setTransform(page.width/w,0,0,page.height/h,0,0);g.fillStyle='#100d1c';g.fillRect(0,0,w,h);
      function haze(x,y,ax,ay,color){g.save();g.translate(x*w,y*h);g.scale(ax*w,ay*h);const p=g.createRadialGradient(0,0,0,0,0,1);
        p.addColorStop(0,color);p.addColorStop(1,'#130d1d00');g.fillStyle=p;g.fillRect(-1,-1,2,2);g.restore();}
      haze(.21,.57,.6,.70,'#70406183');haze(.80,.31,.52,.70,'#404567a8');haze(.56,.64,.36,.45,'#90615e43');
      let a=4317;const rnd=()=>{a=Math.imul(a,1664525)+1013904223|0;return(a>>>0)/4294967296;};
      for(let j=0;j<(mobile?120:260);j++){const x=rnd()*w,y=rnd()*h,b=rnd();g.fillStyle=b>.8?'#efc59c80':'#e0c3f945';const z=b>.92?1.8:1;g.fillRect(x,y,z,z);}
      c.setTransform(dpr,0,0,dpr,0,0);pens=[0,1].map(a=>{const p=c.createLinearGradient(w*.07,h*.2,w*.91,h*.77);
        if(a){p.addColorStop(0,'#c6a4ed');p.addColorStop(.52,'#ceb0c1');p.addColorStop(1,'#80c4c6');}
        else{p.addColorStop(0,'#de9773');p.addColorStop(.51,'#e3bd83');p.addColorStop(1,'#c796d9');}return p;});
      dim=false;
    }
    // Exponential depth with a small open bore: even distant memories stay outside the active face.
    function loc(d,arm,lane=0){
      const q=Math.exp(-.195*d),r=.42+.58*q;
      const a=angle+arm*PI+d*.506+Math.sin(d*.71+arm*.8+t*.36)*.034+lane*.036;
      const drift=Math.sin(d*.81+arm+t*.24)*(lane*.014);
      return [cx+rx*(r+drift)*Math.cos(a),cy+ry*(r+drift)*Math.sin(a),a];
    }
    function threads(arm){
      for(const lane of [-1,1]){
        c.beginPath();let first=true;
        for(let d=(low||mobile?10.3:12.4);d>=-2.7;d-=mobile?.34:.27){
          const [x,y]=loc(d,arm,lane);if(first){c.moveTo(x,y);first=false;}else c.lineTo(x,y);
        }
        c.strokeStyle=pens[arm];c.globalAlpha=(lane<0?.29:.12)*(1-.55*warp);c.lineWidth=lane<0?1.3:2.5;c.stroke();
      }
    }
    function drawScene(){
      if(dim)resize();if(w<2||h<2)return;
      const still=rm.matches,phase=pos-Math.floor(pos),base=Math.floor(pos),limit=low?8:mobile?9:12;
      cx=w*.50+px*w*.025;cy=h*.473+py*h*.018;rx=w*(mobile?.535:.51)*(1+.18*warp);ry=h*.52*(1+.14*warp);
      angle=-.67+Math.sin(pos*.43)*.19+(still?0:Math.sin(t*.32)*.055+warp*.44);
      c.setTransform(dpr,0,0,dpr,0,0);c.globalAlpha=1;c.drawImage(page,0,0,w,h);threads(1);threads(0);
      hits.length=0;const natural=Math.min(w*(mobile?.211:.15),h*(mobile?.18:.223));
      for(let k=limit;k>=-3;k--){
        const d=k-phase;if(d<-2.55)continue;
        for(let arm=0;arm<2;arm++){
          const i=mod(base+k+arm*Math.ceil(count*.5)),p=loc(d,arm);
          const size=natural*Math.exp(-.133*d)*(1-.12*warp);
          if(p[0]+size<0||p[0]-size>w||p[1]+size<0||p[1]-size>h)continue;
          const tex=thumb(i);if(!tex)continue;
          const tilt=.23*Math.sin(p[2]-.5)+.055*Math.cos(d*.8+arm)+px*.028;
          const yaw=.79+.18*Math.cos(p[2]*1.3+arm*.4),shear=.13*Math.sin(p[2]+.3);
          const hh=Math.min(size,size*1.07*tex.height/tex.width),ww=hh*tex.width/tex.height;
          const co=Math.cos(tilt),si=Math.sin(tilt),A=co*yaw,B=si*yaw,C=co*shear-si,D=si*shear+co;
          c.setTransform(dpr*A,dpr*B,dpr*C,dpr*D,dpr*p[0],dpr*p[1]);
          c.globalAlpha=clamp(.97-Math.max(0,d)*.070,.18,.96)*(1-.42*warp);
          c.drawImage(tex,-ww*.5,-hh*.5,ww,hh);
          if(onPick&&d<7)hits.push({i,x:p[0],y:p[1],A,B,C,D,hw:ww*.5,hh:hh*.5});
        }
      }
      c.setTransform(dpr,0,0,dpr,0,0);c.globalAlpha=1;
    }
    function paint(now){
      raf=0;if(!canDraw())return;const dt=prev?Math.min(.10,(now-prev)/1000):.04;prev=now;
      const k=1-Math.exp(-dt*8),kw=1-Math.exp(-dt*5);
      pos+=(dest-pos)*k;px+=(wx-px)*k;py+=(wy-py)*k;warp+=(tw-warp)*kw;energy+=(te-energy)*k;
      if(!rm.matches)t+=dt*(.45+energy*.32);
      const start=performance.now();drawScene();
      if(performance.now()-start>19){if(++slow>4)low=true;}else slow=Math.max(0,slow-.2);
      // At rest a still background is enough. Never run a hidden forever-loop behind a settled portrait.
      const moving=!rm.matches&&(now-changedAt<450||Math.abs(dest-pos)>.007||Math.abs(warp-tw)>.01||Math.abs(wx-px)+Math.abs(wy-py)>.02);
      if(moving){const step=low?85:mobile?55:33;timer=setTimeout(()=>{timer=0;wake();},Math.max(1,step-(performance.now()-start)));}
    }
    function visibility(){if(!canDraw())stop();else settle();}
    function size(){dim=true;settle();}
    function motion(){if(rm.matches){pos=dest;warp=tw=px=py=wx=wy=energy=te=0;}settle();}
    function pick(e){const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
      for(let j=hits.length-1;j>=0;j--){const o=hits[j],det=o.A*o.D-o.B*o.C,dx=x-o.x,dy=y-o.y;
        if(Math.abs((o.D*dx-o.C*dy)/det)<=o.hw&&Math.abs((o.A*dy-o.B*dx)/det)<=o.hh){onPick(o.i);break;}}}
    if(onPick)canvas.addEventListener('click',pick);
    if(window.ResizeObserver){ro=new ResizeObserver(size);ro.observe(canvas);}else window.addEventListener('resize',size);
    if(window.IntersectionObserver){io=new IntersectionObserver(([e])=>{seen=e.isIntersecting;visibility();});io.observe(canvas);}
    document.addEventListener('visibilitychange',visibility);rm.addEventListener?.('change',motion);wake();
    return {
      setIndex(n,immediate=false){if(!Number.isFinite(n))return;const i=mod(Math.round(n));if(immediate||key<0||rm.matches)pos=dest=i;
        else{const delta=mod(i-mod(Math.round(dest)));dest+=delta>count/2?delta-count:delta;}key=i;settle();},
      setPointer(x,y){if(rm.matches)return;const u=clamp(+x||0,-1,1),v=clamp(+y||0,-1,1);if(Math.abs(u-wx)+Math.abs(v-wy)<.018)return;wx=u;wy=v;settle();},
      setWarp(v){const next=rm.matches?0:clamp(+v||0,0,1);if(next!==tw){tw=next;settle();}},
      setEnergy(v){if(rm.matches)return;te=clamp(+v||0,0,1);const now=performance.now();
        if(te>.01&&Math.abs(te-energy)>.12&&now-lastBeat>(low?480:mobile?330:190)){lastBeat=now;wake();}},
      setActive(v){if(live!==!!v){live=!!v;visibility();}},draw(){if(canDraw())drawScene();},
      destroy(){dead=true;stop();ro?.disconnect();io?.disconnect();window.removeEventListener('resize',size);
        document.removeEventListener('visibilitychange',visibility);rm.removeEventListener?.('change',motion);canvas.removeEventListener('click',pick);
        listeners.forEach(([im,f])=>im.removeEventListener('load',f));textures.length=hits.length=0;page=null;}
    };
  };
})();
