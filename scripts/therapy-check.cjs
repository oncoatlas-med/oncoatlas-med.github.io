const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const read=n=>fs.readFileSync(__dirname+'/../'+n,'utf8');
const cards=JSON.parse(read('cards.json'));
const drugs=JSON.parse(read('drugs.json'));
const win={ONCO_CARDS:cards,ONCO_DRUGS:drugs,ONCO_REGIMENS:JSON.parse(read('regimens.json')),ONCO_STAGING:JSON.parse(read('staging.json')),addEventListener(){}};
const report=vm.runInNewContext(read('app.js').replace(/\nstart\(\);\n$/,'')+`
DATA.map(c=>{
 const stages=NON_TNM_CARD_INFO[c.id]?['I']:CARD_STAGES[c.id]??STAGES;
 const profiles=c.therapyProfiles??[];
 const rs=REGIMEN_INDEX.filter(r=>r.card===c);
 const keys=new Set(rs.map(r=>regimenKey(r.protocol)));
 const picked=new Set(profiles.flatMap(p=>p[1]));
 if(keys.size!==picked.size||[...keys].some(k=>!picked.has(k))||profiles.some(p=>!p[0]||!p[1].length))throw Error(c.id);
 return stages.map(s=>{
   const ps=regimensFor(c.id,s);
   const labels=profiles.filter(([,list])=>ps.some(p=>list.includes(regimenKey(p)))).map(p=>p[0]);
   const names=ps.flatMap(p=>[...(DRUG_LINKS_BY_PROTOCOL.get(JSON.stringify(p))??[])].map(d=>d.name));
   const source=[c.therapyGuide,...ps.map(p=>p.url),STAGE_DRUG_NOTES[c.id]?.[s]?.[1],c.stageDetails?.[s]?.drugNote?.[1],c.references?.[0]?.[1]].filter(Boolean);
   const note=[c[s],c.stageDetails?.[s]?.drugNote?.[0],STAGE_DRUG_NOTES[c.id]?.[s]?.[0],treatmentFor(c.id,s)?.intro?.[0]].join(' ').toLowerCase();
   const extra=DRUG_PROFILES.filter(d=>!names.includes(d.name)&&note.includes(d.name.toLowerCase())).map(d=>d.name);
   return [c.id,c.title,NON_TNM_CARD_INFO[c.id]?'Клиническая ситуация':s,ps.length,labels.join(' / '),ps.map(p=>p.regimen).join(' | '),extra.join(', '),[...new Set(names.filter(n=>DRUG_PROFILES.find(d=>d.name===n)?.grls?.state==='missing'))].join(', '),[...new Set(source)].join(' ')];
 });
}).flat()`,{window:win,document:{addEventListener(){},querySelectorAll(){return []}}});
for(const drug of drugs) {
  assert(['match','review','missing'].includes(drug.grls.state),drug.name);
  if(drug.grls.state==='match')assert(drug.grls.number&&drug.grls.trade&&drug.grls.inn);
}
if(process.argv.includes('--tsv')){
 console.log('Код\tНозология\tСитуация\tСхемы\tПрофили\tНазвания схем\tУпомянуты без ссылки на протокол (сигнал для проверки, не показание)\tНет совпадения ГРЛС 28.12.2026\tИсточники для сверки');
 for(const row of report)console.log(row.map(v=>String(v).replace(/\s+/g,' ')).join('\t'));
} else console.log(cards.length,'cards,',report.length,'contexts,',report.reduce((n,r)=>n+r[3],0),'placements,',report.filter(r=>r[6]).length,'contexts with possible gaps');
if(process.argv.includes('--browser'))(async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
 try {
 const page=await browser.newPage({viewport:{width:375,height:820}});
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(process.env.ONCOATLAS_TEST_URL||require('node:url').pathToFileURL(__dirname+'/../index.html').href);
 const failures=await page.evaluate(()=>{
   const failures=[];
   for(const c of DATA){
     state.card=c.id;
     document.querySelector('#app').innerHTML=therapyFinder(c);
     for(const button of document.querySelectorAll('.therapy-choices button')){
       button.click();
       if(!c.therapyProfiles){
         if(!document.querySelector('#therapyHits').textContent.includes(c[button.dataset.value])) failures.push(c.id);
         continue;
       }
       const keys=c.therapyProfiles[button.dataset.value]?.[1]??[...new Set(REGIMEN_INDEX.filter(r=>r.card===c).map(r=>regimenKey(r.protocol)))];
       const shown=new Set([...document.querySelectorAll('.therapy-hit a')].map(a=>a.hash.split('/').pop()));
       if(shown.size!==keys.length||keys.some(k=>!shown.has(k)))failures.push(c.id+' '+button.textContent);
     }
     if(document.documentElement.scrollWidth>innerWidth)failures.push(c.id+' overflow');
   }
   return failures;
 });
 assert.deepEqual(failures,[]);
 await page.evaluate(()=>{location.hash='card/c004'});
 await page.locator('#therapySearch').fill('HER2+');
 assert.doesNotMatch(await page.locator('#therapyHits').innerText(),/KEYNOTE-522/);
 await page.locator('#therapySearch').fill('');
 await page.locator('#therapyContext').selectOption('IV');
 await page.getByRole('button',{name:'ТНРМЖ · CPS ≥10'}).click();
 assert.equal(await page.locator('.therapy-hit').count(),2);
 await page.locator('#therapySearch').fill('гемцитабин');
 await page.locator('.therapy-hit a').click();
 await page.locator('.treatment-regimen:focus').waitFor();
 assert.match(await page.locator(':focus').innerText(),/KEYNOTE-355/);
 await page.evaluate(()=>{location.hash='card/c001'});
 await page.getByRole('button',{name:'EGFR ins20'}).click();
 assert.equal(await page.locator('.therapy-hit').count(),2);
 assert.match(await page.locator('.therapy-hit mark').first().innerText(),/Сунвозертиниб/);
 await page.locator('#therapyContext').selectOption('I');
 assert.equal(await page.locator('.therapy-hit').count(),0);
 assert.deepEqual(errors,[]);
 console.log('Mobile profiles, filters, links and highlights passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
