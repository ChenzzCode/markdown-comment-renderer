'use strict';
const {randomBytes}=require('node:crypto');

function client() {
  const api=acquireVsCodeApi();
  const main=document.querySelector('main');
  const lock=document.querySelector('#mode');
  lock.onclick=()=>api.postMessage({type:'toggle'});
  let key;
  function chart(img,index,state,revision) {
    const figure=document.createElement('figure');
    const bar=document.createElement('nav');
    const view=document.createElement('div');
    const label=document.createElement('output');
    img.replaceWith(figure);
    figure.append(bar,view);
    view.append(img);
    function button(title,fn) {
      const b=document.createElement('button');
      b.textContent=title;
      b.onclick=fn;
      bar.append(b);
    }
    let zoom=state?.zoom||0;
    function resize(next) {
      const x=(view.scrollLeft+view.clientWidth/2)/view.scrollWidth;
      const y=(view.scrollTop+view.clientHeight/2)/view.scrollHeight;
      zoom=next?Math.min(8,Math.max(.25,next)):0;
      img.style.width=zoom?img.naturalWidth*zoom+'px':'auto';
      img.style.maxWidth=zoom?'none':'100%';
      img.style.maxHeight=zoom?'none':'68vh';
      label.textContent=Math.round(img.width/img.naturalWidth*100)+'%';
      view.scrollLeft=x*view.scrollWidth-view.clientWidth/2;
      view.scrollTop=y*view.scrollHeight-view.clientHeight/2;
      figure.zoom=zoom;
    }
    const scale=f=>resize((zoom||img.width/img.naturalWidth)*f);
    button('−',()=>scale(.8));
    bar.append(label);
    button('+',()=>scale(1.25));
    button('Fit',()=>resize(0));
    button('100%',()=>resize(1));
    for (const format of ['SVG','PNG']) button(format,async()=>{
      try {
        await img.decode();
        let data;
        if (format==='PNG') {
          const canvas=document.createElement('canvas');
          const ratio=Math.min(2,4096/Math.max(img.naturalWidth,img.naturalHeight));
          canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
          data=canvas.toDataURL();
        }
        api.postMessage({type:'export',format,index,revision,data});
      } catch {label.textContent='Export failed';}
    });
    img.draggable=false;
    view.ondblclick=()=>resize(zoom?0:Math.max(1,2*img.width/img.naturalWidth));
    view.onwheel=e=>{
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      scale(e.deltaY<0?1.25:.8);
    };
    view.onpointerdown=e=>{
      if(e.button!==0)return;
      view.setPointerCapture(e.pointerId);
      const x=e.clientX+view.scrollLeft,y=e.clientY+view.scrollTop;
      view.onpointermove=m=>view.scrollTo(x-m.clientX,y-m.clientY);
    };
    view.onlostpointercapture=()=>{view.onpointermove=null;};
    img.decode().then(()=>{
      resize(zoom);
      view.scrollTo(state?.x||0,state?.y||0);
    }).catch(()=>{label.textContent='Image unavailable';});
    figure.reflow=()=>{if(!zoom && img.naturalWidth) resize(0);};
  }
  window.onresize=()=>main.querySelectorAll('figure').forEach(f=>f.reflow());
  window.onmessage=({data})=>{
    if(data.type!=='preview')return;
    lock.textContent=data.follow?'Following cursor · Lock':'Locked · Follow cursor';
    if(typeof data.body!=='string')return;
    const same=key===data.key;
    key=data.key;
    const top=same?window.scrollY:0;
    const states=same?Array.from(main.querySelectorAll('figure'),f=>({
      zoom:f.zoom,x:f.lastChild.scrollLeft,y:f.lastChild.scrollTop
    })):[];
    const tpl=document.createElement('template');
    tpl.innerHTML=data.body;
    // Only inert Markdown elements and locally generated image slots enter the live DOM.
    const allowed=new Set('p br em strong del s b i u sup sub hr h1 h2 h3 h4 h5 h6 pre code ul ol li blockquote table thead tbody tr th td span div a img details summary'.split(' '));
    for(const el of tpl.content.querySelectorAll('*')) {
      if(!allowed.has(el.localName)||el.namespaceURI!=='http://www.w3.org/1999/xhtml'){
        el.replaceWith(el.textContent);
        continue;
      }
      const src=el.getAttribute('src'),href=el.getAttribute('href');
      const width=el.getAttribute('width');
      for(const a of [...el.attributes])el.removeAttribute(a.name);
      if(el.localName==='a' && /^https?:\/\//i.test(href))el.href=href;
      if(el.localName==='img'){
        if(!data.images.includes(src)){el.remove();continue;}
        el.src=src;
        if(width)el.dataset.chart='yes';
        if(el.parentElement?.childNodes.length===1)el.className='display';
      }
    }
    main.replaceChildren(tpl.content);
    main.querySelectorAll('img[data-chart]').forEach(img=>chart(img,data.charts.indexOf(img.src),states.shift(),data.revision));
    window.scrollTo(0,top);
  };
  api.postMessage({type:'ready'});
}

function shell(){
  const nonce=randomBytes(18).toString('hex');
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'">
<style>
body{font:var(--vscode-font-size) var(--vscode-font-family);line-height:1.6;padding:0 16px 18px;color:var(--vscode-editor-foreground);overflow-wrap:anywhere}
header{position:sticky;top:0;z-index:1;background:var(--vscode-editor-background);padding:8px 0;border-bottom:1px solid var(--vscode-panel-border)}
button{font:inherit;color:var(--vscode-button-secondaryForeground);background:var(--vscode-button-secondaryBackground);border:0;padding:3px 9px;border-radius:4px;cursor:pointer}
button:hover{background:var(--vscode-button-secondaryHoverBackground)}
figure{margin:12px 0;border:1px solid var(--vscode-panel-border)}
nav{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:5px;padding:6px}
figure>div{overflow:auto;max-height:68vh;cursor:grab;touch-action:none;user-select:none}
figure>div:active{cursor:grabbing}
img{max-width:100%;height:auto;vertical-align:middle}
img.display,figure img{display:block;margin:12px auto}
pre{overflow:auto;padding:12px;background:var(--vscode-textCodeBlock-background)}
table{border-collapse:collapse}td,th{padding:5px 12px;border:1px solid var(--vscode-panel-border)}
</style></head><body><header><button id="mode">Comment Preview</button></header><main></main>
<script nonce="${nonce}">(${client.toString()})();</script></body></html>`;
}
module.exports={shell};
