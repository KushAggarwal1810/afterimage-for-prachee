/* A double helix of photographic negatives. The two strips share a vanishing point;
   the faces, perforations and edge rails all travel on the same curved surface. */
(() => {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const noop = () => {}, empty = () => ({setIndex:noop,setPointer:noop,setWarp:noop,setEnergy:noop,setActive:noop,draw:noop,destroy:noop});
  const T = 208, H = 250, FAR = 13, NEAR = -2.35;

  window.createFilmVortex = function(canvas, {images = [], onPick} = {}) {
    let ctx;
    try { ctx = canvas?.getContext('2d', {alpha:true}); } catch {}
    if (!ctx || !images.length) return empty();
    const count = images.length, mod = n => ((n % count) + count) % count;
    const rm = matchMedia('(prefers-reduced-motion: reduce)');
    let active = true, seen = true, dead = false, raf = 0, last = 0, key = -1;
    let w=1,h=1,dpr=1,cx=0,cy=0,rx=0,ry=0,theta=0;
    let t=0, pos=0, dest=0, px=0,py=0,tx=0,ty=0, warp=0, warpGoal=0, energy=0, eGoal=0, small=false;
    let stars=[], hits=[], haze, glow, frameLimit=0, slow=0, needsResize=true;
    const frames = new Array(count), textures = new Array(count), relays=[];
    let observer, sizeObserver;
    const drawable = () => !dead && active && seen && !document.hidden;
    const wake = () => {if (drawable() && !raf) raf=requestAnimationFrame(paint);};
    function texture(i) {
      const img=images[i];
      if(textures[i] || !img?.complete || !img.naturalWidth) return textures[i];
      const sheet=document.createElement('canvas');sheet.width=T;sheet.height=H;
      const p=sheet.getContext('2d'); if(!p) return null;
      const deep=(i%2)?'#211b23':'#21191d';
      p.fillStyle=deep;p.fillRect(0,0,T,H);
      // Real images retain their correct aspect ratio, inside the silver-halide gate.
      const left=17, top=8, iw=T-left*2, ih=H-top*2;
      p.fillStyle='#0d1016';p.fillRect(left,top,iw,ih);
      const scale=Math.min(iw/img.naturalWidth,ih/img.naturalHeight);
      const iw2=scale*img.naturalWidth, ih2=scale*img.naturalHeight;
      p.drawImage(img,left+(iw-iw2)*.5,top+(ih-ih2)*.5,iw2,ih2);
      p.strokeStyle='#c3987490';p.lineWidth=1;p.strokeRect(left,top,iw,ih);
      // Sprocket apertures sit on both physical edges of the film.
      for(let j=0;j<7;j++){
        const yy=8+j*35;
        p.fillStyle='#cea887';p.fillRect(4,yy,7,12);p.fillRect(T-11,yy,7,12);
        p.fillStyle='#48332d';p.fillRect(4,yy,7,2);p.fillRect(T-11,yy,7,2);
      }
      p.fillStyle='#ad7966';p.fillRect(0,0,T,1);p.fillRect(0,H-1,T,1);
      textures[i]=sheet;return sheet;
    }
    images.forEach((img,i)=>{if(!img?.addEventListener)return;const fn=()=>{textures[i]=null;wake();}; img.addEventListener('load',fn);relays.push([img,fn]);});
    function dimensions(){
      const box=canvas.getBoundingClientRect();w=Math.max(1,box.width);h=Math.max(1,box.height);
      small=w<620;dpr=Math.max(.65,Math.min(window.devicePixelRatio||1,small?1.35:1.45,Math.sqrt(1500000/(w*h))));
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
      const base=ctx.createRadialGradient(w*.52,h*.5,0,w*.5,h*.5,Math.hypot(w,h)*.6);
      base.addColorStop(0,'#262038');base.addColorStop(.28,'#171725');base.addColorStop(.58,'#100e1a');base.addColorStop(1,'#080911');haze=base;
      glow=ctx.createRadialGradient(0,0,0,0,0,1);glow.addColorStop(0,'#e6b4904a');glow.addColorStop(.23,'#a16a9a35');glow.addColorStop(.67,'#775abb12');glow.addColorStop(1,'#5c48aa00');
      let n=11473; const rand=()=>{n=(Math.imul(n,1664525)+1013904223)|0;return (n>>>0)/4294967296;};
      stars=Array.from({length:small?65:135},()=>[rand()*TAU,rand(),rand(),rand()]);
      needsResize=false;
    }
    // d is continuous depth in frames. v spans the negative from inside to outside
    // edge. Twist the cross-section independently to mimic physical torsion.
    function surface(d,v,a) {
      const q=Math.exp(-.172*d), ang=theta + .53*d + a*PI + .075*Math.sin(.71*d+a+.17*t)*(rm.matches?0:1);
      const fold=.94+.085*Math.cos(d*.59+a*.9);
      const rad=q*(1 + v*.47*fold);
      const skew=v*.092*Math.sin(.73*d+.25*t+a);
      return [cx+rx*rad*Math.cos(ang+skew)+px*9*(1-q),
              cy+ry*rad*Math.sin(ang+skew)+py*8*(1-q)];
    }
    // Inverse UV mapping on an affine triangle; split curved faces along their length.
    function tri(tex, a,b,c, x0,y0,x1,y1,x2,y2){
      const s1=x1-x0,t1=y1-y0,s2=x2-x0,t2=y2-y0,det=s1*t2-s2*t1;
      const u1=b[0]-a[0],v1=b[1]-a[1],u2=c[0]-a[0],v2=c[1]-a[1];
      const A=(u1*t2-u2*t1)/det,B=(v1*t2-v2*t1)/det,C=(s1*u2-s2*u1)/det,D=(s1*v2-s2*v1)/det;
      if(!Number.isFinite(A+B+C+D))return;
      ctx.save();ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.lineTo(c[0],c[1]);ctx.closePath();ctx.clip();
      ctx.transform(A,B,C,D,a[0]-A*x0-C*y0,a[1]-B*x0-D*y0);ctx.drawImage(tex,0,0);ctx.restore();
    }
    function ribbons(arm, back=false){
      const ds=small?.28:.22;
      for(const v of (back?[-.82,.81]:[-.5,.5])){
        ctx.beginPath();let started=false;
        for(let d=FAR+.5;d>=NEAR-.5;d-=ds){
          const p=surface(d,v,arm);if(!started){ctx.moveTo(...p);started=true;}else ctx.lineTo(...p);
        }
        ctx.strokeStyle=back?(arm?'#b9a2ff33':'#e5a89230'):(arm?'#bca9f377':'#e4ad9180');
        ctx.lineWidth=back?.7:1.05;ctx.stroke();
      }
    }
    function drawScene(){
      if (needsResize) dimensions();
      if(w<2||h<2)return;
      const staticMode=rm.matches, speed=clamp(Math.abs(dest-pos),0,1);
      cx=w*.505+(staticMode?0:px*w*.035);cy=h*.50+(staticMode?0:py*h*.028);
      rx=w*(small?.615:.595)*(1+warp*.13); ry=h*(small?.62:.59)*(1+warp*.10);
      theta=-.64+(staticMode?0:Math.sin(t*.21)*.13)+warp*.51+Math.sin(pos*.72)*.13;
      ctx.globalAlpha=1;ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
      const gx=cx+w*.1*Math.cos(theta+.7),gy=cy+h*.10*Math.sin(theta);
      ctx.save();ctx.translate(gx,gy);ctx.scale(w*.56,h*.53);ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore();
      // A rotating astrolabe and filament spray sit behind the film, not across the portraits.
      ctx.save();ctx.translate(cx,cy);ctx.rotate(-.16+warp*.15);
      for(let j=0;j<5;j++){const f=.14+j*.054;ctx.beginPath();ctx.ellipse(0,0,rx*f,ry*f*.65,0,0,TAU);ctx.strokeStyle=j%2?'#deab7f21':'#c3a9ff30';ctx.lineWidth=.8;ctx.stroke();}
      ctx.restore();
      for(const [angle,r,depth,tw] of stars){
        const a=angle+theta*.16, rad=.12+r*.99, x=cx+Math.cos(a)*w*.67*rad, y=cy+Math.sin(a)*h*.70*rad;
        const shimmer=.72+.27*Math.sin(t*.83+tw*23);
        ctx.globalAlpha=(.28+.57*tw)*shimmer;
        ctx.fillStyle=tw>.65?'#d7c2ef':'#e9c5a5';ctx.fillRect(x,y,tw>.89?1.7:1,tw>.89?1.7:1);
        const len=(warp*1.6+speed*.65+energy*.22)*depth;
        if(len>.18){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(a)*19*len,y+Math.sin(a)*19*len);ctx.strokeStyle='#ddaada';ctx.lineWidth=.8;ctx.stroke();}
      }
      ctx.globalAlpha=1;ribbons(0,true);ribbons(1,true);
      const base=Math.floor(pos), phase=pos-base, limit=(frameLimit?10:FAR);
      hits.length=0;
      // Paint from the vanishing point out. Unlike one DOM plane per photo, a strip
      // bends *through* each image; the halfway sample prevents a faceted tube.
      for(let k=limit;k>=-3;k--){
        const d=k-phase;if(d<NEAR||d>FAR)continue;
        for(let a=0;a<2;a++){
          const i=mod(base+k+a*Math.ceil(count*.5));
          const lo=d-.475,hi=d+.475;
          const A=surface(lo,-.5,a),B=surface(lo,.5,a),C=surface(hi,.5,a),D=surface(hi,-.5,a);
          const xs=[A[0],B[0],C[0],D[0]], ys=[A[1],B[1],C[1],D[1]];
          if(Math.min(...xs)>w||Math.max(...xs)<0||Math.min(...ys)>h||Math.max(...ys)<0)continue;
          const alpha=clamp(1.02-Math.max(d,0)*.05,.34,1);
          const tex=texture(i),flip=(D[1]+C[1])<(A[1]+B[1]);
          ctx.globalAlpha=alpha;
          ctx.beginPath();ctx.moveTo(...A);ctx.lineTo(...B);ctx.lineTo(...C);ctx.lineTo(...D);ctx.closePath();ctx.fillStyle=(i%2?'#443342':'#463637');ctx.fill();
          if(tex){
            const seg=d>6||frameLimit?1:2; const xl=flip?T:0,xr=flip?0:T;
            let l=A,r=B;
            for(let s=1;s<=seg;s++){
              const f=s/seg,z=lo+(hi-lo)*f; const nl=s===seg?D:surface(z,-.5,a),nr=s===seg?C:surface(z,.5,a);
              const y0=flip?H*(1-(s-1)/seg):H*(s-1)/seg, y1=flip?H*(1-f):H*f;
              tri(tex,l,r,nr,xl,y0,xr,y0,xr,y1);tri(tex,l,nr,nl,xl,y0,xr,y1,xl,y1);l=nl;r=nr;
            }
          }
          if(typeof onPick==='function'&&d<7)hits.push({i,points:[A,B,C,D]});
        }
      }
      ctx.globalAlpha=1;ribbons(0);ribbons(1);
    }
    function paint(now){
      raf=0;if(!drawable())return;
      if(!rm.matches && !needsResize && now-last < (frameLimit?39:28)){wake();return;}
      const dt=last?Math.min(.065,(now-last)/1000):.032;last=now;
      const damping=1-Math.exp(-dt*7);pos+=(dest-pos)*damping;px+=(tx-px)*damping;py+=(ty-py)*damping;
      energy+=(eGoal-energy)*damping;warp+=(warpGoal-warp)*(1-Math.exp(-dt*4));
      if(!rm.matches)t+=dt*(.6+energy*.22);
      const before=performance.now();drawScene();
      if(performance.now()-before>30){slow++;if(slow>7)frameLimit=1;}else slow=Math.max(0,slow-.2);
      if(!rm.matches)wake();
    }
    function visibility(){if(!drawable()){if(raf)cancelAnimationFrame(raf);raf=0;last=0;}else wake();}
    function size(){needsResize=true;wake();}
    function motion(){if(rm.matches){pos=dest;warp=warpGoal=px=py=0;}wake();}
    const setIndex=(i,immediate=false)=>{ if(!Number.isFinite(i))return;const idx=mod(Math.round(i));
      if(key<0||immediate||rm.matches){pos=dest=idx;}else{const delta=mod(idx-mod(Math.round(dest)));dest+=delta>count/2?delta-count:delta;}
      key=idx;wake();};
    function pick(e){ if(!onPick)return;const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
      for(let j=hits.length-1;j>=0;j--){let inside=false,poly=hits[j].points;
        for(let m=0,n=poly.length-1;m<poly.length;n=m++){const a=poly[m],b=poly[n];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}
        if(inside){onPick(hits[j].i);break;}
      }}
    if(onPick)canvas.addEventListener('click',pick);
    if(window.ResizeObserver){sizeObserver=new ResizeObserver(size);sizeObserver.observe(canvas);}else window.addEventListener('resize',size);
    if(window.IntersectionObserver){observer=new IntersectionObserver(([entry])=>{seen=entry.isIntersecting;visibility();});observer.observe(canvas);}
    document.addEventListener('visibilitychange',visibility);rm.addEventListener?.('change',motion);wake();
    return {setIndex,
      setPointer(x,y){if(!rm.matches){tx=clamp(+x||0,-1,1);ty=clamp(+y||0,-1,1);wake();}},
      setWarp(v){warpGoal=rm.matches?0:clamp(+v||0,0,1);wake();},
      setEnergy(v){eGoal=rm.matches?0:clamp(+v||0,0,1);if(!rm.matches)wake();},
      setActive(v){active=!!v;visibility();},draw(){if(!dead)drawScene();},
      destroy(){dead=true;cancelAnimationFrame(raf);observer?.disconnect();sizeObserver?.disconnect();
        window.removeEventListener('resize',size);document.removeEventListener('visibilitychange',visibility);rm.removeEventListener?.('change',motion);
        canvas.removeEventListener('click',pick);relays.forEach(([img,fn])=>img.removeEventListener('load',fn));textures.length=0;hits.length=0;}
    };
  };
})();
