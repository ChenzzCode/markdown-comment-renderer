'use strict';
const { blocks } = require('./comments');
const { offline } = require('./diagrams');
const cache = new Map();
let engine;
async function diagram(source, dark) {
  if (!source.trim() || source.length > 8000) throw new Error('Empty or oversized diagram');
  const key = (dark?'D':'L')+source;
  if (cache.has(key)) return cache.get(key);
  engine ||= import('beautiful-mermaid').catch(err=>{
    if (err.code === 'ERR_MODULE_NOT_FOUND') return null;
    throw err;
  });
  const lib = await engine;
  const svg = lib ? lib.renderMermaidSVG(source, {
    bg:dark?'#202632':'#f8fafc', fg:dark?'#ebf1fc':'#122743',
    accent:dark?'#64dbc9':'#08796c', transparent:false
  }) : offline(source,dark);
  if (!/<svg\b/.test(svg) || svg.length>400000) throw new Error('Invalid or oversized SVG');
  if (cache.size>=32) cache.delete(cache.keys().next().value);
  cache.set(key,svg);
  return svg;
}

function image(svg, size='') {
  return '<img src="data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')+'"'+size+'>';
}

function prose(value,dark) {
  return value.replace(/(\x60+)[^\x60]*?\1|\\\$|\$\$([\s\S]+?)\$\$|\$([^$\r\n]+)\$/g,
    (all,code,block,inline)=>{
      if (code || (!block && !inline) || all.length>3000) return all;
      try {
        const svg = require('./math').formula((block||inline).trim(),!!block,dark);
        return block?'\n\n'+image(svg)+'\n\n':image(svg);
      } catch {return all;}
    });
}

async function render(text,dark,maxWidth=480) {
  const chunks = [];
  let hasDiagram=false;
  for (const {kind,value} of blocks(text)) {
    if (kind==='prose') chunks.push(prose(value,dark));
    else if (kind==='code') chunks.push(value);
    else {
      hasDiagram=true;
      try {
        let svg = await diagram(value.split('\n').slice(1,-1).join('\n'),dark);
        const dims = /viewBox\s*=\s*["']([^"']+)["']/.exec(svg)?.[1].trim().split(/[\s,]+/).map(Number);
        let size = ' width="'+maxWidth+'"';
        if (dims && dims[2]>0 && dims[3]>0) {
          const [, , width,height] = dims;
          const scale = Math.min(maxWidth/width,1);
          size = ' width="'+Math.max(1,Math.floor(width*scale+1e-8))+'" height="'+Math.max(1,Math.floor(height*scale+1e-8))+'"';
          // Keep the image's intrinsic size correct even when the host strips HTML dimensions.
          svg = svg.replace(/<svg\b[^>]*>/,tag=>tag.replace(/\s(?:width|height)=["'][^"']*["']/g,'').replace('>',size+'>'));
        }
        chunks.push('\n'+image(svg,size)+'\n');
      } catch {
        chunks.push('\n**Diagram unavailable. Check the syntax or open the side preview.**\n\n'+value+'\n');
      }
    }
  }
  return {html:chunks.join('\n'),hasDiagram};
}
module.exports = { render,diagram };
