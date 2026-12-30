const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { buildSync } = require('esbuild');

(async () => {
 const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
 try {
  const bar = await browser.newPage();
  await bar.setContent('<body class="floating-notes-no-tabs show-view-header"><div class="workspace-tabs mod-top"><div class="workspace-tab-header-container"><span>tab</span></div><div class="view-header"><div class="view-header-title-container">Title</div><button>Menu</button></div></div>');
  await bar.addStyleTag({path:'styles.css'});
  const style = (selector, prop) => bar.locator(selector).evaluate((e,p)=>getComputedStyle(e).getPropertyValue(p),prop);
  assert.equal(await style('.view-header-title-container','-webkit-app-region'),'drag');
  assert.equal(await style('button','-webkit-app-region'),'no-drag');
  assert.equal(await style('.workspace-tab-header-container','display'),'none');
  await bar.evaluate(()=>document.body.classList.remove('show-view-header'));
  assert.equal(await style('.workspace-tab-header-container','display'),'flex');
  assert.equal(await style('.workspace-tab-header-container','-webkit-app-region'),'drag');
  assert.equal(await style('span','display'),'none');
  await bar.evaluate(()=>document.body.classList.add('floating-notes-docks'));
  assert.equal(await style('.view-header-title-container','-webkit-app-region'),'no-drag');
  console.log('Drag regions passed');
  await bar.setContent('<html class="floating-scratch-glass"><body class="theme-dark mod-macos" style="--background-primary:#202020;color:rgb(200,210,220)"><div class="workspace"><div class="markdown-source-view"><div class="cm-editor"><div class="cm-scroller"><div class="cm-content"><div class="cm-line">Test</div></div></div></div></div></div></body></html>');
  await bar.addStyleTag({path:'styles.css'});
  for (const focus of [true, false]) {
    for (const tint of [0, 30, 60, 65, 100]) {
      const result = await bar.evaluate(({focus, tint}) => {
        document.body.classList.toggle('is-focused', focus);
        document.documentElement.style.setProperty('--scratch-tint', tint + '%');
        let el = document.querySelector('.cm-line');
        const color = getComputedStyle(el).color;
        let alpha = 1;
        while (el) {
          alpha *= Number(getComputedStyle(el).opacity);
          el = el.parentElement;
        }
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.fillStyle = getComputedStyle(document.body).backgroundColor;
        ctx.fillRect(0, 0, 1, 1);
        return {color, alpha, background: ctx.getImageData(0, 0, 1, 1).data[3]};
      }, {focus, tint});
      assert.equal(result.color, 'rgb(200, 210, 220)');
      assert.equal(result.alpha, 1);
      assert.ok(Math.abs(result.background - 255 * tint / 100) <= 1);
    }
  }
  await bar.close();
  const page = await browser.newPage({viewport:{width:500,height:800}});
  await page.setContent('<style>body{margin:0}.cm-editor{height:100vh}.cm-scroller{overflow:auto}</style><div class="markdown-source-view"></div>');
  const bundle = buildSync({stdin:{resolveDir:process.cwd(),contents:`
    import {EditorView} from "@codemirror/view";
    import {watchHeight} from "./sizing";
    const host = document.querySelector("div");
    const editor = new EditorView({parent:host,extensions:[EditorView.lineWrapping]});
    window.lineCount = () => editor.state.doc.lines;
    window.write = text => editor.dispatch({changes:{from:0,to:editor.state.doc.length,insert:text}});
    window.heights = [450];
    window.calls = [];
    window.colors = [];
    document.body.style.backgroundColor = "rgb(30, 29, 44)";
    window.control = watchHeight(window,{
      isDestroyed:()=>false,
      getBounds:()=>({height:heights.at(-1),y:0}),
      getBackgroundColor:()=>"#000000",
      setBackgroundColor:color=>colors.push(color),
      setBounds:(b,animate)=>{
        calls.push({height:b.height,animate});
        if (window.pending) window.overlap = true;
        const commit = () => {
          window.pending = 0;
          heights.push(b.height);
          window.dispatchEvent(new Event('resize'));
        };
        if (window.delay) {
          clearTimeout(window.pending);
          window.pending=setTimeout(commit,40);
        } else commit();
      }
    },()=>host,true);
  `}, bundle:true,write:false});
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const settle = async () => {
    await page.waitForTimeout(700);
    return page.evaluate(()=>heights.at(-1));
  };
  assert.equal(await settle(),220);
  assert.ok(await page.evaluate(()=>heights.length>2));
  assert.equal(await page.evaluate(()=>colors[0]),'#1e1d2c');
  const write = s=>page.evaluate(s=>window.write(s),s);
  await write('hello\n'.repeat(16));
  const medium = await settle();
  assert.ok(medium>220 && medium<640);
  const toggle = enabled => page.evaluate(enabled => {
    if (enabled) window.manualHeight = heights.at(-1);
    control.setDynamic(enabled, window.manualHeight ?? 220);
  }, enabled);
  await toggle(false);
  assert.equal(await settle(),220);
  await page.evaluate(()=>{ heights.push(380); window.dispatchEvent(new Event('resize')); });
  assert.equal(await settle(),380);
  await page.evaluate(()=>control.refresh());
  assert.equal(await settle(),380);
  await toggle(true);
  assert.equal(await settle(),medium);
  await toggle(false);
  await write('hello\n'.repeat(500));
  assert.equal(await settle(),380);
  await page.evaluate(()=>document.querySelector('.cm-scroller').scrollTop=100);
  assert.equal(await settle(),380);
  assert.ok(await page.evaluate(()=>document.querySelector('.cm-scroller').scrollTop>0));
  await toggle(true);
  assert.equal(await settle(),640);
  assert.ok(await page.evaluate(()=>{const el=document.querySelector(".cm-scroller"); el.scrollTop=el.scrollHeight; return el.scrollTop>0;}));
  assert.equal(await settle(),640);
  await write('short');
  assert.equal(await settle(),220);
  await write('word '.repeat(110));
  const wide = await settle();
  await page.setViewportSize({width:240,height:800});
  assert.ok(await settle()>wide);
  await page.setViewportSize({width:500,height:800});
  await write('short');
  await settle();
  await page.evaluate(()=>calls.length=0);
  await write('x\n'.repeat(500));
  assert.equal(await settle(),640);
  assert.ok(await page.evaluate(()=>calls.every((c,i)=>!c.animate && (!i || c.height>calls[i-1].height))));
  await page.evaluate(()=>{ window.delay=true; calls.length=0; });
  await write('short');
  await page.waitForFunction(()=>calls.length>=1);
  await write('x\n'.repeat(500));
  assert.equal(await settle(),640);
  assert.ok(await page.evaluate(()=>!window.overlap));
  await page.evaluate(()=>{ window.delay=false; calls.length=0; });
  for (const count of [55, 5]) {
    await page.evaluate(async count=>{
      let n=lineCount()-1;
      while(n!==count){
        n+=Math.sign(count-n);
        write('x\n'.repeat(n));
        await new Promise(resolve=>setTimeout(resolve,16));
      }
    },count);
    assert.equal(await settle(),count===55?640:220);
  }
  assert.ok(await page.evaluate(()=>calls.length<80 && !window.overlap));
  console.log('Rapid repeat and delayed reversal passed',await page.evaluate(()=>calls.length));
  await write('x\n'.repeat(16));
  assert.equal(await settle(),medium);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>heights.splice(0,heights.length-1));
  await write('short');
  assert.equal(await settle(),220);
  assert.equal(await page.evaluate(()=>heights.length),2);
  assert.equal(await page.evaluate(()=>calls.at(-1).animate),false);
  await page.evaluate(()=>control.stop());
  assert.equal(await page.evaluate(()=>colors.at(-1)),'#000000');
  await write('x\n'.repeat(500));
  assert.equal(await settle(),220);
  console.log('Passed growth, cap, deletion, wrapping, reduced motion and teardown');
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
