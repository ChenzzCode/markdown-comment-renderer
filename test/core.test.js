'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { extract, blocks } = require('../src/comments');
const { renderMermaid } = require('../src/diagrams');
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
test('offline renderer escapes labels, retains dollar signs and branches',async()=>{
  const svg = await renderMermaid('graph LR\nA["$a$ & <x>"] -->|yes| B{Ready?}\nB --> A',true);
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
test('invalid syntax preserves the original text',async()=>{
  const code=fence('not-a-diagram');
  assert.ok((await render(code,false)).html.includes(code));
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

test('official Mermaid renders nested labels and grouped flow in both views', async()=>{
  const source = [
    'flowchart TB',
    'input["Inputs"]',
    'subgraph cycle["Controller::step()"]',
    'prepare["Phase::prepare()<br/>计算各相功率边界和基础功率"]',
    'control["Control<br/>目标功率"]',
    'distribute["Phase::distribute()<br/>分配三相功率"]',
    'prepare --> control --> distribute',
    'end',
    'input --> prepare',
    'distribute --> output["Outputs"]'
  ].join('\n');
  for (const dark of [false,true]) for (const width of [480,4000]) {
    const {html}=await render(fence(source),dark,width);
    const [svg]=images(html);
    assert.match(svg,/data-mermaid-version="13\.0\.0"/);
    assert.match(svg,/cluster-label[^>]*>Controller::step\(\)/);
    assert.equal((svg.match(/<tspan /g)||[]).length,6);
    assert.match(svg,/计算各相功率边界和基础功率/);
    assert.doesNotMatch(svg,/foreignObject|&lt;br|<script/i);
  }
});
test('official engine handles class diagrams and recovers after an invalid diagram',async()=>{
  await assert.rejects(diagram('not-a-diagram',true));
  assert.match(await diagram('classDiagram\nDevice <|-- Charger',true),/Charger/);
});
test('README: inline math stays in prose and display math precedes the chart',async()=>{
  const readme=fs.readFileSync(__dirname+'/../README.md','utf8');
  const input=readme.split(tick+'\x60cpp')[1].trim();
  const source=extract(doc(input),1).text;
  const {sections}=await render(source,true);
  assert.equal(sections.length,3);
  assert.match(sections[0],/load, <img [^>]+> is the line-to-line/);
  assert.match(images(sections[1])[0],/data-mml-node/);
  assert.match(images(sections[2])[0],/mermaid-flowchart/);
  for(const section of sections) assert.equal(images(section).length,1);
});
test('adjacent charts stay separate and preserve trailing Markdown',async()=>{
  const chart=fence('flowchart TD\nA --> B');
  const {sections}=await render([chart,chart,'## Notes','- End'].join('\n'),false);
  assert.deepEqual(sections.map(s=>images(s).length),[1,1,0]);
  assert.equal(sections[2],'## Notes\n- End');
});
