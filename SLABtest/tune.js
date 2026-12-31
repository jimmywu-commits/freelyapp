// 比對表的「調整測試」。欄位和咒語都直接執行 index.html 的程式，這裡不另外寫規則，所以改了 index.html，重新整理就會用新的。
// 參考圖的分析結果先存在 分析結果.json，不用每次重跑模型。紀錄存在瀏覽器，也可以下載成 調整紀錄.json 放回這個資料夾。
(async()=>{
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const box=$('tuneBody'),KEY='slab-tune-1',SCORES=['場景元素','顏色','光線明暗','材質風格','相似但不相同'];
const read=async u=>{const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw new Error('讀不到 '+u);return r;};
let index,tester,refs,saved=[];
try{
  index=await (await read('../index.html')).text();tester=await (await read('../Florence-2.html')).text();refs=await (await read('分析結果.json')).json();
}catch(e){box.innerHTML='<p>這一區要用本機伺服器開啟才能用，直接雙擊檔案打不開。請用 Live Server 開這個頁面。（'+esc(e.message)+'）</p>';return;}
try{saved=await (await read('調整紀錄.json')).json();if(!Array.isArray(saved))saved=[];}catch(e){}

/* ---------- 從 index.html 取出欄位和咒語的程式 ---------- */
let app;
try{app=build();}catch(e){box.innerHTML='<p>index.html 的寫法改了，這一區讀不懂：'+esc(e.message)+'</p>';return;}
function build(){
  const a=tester.indexOf('function parses('),b=tester.indexOf('const STEP_CODE');
  const decl=new Function(tester.slice(a,b)+'\nreturn extractDecl;')();
  const from=index.indexOf('// ---- 咒語重點'),to=index.indexOf("document.getElementById('styleRefCancelBtn')?.addEventListener(",from);
  if(from<0||to<0)throw new Error('找不到「咒語重點」');
  const known=JSON.parse(/<script id="snapshot" type="application\/json">([\s\S]*?)<\/script>/.exec(tester)[1]).source;
  const names=[...new Set([...known.matchAll(/^(?:async\s+)?(?:function\s*\*?|const|let|var)\s+([\w$]+)/gm)].map(m=>m[1]).concat('smartEscape'))];
  const first=id=>(new RegExp('<select id="'+id+'"[^>]*>\\s*<option[^>]*>([^<]+)').exec(index)||[])[1]||'';
  const env={location:{hash:'#2'},customScene:$('tuneScene'),lens:{value:first('lens')},angle:{value:first('angle')},scenes:[['custom','','custom']],selectedScene:0,STYLE_COLORS:[],STYLE_META:{},sceneColor:'',
    styleRefFile:null,styleRefBusy:false,styleRefPrecise:false,styleRefResults:new Map(),styleRefKey:k=>k,promptMode:'strict',scenePodium:'auto',selectedCanvasRatio:'1/1',selectedPurpose:0,syncStyleRefUI:()=>app.render(),leftChanged:()=>changed()};
  for(const k of Object.keys(env)){const i=names.indexOf(k);if(i>=0)names.splice(i,1);}
  const code=names.map(n=>decl(index,n)).filter(Boolean).sort((x,y)=>x.pos-y.pos).map(d=>d.code).join('\n');
  $('tuneCss').textContent=(index.match(/^\.refKeys.*$/gm)||[]).join('\n');
  return new Function('env','const {'+Object.keys(env).join(',')+'}=env;let styleRefMode={};\n'+code+'\n'+index.slice(from,to)+`
  const caption=()=>customScene.value,put=t=>{customScene.value=t;document.getElementById('styleRefTextArea').value=t;};
  return {
    render:renderStyleKeys,
    load(r,s){
      const mode={kind:'scene',attach:false,clean:false,plate:'',similar:'high',surface:r.surface,close:r.close,layout:r.layout,turned:r.turned,stand:r.stand,art:r.art,artLines:r.artLines,artFlat:r.artFlat};
      const orig={caption:r.caption,mode:{surface:r.surface,close:r.close,layout:r.layout,turned:r.turned,stand:r.stand,art:r.art,artLines:r.artLines,artFlat:r.artFlat}};
      styleRefMode={...mode,...(s?s.mode:{})};styleKeyOwn=s&&s.own||[];styleKeyNote='';
      // 以前記下的設定沒有台子細節，用現在的分析結果補上
      const d=styleRefMode.stand;if(s&&d&&r.stand&&r.stand.trim&&!d.trim)styleRefMode={...styleRefMode,layout:styleKeyFns.standText({...d,trim:r.stand.trim}),stand:{...d,trim:r.stand.trim}};
      styleRefResults.set('scene',{...r,orig});put(s?s.caption:r.caption);renderStyleKeys();
    },
    state:()=>JSON.parse(JSON.stringify({mode:styleRefMode,caption:caption(),own:styleKeyOwn})),
    dropped:()=>analyzeCustomNotes(caption()).dropped.map(d=>d.text),
    prompt(){const c=getOutputSize(),z=getSafeZone();return genBackgroundPrompt({canvas:c,products:[{rotatedBounds:{left:z.left/100*c.width,right:z.right/100*c.width,top:z.top/100*c.height,bottom:z.bottom/100*c.height}}]});}
  };`)(env);
}

/* ---------- 畫面 ---------- */
let db={ref:'',drafts:{},records:[],gone:[]};
try{db={...db,...JSON.parse(localStorage.getItem(KEY)||'{}')};}catch(e){}
for(const r of saved)if(r&&r.id&&r.ref&&!db.gone.includes(r.id)&&!db.records.some(x=>x.id===r.id))db.records.push(r);
const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(db));}catch(e){$('tuneMsg').textContent='瀏覽器存不下了，請先下載紀錄檔。';}};
const names=Object.keys(refs),no=n=>n.slice(0,2);
if(!refs[db.ref])db.ref=names.find(n=>no(n)==='11')||names[0];
let base=[],loading=false;
$('tuneRefs').innerHTML=names.map(n=>`<button type="button" data-ref="${esc(n)}"><img src="參考圖/${esc(n)}" alt=""><span>${esc(n.replace(/\.\w+$/,'').replace('-','　'))}</span></button>`).join('');
box.hidden=false;$('tuneWait').hidden=true;

