'use strict';
const { blocks } = require('./comments');
const { renderMermaid } = require('./diagrams');
const cache = new Map();

function diagram(source, dark) {
  if (!source.trim() || source.length > 8000) return Promise.reject(new Error('Empty or oversized diagram'));
  const key = JSON.stringify([dark,source]);
  const previous = cache.get(key);
  if (previous) cache.delete(key);
  const job = previous || renderMermaid(source,dark).then(svg=>{
    if (!/<svg\b/.test(svg) || svg.length>400000) throw new Error('Invalid or oversized SVG');
    return svg;
  });
  if (cache.size>=32) cache.delete(cache.keys().next().value);
  cache.set(key,job);
  if (!previous) job.catch(()=>{if (cache.get(key)===job) cache.delete(key);});
  return job;
}

function image(svg, size='') {
  return '<img src="data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')+'"'+size+'>';
}

function prose(value,dark,append) {
  const tokens=/(\x60+)[^\x60]*?\1|\\\$|\$\$([\s\S]+?)\$\$|\$([^$\r\n]+)\$/g;
  let offset=0;
  for (const match of value.matchAll(tokens)) {
    const [all,code,block,inline]=match;
    if (code || (!block && !inline) || all.length>3000) continue;
    let svg;
    try {
      svg=require('./math').formula((block||inline).trim(),!!block,dark);
    } catch {continue;}
    append(value.slice(offset,match.index));
    append(image(svg),!!block);
    offset=match.index+all.length;
  }
  append(value.slice(offset));
}

async function render(text,dark,maxWidth=480,theme="auto",cancelled=()=>false) {
  const errors=[];
  let line=0;
  const chunks = [];
  const sections = [];
  let pending='';
  function flush() {
    if (pending.trim()) sections.push(pending.replace(/^\n+|\n+$/g,''));
    pending='';
  }
  function append(value,standalone=false) {
    if (!standalone) {
      pending+=value;
      chunks.push(value);
      return;
    }
    flush();
    sections.push('<p align="center">'+value+'</p>');
    chunks.push('\n\n'+value+'\n\n');
  }
  let hasDiagram=false;
  for (const {kind,value} of blocks(text)) {
    if (cancelled()) break;
    const start=line;
    line+=value.split('\n').length;
    if (chunks.length) append('\n');
    if (kind==='prose') prose(value,dark,append);
    else if (kind==='code') append(value);
    else {
      hasDiagram=true;
      try {
        let svg = await diagram(value.split('\n').slice(1,-1).join('\n'),theme==='auto'?dark:theme);
        const dims = /viewBox\s*=\s*["']([^"']+)["']/.exec(svg)?.[1].trim().split(/[\s,]+/).map(Number);
        let size = ' width="'+maxWidth+'"';
        if (dims && dims[2]>0 && dims[3]>0) {
          const [, , width,height] = dims;
          const scale = Math.min(maxWidth/width,1);
          size = ' width="'+Math.max(1,Math.floor(width*scale+1e-8))+'" height="'+Math.max(1,Math.floor(height*scale+1e-8))+'"';
          // Keep the image's intrinsic size correct even when the host strips HTML dimensions.
          svg = svg.replace(/<svg\b[^>]*>/,tag=>tag.replace(/\s(?:width|height)=["'][^"']*["']/g,'').replace('>',size+'>'));
        }
        append(image(svg,size),true);
      } catch (err) {
        const message=String(err.message).split('\n')[0].slice(0,250);
        const pos=/line (\d+)(?:, column (\d+))?/i.exec(message);
        errors.push({line:start+Number(pos?.[1]||1),column:Number(pos?.[2]||1),message});
        const safe=message.replace(/[^\w .,?:-]/g,ch=>'&#'+ch.charCodeAt(0)+';');
        append('\n**Diagram unavailable.** '+safe+'\n\n'+value+'\n');
      }
    }
  }
  flush();
  return {html:chunks.join(''),sections,hasDiagram,errors};
}
module.exports = { render,diagram };
