// Run after web/build.ps1 with Playwright in NODE_PATH.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const fs=require('node:fs');

async function run(){
  const browser=await chromium.launch({channel:process.env.QA_BROWSER||'msedge',headless:true});
  const languages={
    en:['Open map','Apple Tree','Original terrain'],
    ja:['マップを開く','リンゴの木','初期地形'],
    'zh-CN':['打开地图','苹果树','原始地形'],
    'zh-TW':['開啟地圖','蘋果樹','初始地形'],
    ko:['지도 열기','사과나무','기본 지형']
  };
  try {
    for(const file of ['web/index.html','PetitOverlay.html']){
      const p=await browser.newPage({viewport:{width:1280,height:824},offline:true});
      p.setDefaultTimeout(5000);
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(pathToFileURL(resolve(__dirname,'..',file)).href);
      await p.waitForSelector('#name:not(:empty)');
      // ResizeObserver updates the map geometry and schedules the next paint.
      const afterLayout=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      const change=async lang=>{
        await p.selectOption('#language',lang);
        await afterLayout();
        assert.equal(await p.getAttribute('html','lang'),lang);
        const brand=lang==='ko'?'쁘띠 맵 오버레이':'Petit Map Overlay';
        assert.equal(await p.title(),brand);
        assert.equal(await p.innerText('h1'),brand);
        assert.equal(await p.innerText('#open'),languages[lang][0]);
      };
      const save=async()=>{
        const dl=p.waitForEvent('download');
        await p.click('#save');
        const text=fs.readFileSync(await (await dl).path(),'utf8');
        if(await p.isVisible('#saveReceipt'))await p.click('#confirmSaved');
        return text;
      };
      assert.equal(await p.inputValue('#language'),'ko');
      assert.equal(await p.title(),'쁘띠 맵 오버레이');
      assert.deepEqual(await p.locator('#language option').evaluateAll(options=>options.map(o=>[o.value,o.lang,o.textContent])),
        [['ko','ko','한국어'],['en','en','English'],['ja','ja','日本語'],['zh-CN','zh-CN','简体中文'],['zh-TW','zh-TW','繁體中文']]);
      const original=await save();
      // Open and dismiss dynamic dialogs before switching. Their summaries
      // should never retain text rendered in an earlier language.
      await p.click('#create');
      assert.deepEqual(await p.locator('#newForm [data-planet]').evaluateAll(bs=>bs.map(b=>b.dataset.planet)),['hexia','tafa']);
      assert.equal(await p.locator('#maxSize,#newW,#newH,#newForm input[type=number]').count(),0);
      await p.click('#newDialog [data-planet=tafa]');await p.click('#cancelNew');
      await p.click('#dock');await p.click('#center');await p.click('#cancelCenter');await p.click('#fit');
      await p.click('[data-tab=objects]');
      await p.fill('#search','bed');
      await p.click('#spin');
      const chosen=await p.getAttribute('#products [aria-pressed=true]','data-product');
      for(const lang of Object.keys(languages)){
        await change(lang);
        await p.click('#help');
        assert.equal(await p.locator('#guide ol li').count(),4);
        assert.equal(await p.locator('#guide details').getAttribute('open'),null);
        await p.click('#guide .end');
        await p.click('#center');
        assert.equal(await p.locator('#centerDialog input,#centerDialog select').count(),0);
        await p.click('#cancelCenter');
        assert.equal(await p.innerText('#name'),'Hexia · '+languages[lang][2]);
        assert.equal(await p.inputValue('#search'),'bed');
        assert.equal(await p.getAttribute('#products [aria-pressed=true]','data-product'),chosen);
        assert.match(await p.innerText('#spin'),/90°/);
        assert.deepEqual(await p.evaluate(code=>PetitCatalog.items.filter(item=>{
          const expected={ko:item.name,en:item.en,ja:PetitItemNames[item.name][0],
            'zh-CN':PetitItemNames[item.name][1],'zh-TW':PetitItemNames[item.name][2]};
          return PetitI18n.itemName(item)!==expected[code];
        }).map(item=>item.id),lang),[]);
        if(lang!=='ko'){
          // Include dialogs, tooltips and ARIA strings even when controls are hidden.
          const missed=await p.evaluate(()=>Array.from(document.querySelectorAll('body *:not(script,style,#language option)'))
            .flatMap(el=>[...Array.from(el.childNodes).filter(n=>n.nodeType===3).map(n=>n.data),
              ...['aria-label','title','placeholder'].map(k=>el.getAttribute(k))]
              .filter(s=>s&&/[가-힣]/.test(s))));
          assert.deepEqual(missed,[]);
        }
        for(const width of [390,768,960,1280]){
          await p.setViewportSize({width,height:824});
          await afterLayout();
          assert.equal(await p.innerText('#zoom'),'100%',lang+' at '+width);
          const rect=await p.locator('#language').boundingBox();
          assert(rect.y<36&&rect.x+rect.width<=width&&rect.x+rect.width>=width-30);
          const planet=await p.locator('[data-world=tafa]').boundingBox();
          assert(planet.y<165&&planet.x+planet.width<=width&&planet.width>60);
          assert.equal(await p.getAttribute('[data-world=hexia]','aria-pressed'),'true');
          assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
      }
      assert.equal(await save(),original);
      await p.click('#dock');
      const aligned=()=>p.evaluate(()=>['pitchX','pitchY','degrees'].map(id=>document.getElementById(id).value)
        .concat(document.getElementById('centerPoint').dataset.x,document.getElementById('centerPoint').dataset.y));
      await p.waitForSelector('#centerPoint:visible');
      const before=await aligned();
      for(const [lang,[,apple]] of Object.entries(languages)){
        await change(lang);
        await p.fill('#search',apple);
        assert.equal(await p.innerText('[data-product=tree-apple]'),apple);
        if(lang==='en'){
          assert.equal(await p.getAttribute('[data-product=tree-apple]','title'),'Apple Tree · 1×1 cell');
          assert.deepEqual(await p.evaluate(()=>[PetitI18n.cells(1),PetitI18n.cells(2,1)]),['1 cell','2 × 1 cells']);
        }
        assert.deepEqual(await aligned(),before);
      }
      await p.fill('#search','蘋果樹');
      assert.equal(await p.innerText('[data-product=tree-apple]'),'사과나무');
      await change('zh-TW');
      assert.equal(await p.innerText('[data-product=tree-apple]'),'蘋果樹');
      assert.equal(await p.getAttribute('[data-product=tree-apple]','aria-label'),'蘋果樹');
      assert.equal(await p.innerText('#auto'),'自動對齊');
      assert.equal(await p.getAttribute('#tracking','aria-label'),'自動追蹤');
      assert.match(await p.innerText('#centerPoint'),/畫面中心/);
      await p.fill('#search','苹果树');
      assert.equal(await p.innerText('[data-product=tree-apple]'),'蘋果樹');
      await p.fill('#search','筆記型電腦');
      assert.equal(await p.innerText('#products span'),'筆記型電腦');
      await change('zh-CN');
      assert.equal(await p.innerText('#products span'),'笔记本电脑');
      await change('zh-TW');
      await p.reload();await p.waitForSelector('#name:not(:empty)');
      assert.equal(await p.inputValue('#language'),'zh-TW');
      assert.equal(await p.innerText('#name'),'Hexia · 初始地形');
      await p.click('#edit');
      await p.click('#resetMap');await p.click('#confirmReset');
      assert.match(await p.innerText('#notice'),/已重設整張地圖/);
      await change('en');
      assert.equal(await p.innerText('#qty'),'Max level 2');
      await p.click('#undo');assert.equal(await save(),original);
      await p.reload();await p.waitForSelector('#name:not(:empty)');
      assert.equal(await p.inputValue('#language'),'en');
      assert.equal(await p.innerText('#name'),'Hexia · Original terrain');
      await p.setInputFiles('#mapFile',{name:'내 지도.json',mimeType:'application/json',buffer:Buffer.from(original)});
      await p.waitForFunction(()=>document.querySelector('#name').textContent==='내 지도.json');
      await change('zh-CN');
      assert.equal(await p.innerText('#name'),'내 지도.json');
      assert.deepEqual(errors,[]);
      await p.close();
      console.log('PASS',file,'5 locales, layouts, search, edits, undo, calibration, persistence and file names');
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