// 把目前的欄位讀成「名稱：值」，用來寫出這次改了什麼
function fields(){
  const out=[],items=[],panel=$('refKeys');
  out.push(['相似度',({high:'高',mid:'中等',low:'低'})[app.state().mode.similar]]);
  panel.querySelectorAll('[data-k]').forEach(e=>{
    const k=e.dataset.k;if(!e.matches('select,input'))return;
    if(k==='item'){const c=panel.querySelector(`[data-k="itemCount"][data-i="${e.dataset.i}"]`);items.push(e.value+(c.value?' '+c.selectedOptions[0].textContent:''));return;}
    if(k==='itemCount')return;
    const label=e.closest('label').firstChild.textContent.trim(),name=k==='standColour'?(label==='顏色'?'台子顏色':label+'顏色'):k==='colour'?'背景'+label:({type:'台子種類',count:'台子數量',turn:'台子角度',slim:'台子厚薄'})[k]||label;
    out.push([name,e.matches('select')?e.selectedOptions[0]?.textContent:k==='turn'?e.value+' 度':e.value]);
  });
  out.push(['小飾物',items.join('、')||'無']);return out;
}
function diff(){
  const now=fields(),was=new Map(base),is=new Map(now),list=now.filter(([k,v])=>was.get(k)!==v&&(was.has(k)||!k.endsWith('顏色')||k==='側面顏色'||k==='台緣顏色')).map(([k,v])=>k+'：'+(was.has(k)?was.get(k)+' → ':'')+v);
  if(is.get('台子種類')!=='沒有台子')base.filter(([k])=>!is.has(k)&&k!=='台子角度'&&!k.endsWith('顏色')).forEach(([k])=>list.push(k+'：拿掉'));
  if(!list.length&&$('tuneScene').value.trim()!==refs[db.ref].caption.trim())list.push('手動改了英文描述');
  return list;
}
function nextId(){const n=no(db.ref),used=[...db.records.map(r=>r.id),...db.gone].filter(i=>i.startsWith(n+'-T')).map(i=>+i.slice(4)||0);return n+'-T'+(Math.max(0,...used)+1);}
function changed(){
  if(loading)return;
  db.drafts[db.ref]=app.state();store();show();
}
function show(){
  const d=diff(),drop=app.dropped();$('tunePrompt').value=app.prompt();
  $('tuneDiff').innerHTML=d.length?'<b>這次改了：</b>'+d.map(esc).join('；'):'還沒有修改，咒語和分析結果一樣。';
  $('tuneWarn').textContent=drop.length?'這幾句可能會改到商品，不會寫進咒語：'+drop.join(' '):'';
  $('tuneAdd').textContent='複製咒語，記成 '+nextId();
}
function open(ref,state){
  db.ref=ref;loading=true;app.load(refs[ref]);base=fields();if(state)app.load(refs[ref],state);loading=false;
  $('tuneRefImg').src='參考圖/'+ref;$('tuneRefImg').alt=ref+' 參考圖';
  $('tuneRefs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ref===ref));store();show();
}
function records(){
  const all=$('tuneAll').checked,list=db.records.filter(r=>all||r.ref===db.ref).sort((a,b)=>b.time-a.time);
  $('tuneCount').textContent=all?'全部 '+list.length+' 筆':'這張參考圖 '+list.length+' 筆，全部 '+db.records.length+' 筆';
  const pic=f=>`<img src="生成結果/${f}.png?${Date.now()}" alt="${f} 的生成結果" onerror="this.hidden=true;this.nextElementSibling.hidden=false">`;
  $('tuneList').innerHTML=list.map(r=>`<article data-id="${esc(r.id)}"><h3>${esc(r.id)}<small>${new Date(r.time).toLocaleString('zh-TW',{dateStyle:'short',timeStyle:'short'})}</small></h3>
    <div class="tunePics"><figure><img src="參考圖/${esc(r.ref)}" alt="參考圖"><figcaption>參考圖</figcaption></figure><figure class="res">${pic(esc(r.id))}<p hidden>存成「生成結果/${esc(r.id)}.png」後重新整理，就會顯示在這裡。</p><figcaption>生成結果</figcaption></figure></div>
    <p class="tuneWhat">${r.diff.length?r.diff.map(esc).join('<br>'):'沒有修改'}</p>
    <div class="sc">${SCORES.map(s=>`<label>${s}<select data-s="${esc(r.id)}|${s}"><option value="">－</option>${[1,2,3,4,5].map(n=>`<option${String((r.score||{})[s])===String(n)?' selected':''}>${n}</option>`).join('')}</select></label>`).join('')}</div>
    <label class="tuneNote">備註<input type="text" data-note maxlength="300" value="${esc(r.note||'')}" placeholder="例如：金球對了，台子太厚"></label>
    <p><button type="button" data-do="copy">複製咒語</button> <button type="button" data-do="use">用這組設定繼續改</button> <button type="button" data-do="del">刪除紀錄</button></p></article>`).join('')||'<p class="m">還沒有紀錄。改好欄位後，按上面的按鈕就會記下來。</p>';
}
$('tuneRefs').onclick=e=>{const b=e.target.closest('[data-ref]');if(b){open(b.dataset.ref,db.drafts[b.dataset.ref]);records();}};
$('tuneAdd').onclick=e=>{
  const r={id:nextId(),ref:db.ref,time:Date.now(),diff:diff(),state:app.state(),prompt:app.prompt(),score:{},note:''};
  db.records.push(r);store();records();put(r.prompt,e.target);setTimeout(show,1300);
  $('tuneMsg').textContent='已複製，也記成 '+r.id+'。到 S.LAB 貼上，不要附圖。生成後存成「生成結果/'+r.id+'.png」。';
};
$('tuneScene').addEventListener('input',()=>{if(loading)return;$('styleRefTextArea').value=$('tuneScene').value;app.render();changed();});
$('tuneAll').onchange=records;
$('tuneList').onclick=e=>{
  const b=e.target.closest('[data-do]');if(!b)return;const r=db.records.find(x=>x.id===b.closest('article').dataset.id);
  if(b.dataset.do==='copy')put(r.prompt,b);
  else if(b.dataset.do==='use'){if(!refs[r.ref])return;open(r.ref,r.state);db.drafts[r.ref]=r.state;store();records();$('tune').scrollIntoView({behavior:'smooth'});}
  else if(confirm('要刪除 '+r.id+' 的紀錄嗎？生成的圖片檔不會刪除。')){db.records=db.records.filter(x=>x!==r);db.gone.push(r.id);store();records();show();}
};
$('tuneList').addEventListener('change',e=>{
  const r=db.records.find(x=>x.id===e.target.closest('article')?.dataset.id);if(!r)return;
  if(e.target.dataset.s)(r.score=r.score||{})[e.target.dataset.s.split('|')[1]]=e.target.value;else if('note' in e.target.dataset)r.note=e.target.value;store();
});
$('tuneSave').onclick=()=>{
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify([...db.records].sort((x,y)=>x.time-y.time),null,1)],{type:'application/json'}));a.download='調整紀錄.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  $('tuneMsg').textContent='下載後，把「調整紀錄.json」放進 SLABtest 資料夾取代舊檔，換瀏覽器也看得到。';
};
window.tuneScores=()=>db.records.flatMap(r=>SCORES.map(s=>r.id+'\t'+s+'\t'+((r.score||{})[s]||'未評'))); // 給「複製全部評分」用
open(db.ref,db.drafts[db.ref]);records();
})();
