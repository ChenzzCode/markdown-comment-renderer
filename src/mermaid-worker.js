'use strict';
const {parentPort}=require('node:worker_threads');
// The official standalone bundle includes all diagram types and runs without a DOM.
parentPort.on('message',async ({source,dark})=>{
  try {
    await import('mermaid/dist/mermaid.min.js');
    const engine=globalThis.mermaid;
    engine.initialize({
      startOnLoad:false, securityLevel:'strict', htmlLabels:false,
      theme:typeof dark==='string'?dark:dark?'dark':'default', maxTextSize:8000, maxEdges:500,
      fontFamily:'Segoe UI, Microsoft YaHei, Noto Sans CJK SC, sans-serif',
      flowchart:{htmlLabels:false,wrappingWidth:480}
    });
    const {svg}=await engine.render('mcrDiagram',source);
    parentPort.postMessage({svg});
  } catch(err) {
    parentPort.postMessage({error:String(err.message || err)});
  }
});
