'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { extract, blocks } = require('../src/comments');
const { offline } = require('../src/diagrams');
const { render, diagram } = require('../src/render');
const doc = raw => {
  const lines = raw.split(/\r?\n/);
  return {lineCount:lines.length,lineAt:i=>({text:lines[i]})};
};
const example = doc(fs.readFileSync(__dirname+'/../examples/power.cpp','utf8'));
const tick = '\x60\x60\x60';
const fence = (code, lang='mermaid')=>[tick+lang,code,tick].join('\n');
const images = html => [...html.matchAll(/base64,([^"]+)/g)].map(m=>Buffer.from(m[1],'base64').toString());

test('first, middle, closing lines of C++ block and code outside',()=>{
  const block = extract(example,0);
  assert.deepEqual(block,extract(example,7));
  assert.deepEqual(block,extract(example,block.last));
  assert.equal(extract(example,block.last+1),undefined);
  assert.match(block.text,/    A\(\[开始\]\)/);
});
test('single line, Python, Lean, and adjacent comments',()=>{
  assert.equal(extract(doc('// md A\n// md B\nint x;'),1).text,'A\nB');
  assert.equal(extract(doc('""" md Hi\nthere"""'),1).text,'Hi\nthere');
  assert.equal(extract(doc('/- md Hello -/'),0).text,'Hello');
  assert.equal(extract(doc('/* md first */\n/** md second */'),1).text,'second');
  assert.equal(extract(doc('// md5 hash'),0),undefined);
});
test('scan limit is enforced',()=>{
  assert.equal(extract(doc('/** md\nx\ny\n*/'),2,3),undefined);
  assert.equal(extract(doc('// md A\n// md B\n// md C'),1,2),undefined);
});
test('fenced code, inline code and unclosed fences are preserved', async()=>{
  const s = [fence('$a$','cpp'),'\x60$b$\x60',tick+'mermaid','$c$'].join('\n');
  assert.equal((await render(s,true)).html,s);
  assert.equal(blocks('~~~~md\n~~~mermaid\n~~~\n~~~~')[0].kind,'code');
});
test('mixed math, flowchart and other fences',async()=>{
  const s = extract(example,7).text+'\n'+fence('$a$','cpp');
  const {html,hasDiagram} = await render(s,true);
  assert.ok(hasDiagram);
  const svg = images(html);
  assert.equal(svg.length,2);
  assert.match(svg[0],/data-mml-node/);
  assert.match(svg[1],/获取实际功率/);
  assert.match(html,/\$a\$/);
});
test('all three examples in both themes, grouped single-line comments',async()=>{
  for (const dark of [true,false]) {
    for (const [line,label] of [[7,'充电电流'],[21,'启动充电'],[34,'实际功率']]) {
      const html = (await render(extract(example,line).text,dark)).html;
      assert.ok(images(html).some(svg=>svg.includes(label)),label);
    }
  }
});
test('offline renderer escapes labels, retains dollar signs and branches',()=>{
  const svg = offline('graph LR\nA["$a$ & <x>"] -->|yes| B{Ready?}\nB --> A',true);
  assert.match(svg,/\$a\$ &amp; &lt;x&gt;/);
  assert.doesNotMatch(svg,/NaN|undefined/);
  assert.match(svg,/yes/);
});
test('two charts, displayed math, cache separated by theme',async()=>{
  const s = 'flowchart TD\nA --> B';
  const html = (await render(fence(s)+'\n$$x^2$$\n'+fence(s),false)).html;
  assert.equal(images(html).length,3);
  assert.notEqual(await diagram(s,true),await diagram(s,false));
});
test('oversized input preserves source on failure',async()=>{
  const code = fence('flowchart TD\nA['+'x'.repeat(8001)+']');
  const html = (await render(code,true)).html;
  assert.ok(html.includes(code) && html.includes('Diagram unavailable'));
});
test('unsupported constructs fail explicitly in offline mode',()=>{
  assert.throws(()=>offline('gantt\nsection Setup',false));
  assert.throws(()=>offline('graph TD\nA -->',false));
});

test('hover preserves natural size and shrinks proportionally', async()=>{
  const text=fence('flowchart TD\nA --> B --> C --> D');
  const size=async w=>{
    const {html}=await render(text,false,w);
    return /width="(\d+)" height="(\d+)"/.exec(html).slice(1).map(Number);
  };
  const [w,h]=await size(900);
  assert.deepEqual(await size(1800),[w,h]);
  assert.deepEqual(await size(50),[50,Math.floor(h*50/w)]);
});
test('settings expose only line and width limits',()=>{
  const settings=require('../package.json').contributes.configuration.properties;
  assert.deepEqual(Object.keys(settings).sort(),['markdownCommentRenderer.maxLines','markdownCommentRenderer.maxWidth']);
});
