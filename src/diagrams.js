'use strict';
const {Worker} = require('node:worker_threads');
let idle, worker, tail=Promise.resolve();
function dispose() {
  clearTimeout(idle);
  const previous=worker;
  worker=undefined;
  if (previous) return previous.terminate();
}

// Serialize jobs because Mermaid's theme and configuration are process-global.
function run(source,dark) {
  return new Promise((resolve,reject)=>{
    const w=worker ||= new Worker(require.resolve('./mermaid-worker.js'),{execArgv:[]});
    clearTimeout(idle);
    w.ref();
    function finish(err,svg) {
      clearTimeout(timer);
      w.off('message',message);
      w.off('error',failure);
      w.off('exit',exit);
      w.unref();
      if(worker===w) idle=setTimeout(dispose,60000).unref();
      if(err) reject(err); else resolve(svg);
    }
    function failure(err) {
      if(worker===w) dispose();
      finish(err);
    }
    const exit=()=>failure(new Error('Mermaid worker stopped'));
    const message=result=>finish(result.error ? new Error(result.error) : null,result.svg);
    const timer=setTimeout(()=>failure(new Error('Mermaid render timed out')),8000);
    w.once('error',failure);
    w.once('exit',exit);
    w.once('message',message);
    w.postMessage({source,dark});
  });
}
function renderMermaid(source,dark) {
  const next=tail.then(()=>run(source,dark));
  tail=next.catch(()=>{});
  return next;
}
module.exports={renderMermaid,dispose};
