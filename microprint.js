// A two-scale photograph. Every cell contains a real exposure from the same roll.
window.createMicroprint = function(canvas, images) {
  const c=canvas.getContext('2d'); if(!c) return null;
  const make=(w,h)=>{const a=document.createElement('canvas');a.width=w;a.height=h;return a;};
  let page=null, img=null, sheet=null, spot=[.53,.39], active=false, ready=false, key=-1, dpr=1;
  const tiles=()=>{if(sheet)return sheet;
    if(images.some(x=>!x.complete||!x.naturalWidth))return null;
    const a=make(64*images.length,64),g=a.getContext('2d');if(!g)return null;
    images.forEach((im,i)=>{const z=Math.min(im.naturalHeight,im.naturalWidth);
      g.drawImage(im,(im.naturalWidth-z)/2,(im.naturalHeight-z)*.34,z,z,i*64,0,64,64);});
    return sheet=a;
  };
  function build(){
    const s=tiles();if(!img||!s)return false;
    const ratio=img.naturalWidth/img.naturalHeight,cols=Math.max(9,Math.round(36*Math.min(1,ratio))),rows=Math.max(9,Math.round(cols/ratio)),u=48;
    const tiny=make(cols,rows),t=tiny.getContext('2d',{willReadFrequently:true});t.drawImage(img,0,0,cols,rows);
    const bytes=t.getImageData(0,0,cols,rows).data;
    page=make(cols*u,rows*u);const g=page.getContext('2d');
    for(let n=0;n<cols*rows;n++){const x=n%cols,y=Math.floor(n/cols),b=n*4;
      const tile=(n*17+Math.floor(n/27)*5+key+27)%27;
      g.drawImage(s,tile*64,0,64,64,x*u,y*u,u,u);
      g.fillStyle='rgba('+bytes[b]+','+bytes[b+1]+','+bytes[b+2]+',.74)';g.fillRect(x*u,y*u,u,u);
    }
    return true;
  }
  function paint(){
    if(!active)return;try{if(!page&&!build())return;}catch{return;}
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    dpr=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
    const phone=w<700,scale=Math.min((phone?w*.64:w*.38)/page.width,(phone?h*.44:h*.60)/page.height),pw=page.width*scale,ph=page.height*scale,x=(w-pw)*.5,y=h*.48-ph*.5;
    c.shadowColor='#080611';c.shadowBlur=18;c.drawImage(page,x,y,pw,ph);c.shadowBlur=0;c.strokeStyle='#e3c9b3';c.lineWidth=1;c.strokeRect(x-.5,y-.5,pw+1,ph+1);
    const fx=x+spot[0]*pw,fy=y+spot[1]*ph,r=Math.max(38,Math.min(w*(phone?.127:.069),83)),lx=Math.max(r+8,Math.min(w-r-8,x+pw+r*.45)),ly=Math.max(r+8,Math.min(y+ph-r*.35,fy));
    c.strokeStyle='#ffe0b6';c.beginPath();c.arc(fx,fy,7,0,2*Math.PI);c.stroke();c.beginPath();c.moveTo(fx+7,fy);c.lineTo(lx,ly);c.stroke();
    c.save();c.beginPath();c.arc(lx,ly,r,0,2*Math.PI);c.clip();c.fillStyle='#1f1527';c.fillRect(lx-r,ly-r,r*2,r*2);
    // Inside the loupe the tint is lifted: the individual source photographs become legible.
    const span=3.25,px=spot[0]*page.width/48,py=spot[1]*page.height/48,R=r*2/span,cols=page.width/48,rows=page.height/48;
    for(let ty=Math.floor(py-span);ty<=Math.ceil(py+span);ty++)for(let tx=Math.floor(px-span);tx<=Math.ceil(px+span);tx++){
      if(tx<0||ty<0||tx>=cols||ty>=rows)continue;const n=ty*cols+tx,k=(n*17+Math.floor(n/27)*5+key+27)%27;
      c.drawImage(sheet,k*64,0,64,64,lx+(tx-px)*R,ly+(ty-py)*R,R-.65,R-.65);}
    c.restore();c.lineWidth=2;c.strokeStyle='#ffe4b9';c.beginPath();c.arc(lx,ly,r,0,2*Math.PI);c.stroke();
    ready=true;canvas.parentElement.parentElement.dataset.print='ready';
  }
  return {setPhoto(im,i){img=im;key=i;page=null;ready=false;paint();},activate(on){active=on;canvas.hidden=!on;if(on)paint();},pointer(x,y){spot=[Math.max(.05,Math.min(.95,.5+x*.83)),Math.max(.05,Math.min(.95,.5+y*.93))];paint();},refresh:paint,isReady(){return ready;}};
};
