'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {plan,registerEdits}=require('../src/edit');
const doc=rows=>({lineCount:rows.length,lineAt:i=>({text:rows[i]})});
const select=(a,b,c=1)=>({start:{line:a,character:0},end:{line:b,character:c},isEmpty:a===b&&!c});
for(const mode of ['block','line']) {
  test(mode+' preserves code, Markdown lists and whitespace',()=>{
    const rows=['\tif (x) {','\t  run();','','  ','\t}','\t* **item**','\t# Title','\t  $x$'];
    const result=plan(doc([...rows,'other']),select(0,rows.length,0),mode);
    assert.equal(result.last,rows.length-1);
    assert.deepEqual(plan(doc(result.lines),select(2,2,0),'uncomment').lines,rows);
    assert.throws(()=>plan(doc(result.lines),select(0,1),mode),/already/);
  });
}
test('remove only selected line markers and preserve ordinary comments',()=>{
  assert.deepEqual(plan(doc(['// md A','// md B','// ordinary']),select(1,2),'uncomment').lines,['B','// ordinary']);
  assert.deepEqual(plan(doc(['  /* md text */']),select(0,0,0),'uncomment').lines,['  text']);
  assert.throws(()=>plan(doc(['// ordinary']),select(0,0,0),'uncomment'));
});
test('reject unsafe terminators and continuations',()=>{
  assert.throws(()=>plan(doc(['/* existing */']),select(0,0),'block'),/Line Comments/);
  assert.throws(()=>plan(doc(['a\\']),select(0,0),'line'),/backslash/);
});
test('multi-selection uses one editor edit, with CRLF and undo boundaries',async()=>{
  let calls=0;
  const commands={},results=[];
  const editor={document:{...doc(['a','b','c']),eol:2},selections:[select(0,0),select(2,2)],
    edit(fn,opts){calls++;assert.ok(opts.undoStopBefore&&opts.undoStopAfter);fn({replace:(_,s)=>results.push(s)});return true;}};
  registerEdits({Range:class {},EndOfLine:{CRLF:2},window:{activeTextEditor:editor},commands:{
    registerCommand(id,fn){commands[id]=fn;}
  }},{subscriptions:[]});
  await commands['markdownCommentRenderer.block']();
  assert.equal(calls,1);
  assert.deepEqual(results,['/** md\r\n * a\r\n */','/** md\r\n * c\r\n */']);
});
