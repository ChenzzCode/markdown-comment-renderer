'use strict';
// Small offline renderer for common diagrams when the optional npm renderer is absent.
const xml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const widthOf = s => [...s].reduce((sum,c) => sum + (c.codePointAt(0) > 255 ? 15 : 8.5), 0);
const check = (ok, message = 'Use the side preview for this syntax') => { if (!ok) throw new Error(message); };

function canvas(dark) {
  const fg = dark ? '#ebf1fc' : '#122743', bg = dark ? '#202632' : '#f8fafc';
  const stroke = dark ? '#91abc7' : '#526984', accent = dark ? '#64dbc9' : '#08796c';
  const fill = dark ? '#2b3d56' : '#e6effc', decision = dark ? '#164542' : '#d6f6ee';
  const parts = [];
  function path(d, dashed=false, arrow=true) {
    parts.push('<path d="'+d+'" fill="none" stroke="'+stroke+'" stroke-width="1.5" '+
      (dashed ? 'stroke-dasharray="5 4" ' : '') + (arrow ? 'marker-end="url(#tip)"' : '') + '/>');
  }
  function text(x,y,label,small=false) {
    if (!label) return;
    if (small) {
      const w = widthOf(label)+8;
      parts.push('<rect x="'+(x-w/2)+'" y="'+(y-10)+'" width="'+w+'" height="20" rx="5" fill="'+bg+'"/>');
    }
    parts.push('<text x="'+x+'" y="'+(y+(small?4.5:5))+'" text-anchor="middle" font-size="'+
      (small?13:14)+'" fill="'+(small?accent:fg)+'">'+xml(label)+'</text>');
  }
  function node({x,y,w,h,label,kind}) {
    if (kind === 'dot') {
      parts.push('<circle cx="'+x+'" cy="'+y+'" r="7" fill="'+accent+'"/>');
      return;
    }
    if (kind === 'choice') {
      parts.push('<polygon points="'+[x,y-h/2,x+w/2,y,x,y+h/2,x-w/2,y].join(' ')+
        '" fill="'+decision+'" stroke="'+accent+'" stroke-width="1.5"/>');
    } else {
      parts.push('<rect x="'+(x-w/2)+'" y="'+(y-h/2)+'" width="'+w+'" height="'+h+
        '" rx="'+(kind==='pill'?h/2:8)+'" fill="'+fill+'" stroke="'+stroke+'"/>');
    }
    text(x,y,label);
  }
  function finish(w,h) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+
      '" font-family="Segoe UI, Microsoft YaHei, Noto Sans CJK SC, sans-serif"><defs>'+
      '<marker id="tip" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">'+
      '<path d="M0 0L7 3.5L0 7Z" fill="'+stroke+'"/></marker></defs>'+
      '<rect width="100%" height="100%" rx="10" fill="'+bg+'"/>'+parts.join('')+'</svg>';
  }
  return { node, path, text, finish };
}

