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
 const result=await page.evaluate(()=>{
   const failures=[];
   let scenarios=0, contexts=0;
   const paths=new Set(), covered=new Set(), routeKeys=new Set(), linkedKeys=new Set();
   for(const c of DATA) {
     state.card=c.id;
     const rules=treatmentRules[c.id]??[];
     const allKeys=REGIMEN_INDEX.filter(row=>row.card===c).map(row=>regimenKey(row.protocol));
     for(const f of rules)for(const key of Object.values(f.choices).flat())if(!allKeys.includes(key))failures.push('stale key '+c.id+key);
     for(const stage of NON_TNM_CARD_INFO[c.id]?['I']:CARD_STAGES[c.id]??STAGES){
       contexts++;
       state.stage=stage;clearTreatment();
       const root=document.querySelector('#app');
       root.innerHTML=card();
       if(root.querySelector('.therapy-finder')||document.documentElement.scrollWidth>innerWidth)failures.push(c.id+' '+stage+' layout');
       const available=regimensFor(c.id,stage);
       const seen=new Set();
       function visit(i,a){
         if(i===rules.length){
           scenarios++;
           const hr=a.hr?.match(/^ER([+−]) PR([+−])$/);
           treatmentInput=hr?{...a,er:hr[1],pr:hr[2]}:a;
           const steps=courseSteps(c,stage,treatmentInput);
           if(steps.some(([label,body])=>!label||!body||typeof body!=='string'))failures.push(c.id+' '+stage+' invalid step');
           if(steps.length>1){
             paths.add(c.id+':'+stage);
             covered.add(c.id);
           }
           if(clinicalCourses[c.id])for(const [title,description,keys=[]] of clinicalCourses[c.id](stage,a)){
             if(!title||!description)failures.push(c.id+' empty step');
             for(const key of keys){
               const ref=c.id+':'+key;
               routeKeys.add(ref);
               if(eligibleProtocols(c,stage,a).some(p=>regimenKey(p)===key))linkedKeys.add(ref);
             }
           }
           treatmentInput={};
           for(const p of eligibleProtocols(c,stage,a)){
             if(!available.includes(p))failures.push(c.id+' wrong stage');
             seen.add(regimenKey(p));
           }
           return;
         }
         const f=rules[i];
         visit(i+1,a);
         if(activeFields(c,stage,a).includes(f))for(const value of optionsFor(c,stage,f))visit(i+1,{...a,[f.id]:value});
       }
       visit(0,{});
       if(!paths.has(c.id+':'+stage))failures.push('no pathway '+c.id+':'+stage);
       for(const p of available){
         if(!seen.has(regimenKey(p)))failures.push(c.id+' '+stage+' unreachable '+p.regimen);
         directProtocol=regimenKey(p);
         const html=renderDrugContent(c.id,stage);
         if(!html.includes('class="dose-detail" open')||!html.includes('regimen-'+directProtocol))failures.push(c.id+' deep link');
       }
     }
   }
   clearTreatment();
   // Independent expectations for inclusion and exclusion. No patient information.
   const checks=[
     [1,'I',{tnm:'IA'},null,/./],
     [1,'I',{tnm:'IB · <4 см',driver:'EGFR del19 / L858R'},/Осимертиниб/,/Алектиниб|CheckMate/],
     [1,'IV',{driver:'ALK+'},/алектиниб/i,/осимертиниб|PAPILLON|KEYNOTE/i],
     [1,'IV',{driver:'ROS1+'},/энтректиниб/i,/алектиниб|EGFR/i],
     [1,'IV',{driver:'Не выявлена',pdl:'<50%'},/KEYNOTE-189/,/KEYNOTE-024/],
     [1,'IV',{driver:'Не выявлена',pdl:'≥50%'},/KEYNOTE-024/,/PAPILLON/],
     [2,'III',{op:'Нерезектабельна'},/ХЛТ/,/Неоадъювантный/],
     [4,'II',{hist:'Инвазивная NST',hr:'ER+ PR+',her:'3+ или ISH+'},/TCHP/,/KEYNOTE-522/],
     [4,'IV',{hist:'Инвазивная NST',hr:'ER+ PR−',her:'0 с окрашиванием мембран',akt:'Положительный'},/Капивасертиб/,/Инаволисиб|THP/],
     [4,'IV',{hist:'Инвазивная NST',hr:'ER+ PR−',her:'0 без окрашивания',pi:'Положительный'},/Инаволисиб/,/ultralow/],
     [4,'IV',{hist:'Инвазивная NST',hr:'ER− PR+'},null,/./],
     [4,'IV',{hist:'Инвазивная NST',hr:'ER− PR−',her:'0 без окрашивания',cps:'<10'},/Паклитаксел/,/Пембролизумаб|Трастузумаб/i],
     [5,'IV',{ras:'RAS mut'},null,/Панитумумаб|Тукатиниб/],
     [6,'IV',{her:'Положительный',cps:'≥1'},/Пембролизумаб/,/Золбетуксимаб/],
     [6,'IV',{her:'Отрицательный',cldn:'Положительный'},/Золбетуксимаб/,/трастузумаб/i],
     [3,'II',{extent:'Ограниченная',local:'Показана радикальная ХЛТ'},/ADRIATIC/,/Адъювантная/],
     [7,'III',{op:'Нерезектабельна',hist:'Аденокарцинома'},null,/FLOT/],
     [7,'II',{op:'Резектабельна',hist:'Аденокарцинома'},/FLOT/,/Тислелизумаб/],
     [11,'III',{op:'Нерезектабельна'},null,/./],
     [24,'III',{kit:'PDGFRA D842V'},null,/иматиниб/i],
     [10,'III',{op:'Резектабельна'},/BILCAP/,/TOPAZ/],
     [10,'III',{op:'Нерезектабельна'},/TOPAZ/,/BILCAP/],
     [16,'III',{hist:'Серозный high-grade',debulk:'Вероятно полное удаление'},/GOG-0218/,/Нирапариб/],
     [16,'III',{hist:'Серозный high-grade',debulk:'Полное удаление маловероятно'},/Паклитаксел/i,/GOG-0218/],
     [36,'II',{op:'Резектабельна'},null,/MAPS|KEYNOTE-483/],
     [36,'III',{op:'Нерезектабельна'},/KEYNOTE-483/,/Хирургическая резекция/],
     [48,'I',{nodes:'Нет этих признаков'},null,/цисплатин/i],
     [84,'IV',{op:'Возможна полная резекция'},null,/ифосфамид/i],
     [103,'Классическая или эндемическая',{form:'Эндемическая'},null,/доксорубицин/i],
     [108,'Низкий риск',{del5q:'Отрицательный',rs:'Отрицательный'},/Иметелстат/,/Леналидомид|Луспатерцепт/],
     [114,'II',{cd20:'Отрицательный'},null,/Ритуксимаб/],
     [7,'IV',{hist:'Плоскоклеточный рак'},/Тислелизумаб/,/FOLFOX/],
     [8,'IV',{dna:'Соматический BRCA1/2 или PALB2'},/цисплатин/i,/олапариб/i],
     [10,'IV',{fgfr:'Положительный'},/Пемигатиниб/,/Занидатамаб/],
     [13,'IV',{m:'IVA · N1 M0'},/Абиратерон/,/Кабазитаксел/],
     [16,'IV',{hist:'Серозный low-grade',kras:'Положительный'},/Авутометиниб/,/Нирапариб/],
     [17,'IV',{m:'IVA · без M1'},/KEYNOTE-A18/,/KEYNOTE-826/],
     [21,'IV',{ret:'Отрицательный'},null,/Селперкатиниб/],
     [22,'IV',{braf:'Другой / не выявлен'},/Ниволумаб/,/Вемурафениб/],
     [24,'IV',{kit:'PDGFRA D842V'},/Авапритиниб/,/иматиниб/i],
     [29,'I',{active:'Не подтверждены'},null,/./],
     [30,'I',{a0:'Положительный'},/Гилтеритиниб/,/Энасидениб/],
     [31,'I',{phase:'Бластная'},null,/./],
     [44,'IV',{mmr:'pMMR / MSS'},/FOLFOXIRI/,/Пембролизумаб/],
     [46,'I',{active:'Критериев нет'},null,/./],
     [47,'IV',{m:'M1 или неустранимый рецидив'},/KEYNOTE-048/,/689/],
     [50,'I',{ph:'Ph+'},/Понатиниб/,/Блинатумомаб/],
     [66,'IV',{ar:'Положительный'},/Бикалутамид/i,/Трастузумаб/],
     [77,'IV',{hla:'Отрицательный'},null,/Тебентафусп/],
     [86,'III',{hist:'Плоскоклеточный'},/митомицин/i,/гемцитабин/i],
     [97,'IV',{grade:'Высокая · НЭО G3'},null,/./]
   ];
   for(const [n,s,a,include,exclude] of checks){
     const c=DATA[n-1];
     const fields=activeFields(c,s,a);
     for(const [k,v] of Object.entries(a))if(!fields.some(f=>f.id===k&&optionsFor(c,s,f).includes(v)))failures.push(c.id+' invalid fixture '+v);
     const titles=eligibleProtocols(c,s,a).map(p=>p.regimen).join(' ');
     if((include&&!include.test(titles))||exclude.test(titles))failures.push(c.id+' '+s+' '+JSON.stringify(a)+' '+titles.slice(0,80));
   }
   for(const ref of routeKeys)if(!linkedKeys.has(ref))failures.push('unreachable step '+ref);
   return {failures,contexts,scenarios,paths:paths.size,covered:covered.size,routeKeys:routeKeys.size,fixtures:checks.length,ruleCards:Object.keys(treatmentRules).length};
 });
 console.log(result);
 assert.deepEqual(result.failures,[]);
 const go=async(id,stage)=>{await page.goto((process.env.ONCOATLAS_TEST_URL||require('node:url').pathToFileURL(__dirname+'/../index.html').href)+'#card/'+id+'/'+stage);await page.waitForFunction(([id,stage])=>state.card===id&&state.stage===stage,[id,stage])};
 const set=async(k,v)=>{
   await page.locator('[data-field="'+k+'"][data-value="'+v+'"]').click({timeout:3000});
 };
 const titles=async()=> (await page.locator('.dose-detail summary').allTextContents()).join(' ');
 await go('c004','IV');
 await set('hist','Инвазивная NST');
 await set('er','−');await set('pr','−');
 await set('score','1+');
 assert.doesNotMatch(await titles(),/Пембролизумаб|Палбоциклиб|THP/i);
 await set('cps','≥10');
 assert.match(await titles(),/Пембролизумаб/);
 await set('score','2+/ISH+');
 assert.equal(await page.locator('[data-field=cps]').count(),0);
 assert.match(await titles(),/THP/);
 assert.doesNotMatch(await titles(),/Пембролизумаб|Палбоциклиб/i);
 await set('score','2+ · ISH ожидается');
 assert.equal(await titles(),'');
 await go('c004','II');
 await set('hist','Инвазивная дольковая');
 await set('er','−');await set('pr','−');await set('score','0 без окрашивания');
 assert.match(await titles(),/KEYNOTE-522/);
 assert.equal(await page.locator('.course li').count(),4);
 await set('size','T2');await set('nodes','N0');
 assert.ok(await page.locator('[data-field=size][data-value=T4]').isDisabled());
 await set('size','T1');
 assert.ok(await page.locator('[data-field=nodes][data-value=N0]').isDisabled());
 assert.equal(await page.locator('[data-field=nodes][aria-pressed=true]').count(),0);
 await set('size','T2');await set('nodes','N0');
 await set('er','+');await set('pr','+');await set('score','2+/ISH+');
 assert.equal(await page.locator('.course li').count(),3);
 assert.match(await page.locator('.course aside').innerText(),/эндокринотерапию/);
 await page.locator('.course .step-link').first().click();
 assert.match(await page.locator('.dose-detail[open] summary').innerText(),/TCHP/);
 await set('score','2+/ISH−');
 assert.doesNotMatch(await titles(),/TCHP/);
 await set('er','?');
 assert.equal(await titles(),'');
 await page.locator('[data-stage="0"]').click();
 assert.equal(await titles(),'');
 assert.equal(await page.locator('[data-field=score]').count(),0);
 await set('er','−');
 assert.match(await page.locator('.course').innerText(),/не назначают/);
 await page.locator('[data-action=resetPlan]').click();
 assert.equal(await page.locator('[data-field][aria-pressed=true]').count(),0);
 await go('c005','III');
 await set('site','Ободочная кишка');
 assert.match(await titles(),/CAPOX/);
 await set('site','Прямая кишка');
 assert.doesNotMatch(await titles(),/CAPOX|mFOLFOX6/);
 const boundaries=await page.evaluate(()=>Object.keys(courseBoundaries).filter(key=>{
   const [id,s]=key.split(':');
   return !sourceCourse(DATA.find(c=>c.id===id),s).length;
 }));
 assert.deepEqual(boundaries,[]);
 await go('c001','IV');
 await set('driver','EGFR ins20');
 assert.match(await titles(),/PAPILLON/);
 assert.doesNotMatch(await titles(),/Осимертиниб|пембролизумаб/i);
 assert.ok(await page.locator('.dose-detail summary mark').count());
 await set('driver','Неопределённый');
 assert.doesNotMatch(await titles(),/пембролизумаб/i);
 await go('c001','III');
 await set('op','Нерезектабельна');
 await set('driver','EGFR del19 / L858R');
 assert.match(await titles(),/LAURA/);
 assert.doesNotMatch(await titles(),/резекции|PACIFIC/);
 await go('c005','IV');
 await set('mmr','dMMR / MSI-H');
 assert.match(await titles(),/KEYNOTE-177/);
 assert.doesNotMatch(await titles(),/FOLFOXIRI/);
 await go('c011','III');
 await set('op','Резектабельна');
 assert.match(await page.locator('.course').innerText(),/Нефрэктомия/);
 await set('op','Нерезектабельна');
 assert.doesNotMatch(await page.locator('.course').innerText(),/Нефрэктомия/);
 assert.match(await page.locator('.course').innerText(),/неоперабельном процессе/);
 assert.equal(await titles(),'');
 await go('c016','III');
 await set('hist','Серозный high-grade');
 await set('debulk','Вероятно полное удаление');
 assert.equal(await page.locator('.course li').count(),3);
 await set('debulk','Полное удаление маловероятно');
 assert.equal(await page.locator('.course li').count(),4);
 assert.match(await page.locator('.course li').first().innerText(),/неоадъювантную/);
 await set('hrd','Положительный');
 assert.match(await page.locator('.course li').last().innerText(),/Нирапариб/);
 await set('hist','Серозный low-grade');
 assert.equal(await page.locator('[data-field=debulk]').count(),0);
 assert.match(await page.locator('.course').innerText(),/эндокринной поддержки/);
 assert.doesNotMatch(await titles(),/Нирапариб|GOG-0218/);
 await go('c012','II');
 await set('op','Резектабельна');
 assert.match(await page.locator('.course aside').innerText(),/тримодальная/);
 await set('op','Нерезектабельна');
 assert.equal(await page.locator('.course .step-link').count(),0);
 await go('c003','II');
 await set('extent','Ограниченная');
 await set('local','Показана радикальная ХЛТ');
 assert.match(await titles(),/ADRIATIC/);
 await set('local','cT1–2 N0, возможна резекция');
 assert.doesNotMatch(await titles(),/ADRIATIC/);
 await set('extent','Распространённая');
 assert.equal(await page.locator('[data-field=local]').count(),0);
 await go('c017','IV');
 await set('m','IVB · M1');
 await set('cps','≥1');
 assert.match(await page.locator('.course li').last().innerText(),/KEYNOTE-826/);
 await set('m','IVA · без M1');
 assert.doesNotMatch(await page.locator('.course').innerText(),/KEYNOTE-826/);
 await go('c106','Резектабельная');
 await set('hist','Аденокистозная');
 assert.match(await page.locator('#stageContent').innerText(),/периневральн/);
 assert.deepEqual(errors,[]);
 console.log('Clinical navigation checks passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
