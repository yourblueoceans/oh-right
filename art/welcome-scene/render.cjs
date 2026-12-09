const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+(process.env.W||1200),height:+(process.env.H||900)}});
p.on('console',m=>console.log(m.text()));p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/scene.html'+(process.argv[3]||''));await p.waitForFunction(()=>window.done,null,{timeout:120000});
await p.screenshot({path:process.argv[2],omitBackground:true});await b.close();})();