function sequence(rows, pen) {
  const actors = new Map(), messages = [];
  const add = id => { if (!actors.has(id)) actors.set(id,id); };
  for (const line of rows) {
    const decl = /^(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/.exec(line);
    if (decl) { actors.set(decl[1], decl[2] || decl[1]); continue; }
    const m = /^([^\s:-]+)\s*(--?>>?)\s*([^\s:]+)\s*:\s*(.+)$/.exec(line);
    check(m && m[1] !== m[3]);
    add(m[1]); add(m[3]);
    messages.push({from:m[1], to:m[3], dashed:m[2].startsWith('--'), label:m[4]});
  }
  check(messages.length && actors.size<=8 && messages.length<=35);
  const step = Math.ceil(Math.max(130, ...[...actors.values()].map(t=>widthOf(t)+48),
    ...messages.map(m=>widthOf(m.label)+26)));
  const h = messages.length*54+76, xs = new Map();
  for (const [id,label] of actors) {
    const x = (xs.size+.5)*step;
    xs.set(id,x);
    pen.path('M'+x+' 48V'+(h-12),true,false);
    pen.node({x,y:30,w:step-22,h:36,label});
  }
  messages.forEach((m,i)=>{
    const a = xs.get(m.from), b = xs.get(m.to), y = i*54+94;
    pen.path('M'+a+' '+y+'H'+b,m.dashed);
    pen.text((a+b)/2,y-15,m.label,true);
  });
  return pen.finish(step*actors.size,h);
}

function graph(rows, dir, state, pen) {
  const nodes = new Map(), links = [];
  function parseNode(raw, source) {
    const str = raw.trim();
    const dot = state && str === '[*]';
    const match = /^([\p{L}\p{N}_-]+)(.*)$/u.exec(str);
    check(dot || match);
    const id = dot ? (source ? '@start' : '@end') : match[1];
    const suffix = dot ? '' : match[2].trim();
    if (nodes.has(id) && !suffix) return nodes.get(id);
    let kind = dot ? 'dot' : 'box', label = id;
    if (suffix) {
      const shape = [['([','])','pill'],['[',']','box'],['{','}','choice'],['(',')','pill']]
        .find(([l,r])=>suffix.startsWith(l) && suffix.endsWith(r));
      check(shape);
      label = suffix.slice(shape[0].length,-shape[1].length).trim().replace(/^"(.*)"$/,'$1');
      kind = shape[2];
    }
    const w = dot ? 14 : Math.ceil(Math.max(78, widthOf(label)*(kind==='choice'?1.6:1)+36));
    const n = nodes.get(id) || {id, level:0, children:[]};
    Object.assign(n,{label,kind,w,h:dot?14:kind==='choice'?62:36});
    nodes.set(id,n);
    return n;
  }
  for (const row of rows) {
    const parts = row.split(/\s*-->\s*/);
    check(parts.length>1 || !state);
    let a = parseNode(parts.shift(),true);
    for (let segment of parts) {
      let label = '';
      if (state) {
        const colon = segment.indexOf(':');
        if (colon>=0) { label = segment.slice(colon+1).trim(); segment = segment.slice(0,colon); }
      } else if (segment.startsWith('|')) {
        const end = segment.indexOf('|',1);
        check(end>0);
        label=segment.slice(1,end); segment=segment.slice(end+1);
      }
      const b = parseNode(segment,false);
      const link = {a,b,label};
      a.children.push(link); links.push(link); a=b;
    }
  }
  check(nodes.size>0 && nodes.size<=50 && links.length<=65);
  // Remove DFS back edges from rank calculation. Draw them in dedicated outer lanes.
  const order = [];
  function visit(n) {
    if (n.done) return;
    n.active = true;
    for (const e of n.children) {
      if (e.b.active) e.back=true;
      else visit(e.b);
    }
    n.active=false; n.done=true; order.push(n);
  }
  for (const n of nodes.values()) visit(n);
  for (const n of order.reverse()) {
    for (const e of n.children) if (!e.back) e.b.level=Math.max(e.b.level,n.level+1);
  }
  const lr = dir==='LR' || dir==='RL', reverse=dir==='BT' || dir==='RL';
  const major = lr?'w':'h', minor = lr?'h':'w';
  const layers = [];
  for (const n of nodes.values()) (layers[n.level] ||= []).push(n);
  const gap = lr ? Math.max(52,...links.map(e=>widthOf(e.label)+34)) : 42;
  const spans = layers.map(layer=>layer.reduce((s,n)=>s+n[minor]+32,-32));
  const across = Math.max(...spans)+42;
  let length = 16;
  layers.forEach((layer,i)=>{
    const depth = Math.max(...layer.map(n=>n[major]));
    let pos = (across-spans[i])/2;
    for (const n of layer) {
      n.u = length + depth/2; n.v = pos+n[minor]/2;
      pos+=n[minor]+32;
    }
    length+=depth+gap;
  });
  length+=16-gap;
  function xy(u,v) {
    if (reverse) u=length-u;
    return lr?[u,v]:[v,u];
  }
  function pt(u,v) {return xy(u,v).join(' ');}
  let extent = across;
  const labels = [];
  for (const {a,b,label,back} of links) {
    if (back || b.level>a.level+1) {
      const pad = lr ? 14 : Math.ceil(widthOf(label)/2)+8;
      const lane = extent+pad;
      extent=lane+pad+6;
      const du = a===b ? 9 : 0;
      pen.path('M'+pt(a.u+du,a.v+a[minor]/2)+'L'+pt(a.u+du,lane)+'L'+pt(b.u-du,lane)+'L'+pt(b.u-du,b.v+b[minor]/2));
      labels.push([...xy((a.u+b.u)/2,lane),label]);
    } else {
      const start=a.u+a[major]/2, end=b.u-b[major]/2, mid=(start+end)/2;
      pen.path('M'+pt(start,a.v)+'C'+pt(mid,a.v)+' '+pt(mid,b.v)+' '+pt(end,b.v));
      labels.push([...xy(mid,(a.v+b.v)/2),label]);
    }
  }
  for (const args of labels) pen.text(...args,true);
  for (const n of nodes.values()) { [n.x,n.y]=xy(n.u,n.v); pen.node(n); }
  return lr ? pen.finish(length,extent) : pen.finish(extent,length);
}

function offline(source,dark) {
  const rows = source.split(/\r?\n/).map(s=>s.trim()).filter(s=>s && !s.startsWith('%%'));
  const header = rows.shift() || '';
  const pen = canvas(dark);
  if (header==='sequenceDiagram') return sequence(rows,pen);
  const state = /^stateDiagram(?:-v2)?$/.test(header);
  const flow = /^(?:graph|flowchart)\s+(TD|TB|BT|LR|RL)\s*;?$/.exec(header);
  check(state || flow);
  const dir = state ? 'TD' : flow[1];
  return graph(rows.map(s=>s.replace(/;$/,'')),dir,state,pen);
}
module.exports = {offline};
