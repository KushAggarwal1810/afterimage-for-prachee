/* Portrait colours lifted into a tilted, flared whirlpool. UVs stay attached
   to their particles, so the very same grains find their way home on release. */
(() => {
  'use strict';
  const TAU = Math.PI * 2, clamp = (x, a=0, b=1) => Math.min(b, Math.max(a, x));
  const cssSize = (w,h,im) => {
    const aspect = im.naturalWidth / im.naturalHeight, small = w < 700;
    const width = Math.min(w * (small ? .58 : .31), h * (small ? .50 : .60) * aspect);
    return [width, width / aspect];
  };
  const vHead = `
    precision highp float;
    uniform vec2 resolution, sizeA, sizeB, pointer;
    uniform mediump float mixT, warp; uniform float time, energy, seed, dpr;
    const float tau=6.28318530718;
    vec2 project(vec2 p) {return vec2(2.*p.x/resolution.x, .04-2.*p.y/resolution.y);}
    float grain(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*4375.5453);}
    float strength(){return max(warp, sin(3.14159265*mixT)*.99);}
    // z>0 is the front lip. The asymmetric axis also gives the tiny outlet a curl.
    vec3 funnel(float u,float a,float shell){
      float small=1.-smoothstep(600.,760.,resolution.x);
      float rx=min(resolution.x*mix(.24,.355,small),resolution.y*.39);
      float ht=resolution.y*mix(.49,.39,small);
      float rr=(.025+.975*pow(max(0.,1.-u),1.85))*shell;
      float z=cos(a), x=sin(a)*rr*rx;
      float sway=u*u*(.25+.095*sin(time*.27+u*5.));
      vec2 p=vec2(x+rx*sway+pointer.x*z*rr*rx*.055,
        (u-.48)*ht+z*rr*rx*.32-x*.105+pointer.y*z*rr*rx*.04);
      return vec3(p,z);
    }
  `;
  const quadV = vHead + `
    attribute vec2 uv; varying mediump vec2 tex;
    void main(){tex=uv; gl_Position=vec4(project((uv-.5)*mix(sizeA,sizeB,mixT)), 0.,1.);}
  `;
  const quadF = `
    precision mediump float; varying vec2 tex; uniform sampler2D fromTex,toTex;
    uniform float mixT,warp; uniform vec2 grid;
    float hash(vec2 p){return fract(17.*fract(dot(p,vec2(.0433,.1179)))*fract(dot(p,vec2(.071,.0327))));}
    void main(){
      float s=max(warp,sin(mixT*3.14159)*.99);
      float threshold=.12+.48*(.7*tex.x+.3*(1.-tex.y))+.16*hash(floor(tex*grid));
      float lifted=smoothstep(threshold-.09,threshold+.07,s);
      vec3 rgb=mix(texture2D(fromTex,tex).rgb,texture2D(toTex,tex).rgb,smoothstep(.35,.65,mixT));
      rgb+=vec3(.23,.115,.04)*4.*lifted*(1.-lifted);
      gl_FragColor=vec4(rgb,1.-lifted);
    }
  `;
  const cloudV = vHead + `
    attribute vec4 grainInfo;
    varying mediump vec2 tex; varying mediump float opacity,depth,edge,phase;
    void main(){
      vec2 uv=grainInfo.xy; tex=uv; float r=grainInfo.z, k=grainInfo.w;
      float s=strength(), threshold=.08+.46*(uv.x*.7+(1.-uv.y)*.3)+.15*r;
      float take=smoothstep(threshold-.08,threshold+.32,s);
      float t=pow(uv.y,1.30), shell=.92+.13*r, spin=time*.52+seed*.045;
      float wave=(2.65*t+(floor(k*3.)+.66*(uv.x-.5))/3.)*tau+spin;
      float tracer=0.,fade=1.;
      if(r<.14){ t=.022*uv.y; wave=uv.x*tau+spin; shell=.98+.035*k; }
      else if(r>.86){
        // A smaller current actually runs from the lip to the outlet.
        t=fract(uv.y+time*.105); fade=mix(1.,smoothstep(0.,.07,t)*(1.-smoothstep(.92,1.,t)),take);
        wave=(2.65*t+(floor(k*3.)+.28*(uv.x-.5))/3.)*tau+spin; tracer=.68;
      }
      vec3 flow=funnel(t,wave+(1.-take)*1.8,shell); depth=flow.z;
      vec2 film=(uv-.5)*mix(sizeA,sizeB,mixT);
      vec2 axis=mix(film,flow.xy,take);
      float arc=sin(take*3.14159265);
      axis+=arc*vec2((uv.y-.5)*sizeB.y*.25,-(uv.x-.5)*sizeB.x*.25);
      opacity=smoothstep(.015,.23,take)*(.62+.30*flow.z)*fade;
      edge=arc; phase=take*max(tracer,max((1.-smoothstep(0.,.055,t))*.50,smoothstep(.78,.97,t)));
      gl_Position=vec4(project(axis),0.,1.);
      gl_PointSize=dpr*clamp((1.1+1.05*r+.5*energy+.8*arc)*(.98+.23*flow.z)*(1.-.25*t*take),1.,4.1);
    }
  `;
  const cloudF = `
    precision mediump float; varying vec2 tex; varying float opacity,depth,edge,phase;
    uniform sampler2D fromTex,toTex; uniform float mixT;
    void main(){
      float d=distance(gl_PointCoord,vec2(.5))*2.; if(d>1.) discard;
      vec3 rgb=mix(texture2D(fromTex,tex).rgb,texture2D(toTex,tex).rgb,mixT);
      rgb=rgb*(.94+.23*depth)+vec3(.18,.12,.19)+vec3(.39,.19,.05)*phase+vec3(.16,.10,.08)*edge;
      gl_FragColor=vec4(rgb,(1.-smoothstep(.42,1.,d))*opacity);
    }
  `;
  const lineV = vHead + `
    attribute vec3 lineInfo; varying mediump float alpha, branch;
    void main(){
      float v=lineInfo.x,id=lineInfo.y,t=v;
      float a=(2.65*t+id/3.)*tau+time*.52+seed*.045;
      if(id>=3.){t=id<4.?0.:(id<5.?.028:.955);a=v*tau;}
      vec3 flow=funnel(t,a,.995);
      branch=id>=3.?1.:id/3.;
      alpha=(.24+.15*flow.z)*smoothstep(.58,.98,strength())*(id<3.?.72:1.);
      gl_Position=vec4(project(flow.xy),0.,1.);
    }
  `;
  const lineF='precision mediump float;varying float alpha,branch;void main(){gl_FragColor=vec4(mix(vec3(.62,.78,1.),vec3(1.,.55,.29),branch),alpha);}';

  function makeGPU(c){
    const g=c.getContext('webgl',{alpha:true,antialias:false,preserveDrawingBuffer:false,premultipliedAlpha:true,depth:false,stencil:false});
    if(!g)return null;
    const programs=[],buffers=[],textures=new Set(),uniforms=['resolution','sizeA','sizeB','pointer','grid','mixT','warp','time','energy','seed','dpr','fromTex','toTex'];
    const compile=(kind,src)=>{const s=g.createShader(kind);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS)){const m=g.getShaderInfoLog(s);g.deleteShader(s);throw Error(m);}return s;};
    function pipeline(v,f,attrib,dim,data){
      const vs=compile(g.VERTEX_SHADER,v), fs=compile(g.FRAGMENT_SHADER,f), p=g.createProgram();
      g.attachShader(p,vs);g.attachShader(p,fs);g.linkProgram(p);g.deleteShader(vs);g.deleteShader(fs);
      if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
      programs.push(p);const buf=g.createBuffer();buffers.push(buf);g.bindBuffer(g.ARRAY_BUFFER,buf);
      g.bufferData(g.ARRAY_BUFFER,new Float32Array(data),g.STATIC_DRAW);
      return {p,buf,dim,at:g.getAttribLocation(p,attrib),u:Object.fromEntries(uniforms.map(k=>[k,g.getUniformLocation(p,k)]))};
    }
    const isSmall=c.clientWidth<700, cols=isSmall?87:124,rows=isSmall?116:154,points=[],curves=[];
    let random=63741; const rand=()=>((random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296);
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)points.push((i+.15+.7*rand())/cols,(j+.15+.7*rand())/rows,rand(),rand());
    for(let b=0;b<6;b++)for(let j=0;j<144;j++)curves.push(j/143,b,0);
    const quad=pipeline(quadV,quadF,'uv',2,[0,0,1,0,0,1,1,1]);
    const cloud=pipeline(cloudV,cloudF,'grainInfo',4,points), lines=pipeline(lineV,lineF,'lineInfo',3,curves);
    let prev=null,next=null;
    function dispose(t){if(t&&textures.delete(t))g.deleteTexture(t);}
    function photo(img,instant){
      const t=g.createTexture(); textures.add(t);g.bindTexture(g.TEXTURE_2D,t);
      for (const w of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,w,g.CLAMP_TO_EDGE);
      for (const w of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,w,g.LINEAR);
      try{g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img);}
      catch(err){dispose(t);throw err;}
      if(prev!==next)dispose(prev);
      if(instant&&next)dispose(next);
      prev=instant||!next?t:next; next=t;
    }
    function draw(s){
      if(!prev||!next||g.isContextLost())return false;
      g.viewport(0,0,c.width,c.height);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);
      g.enable(g.BLEND);g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA);
      g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,prev);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,next);
      function bind(o){g.useProgram(o.p);g.bindBuffer(g.ARRAY_BUFFER,o.buf);g.enableVertexAttribArray(o.at);g.vertexAttribPointer(o.at,o.dim,g.FLOAT,false,0,0);
        const u=o.u;g.uniform2f(u.resolution,s.w,s.h);g.uniform2fv(u.sizeA,s.a);g.uniform2fv(u.sizeB,s.b);g.uniform2fv(u.pointer,s.pos);
        g.uniform2f(u.grid,cols,rows);for(const n of ['mixT','warp','time','energy','seed','dpr'])g.uniform1f(u[n],s[n]);g.uniform1i(u.fromTex,0);g.uniform1i(u.toTex,1);}
      bind(quad);g.drawArrays(g.TRIANGLE_STRIP,0,4);g.disableVertexAttribArray(quad.at);
      if(s.warp>.005||s.mixT<.999){bind(lines);for(let l=0;l<6;l++)g.drawArrays(g.LINE_STRIP,l*144,144);g.disableVertexAttribArray(lines.at);
        bind(cloud);g.drawArrays(g.POINTS,0,cols*rows);g.disableVertexAttribArray(cloud.at);}
      return true;
    }
    return {photo,draw,dispose(){for(const t of textures)g.deleteTexture(t);textures.clear();programs.forEach(p=>g.deleteProgram(p));buffers.forEach(b=>g.deleteBuffer(b));}};
  }

  // Canvas 2D still carries colours from both real photographs when the GPU is unavailable.
  function make2D(c){
    const ctx=c.getContext('2d',{alpha:true});if(!ctx)return null;
    const probe=document.createElement('canvas'),p=probe.getContext('2d',{willReadFrequently:true});if(!p)return null;
    probe.width=46;probe.height=58;
    let a,b;const dots=Array.from({length:46*58},(_,i)=>{const x=(i%46+.5)/46,y=(Math.floor(i/46)+.5)/58;
      return {x,y,u:y**1.3,k:((Math.imul(i+9,1597334677)>>>0)%2011)/2011,r:((Math.imul(i+3,2654435761)>>>0)%1801)/1801};});
    function photo(img,instant){p.drawImage(img,0,0,46,58);const bytes=p.getImageData(0,0,46,58).data;let colors=[];
      for(let i=0;i<bytes.length;i+=4)colors.push('rgb('+bytes[i]+','+bytes[i+1]+','+bytes[i+2]+')');
      const pic={img,colors};a=instant||!b?pic:b;b=pic;}
    function draw(s){if(!b)return false;
      const {w,h,dpr,mixT:m,warp,energy,time,seed,pos}=s;ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
      const cx=w*.5,cy=h*.48,rate=Math.max(warp,Math.sin(m*Math.PI)*.99),fw=s.a[0]*(1-m)+s.b[0]*m,fh=s.a[1]*(1-m)+s.b[1]*m;
      const rx=Math.min(w*(w<700?.355:.24),h*.39),ht=h*(w<700?.39:.49),alpha=clamp(1-rate*1.55),spin=time*.52+seed*.045;
      let fx,fy,depth;
      function project(u,angle,shell){
        const rr=(.025+.975*Math.pow(1-u,1.85))*shell,xx=Math.sin(angle)*rr*rx;
        depth=Math.cos(angle);
        fx=xx+rx*u*u*(.25+.095*Math.sin(time*.27+u*5))+pos[0]*depth*rr*rx*.055;
        fy=(u-.48)*ht+depth*rr*rx*.32-xx*.105+pos[1]*depth*rr*rx*.04;
      }
      if(alpha>.001){ctx.globalAlpha=(1-m)*alpha;if(m<1)ctx.drawImage(a.img,cx-fw/2,cy-fh/2,fw,fh);ctx.globalAlpha=m*alpha;if(m>0)ctx.drawImage(b.img,cx-fw/2,cy-fh/2,fw,fh);}
      if(rate>.56){ctx.lineWidth=1;for(let j=0;j<6;j++){
        ctx.beginPath();for(let n=0;n<=90;n++){const v=n/90,u=j<3?v:j===3?0:j===4?.028:.955;
          project(u,j<3?(2.65*u+j/3)*TAU+spin:v*TAU,.995);
          if(n)ctx.lineTo(cx+fx,cy+fy);else ctx.moveTo(cx+fx,cy+fy);}
        ctx.globalAlpha=(rate-.56)*.55;ctx.strokeStyle=j<3?'#ddb3ce':'#ffce94';ctx.stroke();
      }}
      if(rate>.005){for(let i=0;i<dots.length;i++){const {x,y,r,u,k}=dots[i],v=clamp((rate-.04-.24*x-.13*(1-y)-r*.08)/.45);
        if(!v)continue;const q=v*v*(3-2*v);let t=u,ang=(2.65*t+(Math.floor(k*3)+.66*(x-.5))/3)*TAU+spin,shell=.92+.13*r,fade=1;
        if(r<.14){t=.022*y;ang=x*TAU+spin;shell=.98+.035*k;}
        else if(r>.86){t=(y+time*.105)%1;ang=(2.65*t+(Math.floor(k*3)+.28*(x-.5))/3)*TAU+spin;fade=1-q+q*clamp(t/.07)*clamp((1-t)/.08);}
        project(t,ang+(1-q)*1.8,shell);const arc=Math.sin(q*Math.PI);
        const px=cx+(x-.5)*fw*(1-q)+fx*q+arc*(y-.5)*fh*.25,py=cy+(y-.5)*fh*(1-q)+fy*q-arc*(x-.5)*fw*.25;
        ctx.globalAlpha=clamp((.36+q*(.37+.24*depth))*fade);ctx.fillStyle=(r<m?b:a).colors[i];
        const size=(1.35+1.1*r+.5*energy)*(1-.24*t*q);ctx.fillRect(px,py,size,size);
        if(q>.65&&t>.91&&k>.6){ctx.globalAlpha=.48*fade;ctx.fillStyle='#ffcf91';ctx.fillRect(px,py,size*.75,size*.75);}
      }}ctx.globalAlpha=1;return true;}
    return {photo,draw,dispose(){a=b=null;}};
  }

  window.createPrismPortrait=(canvas,imgElement)=>{
    const noop=()=>{},empty={setPhoto:noop,setWarp:noop,setPointer:noop,setEnergy:noop,setActive:noop,destroy:noop};
    if(!canvas)return empty;
    let backend=null,prev=null,current=null,idx=0,active=true,dead=false,lost=false,failed=false,frame=0,last=0;
    const mq=matchMedia('(prefers-reduced-motion: reduce)'),pos=[0,0],target=[0,0];
    let targetWarp=0,warp=0,energy=0,started=0,age=0,w=0,h=0,dpr=1;
    canvas.dataset.rendering='false';
    const mark=(on)=>{const v=on?'true':'false';if(canvas.dataset.rendering!==v)canvas.dataset.rendering=v;};
    function build(){
      if(backend||failed||lost||mq.matches||dead)return;
      try{backend=makeGPU(canvas)||make2D(canvas);}catch{backend=null;}
      if(!backend){failed=true;mark(false);}
    }
    function queue(){if(!frame&&active&&!document.hidden&&!dead&&!lost&&!failed&&!mq.matches&&current)frame=requestAnimationFrame(draw);}
    function resize(){w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;
      dpr=Math.min(devicePixelRatio||1,w<700?1.5:1.55);const nw=Math.round(w*dpr),nh=Math.round(h*dpr);
      if(canvas.width!==nw)canvas.width=nw;if(canvas.height!==nh)canvas.height=nh;queue();}
    function draw(now){frame=0;if(!active||document.hidden||dead||mq.matches||lost||!backend||!current){mark(false);return;}
      if(!w||!h){resize();if(!w||!h)return;}
      const dt=last?Math.min(.085,Math.max(0,(now-last)/1000)):.016; last=now;age+=dt;
      const eased=1-Math.exp(-dt*8.6);
      warp+=(targetWarp-warp)*eased;if(Math.abs(targetWarp-warp)<.001)warp=targetWarp;
      pos[0]+=(target[0]-pos[0])*eased;pos[1]+=(target[1]-pos[1])*eased;
      const raw=started?clamp((now-started)/1450):1, mixT=raw*raw*(3-2*raw);
      try{mark(backend.draw({w,h,dpr,a:cssSize(w,h,prev||current),b:cssSize(w,h,current),mixT,warp,energy,time:age,seed:idx,pos}));}
      catch{failed=true;mark(false);return;}
      if(raw<1||warp>.001||targetWarp>.001)queue();
    }
    function setPhoto(im,i,instant=false){if(!im||!im.naturalWidth||!im.naturalHeight||dead)return;
      if(current===im&&idx===i)return;
      prev=current||im;current=im;idx=i||0;
      if(mq.matches){mark(false);return;}build();if(!backend)return;
      try{const first=prev===im||instant;backend.photo(im,first);started=first?0:performance.now();queue();}
      catch{mark(false);failed=true;}}
    function stop(){cancelAnimationFrame(frame);frame=0;last=0;}
    function policy(){if(mq.matches){stop();mark(false);targetWarp=warp=0;}else restore();}
    function restore(){if(dead||mq.matches||lost)return;build();if(!backend||!current)return;
      try{backend.photo(current,true);prev=current;started=0;queue();}catch{failed=true;mark(false);}}
    function visibility(){if(document.hidden)stop();else queue();}
    function contextLost(e){e.preventDefault();lost=true;backend=null;stop();mark(false);}
    function contextRestored(){lost=false;failed=false;restore();}
    const ro=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;ro?.observe(canvas);
    window.addEventListener('resize',resize);mq.addEventListener?.('change',policy);
    document.addEventListener('visibilitychange',visibility);canvas.addEventListener('webglcontextlost',contextLost);canvas.addEventListener('webglcontextrestored',contextRestored);
    resize();
    return {setPhoto,setWarp(n){targetWarp=clamp(Number(n)||0);queue();},setPointer(x,y){target[0]=clamp(Number(x)||0,-1,1);target[1]=clamp(Number(y)||0,-1,1);if(warp>.001)queue();},
      setEnergy(n){energy=clamp(Number(n)||0);},setActive(on){active=!!on;if(active)queue();else{stop();mark(false);}},
      destroy(){dead=true;stop();mark(false);ro?.disconnect();window.removeEventListener('resize',resize);mq.removeEventListener?.('change',policy);
        document.removeEventListener('visibilitychange',visibility);canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',contextRestored);backend?.dispose();backend=prev=current=null;}};
  };
})();
