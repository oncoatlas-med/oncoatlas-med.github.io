import assert from 'node:assert/strict'
import { create, visible, act, restoreOrders } from './engine.mjs'
import { recist } from './rules.mjs'
import { procedures } from './catalog.mjs'
let stages = new Set(),
  subtypes = new Set(),
  outcomes = new Set(),
  alerts = 0,
  relapses = 0
const drug = {
  type: 0,
  id: 'paclitaxel',
  name: 'Паклитаксел',
  dose: 'учебная',
  cycles: 3,
  delay: 0,
  interval: 14,
  percent: 100,
  line: 1,
  support: 'Антиеметики',
}
const surgery = {
  type: 1,
  op: procedures[0],
  volume: 'Сектор с краями',
  axilla: 'БСЛУ',
  recon: 'Без реконструкции',
}
const rt = {
  type: 2,
  rod: 2,
  sod: 40,
  fractions: 20,
  field: 'Молочная железа',
  method: 'IMRT',
  goal: 'Адъювантная',
}
for (let seed = 1; seed <= 1000; seed++) {
  const params = { choice: 0, seed, start: seed % 4, mode: seed % 2 }
  const s = create(params),
    p = s.p
  const cmd = (action, key, value) =>
    act(s, { action, key, value: structuredClone(value) })
  const step = () => {
    const day = s.day
    cmd('next')
    assert(s.day >= day)
    if (s.urgent) {
      alerts++
      assert.throws(() => cmd('next'))
      cmd('triage', null, { grade: '3', help: 'Срочная госпитализация' })
    }
    if (s.pending) {
      outcomes.add(s.pending)
      cmd('read', null, s.pending)
    }
  }
  assert.deepEqual(s, create(params))
  assert(!('p' in visible(s)) && !('queue' in visible(s)))
  stages.add(p.stage)
  subtypes.add(p.subtype)
  assert.equal(
    p.stage,
    p.m
      ? 'IV'
      : p.t === '3'
        ? 'IIIA'
        : p.n
          ? 'IIB'
          : p.t === '1'
            ? 'IA'
            : 'IIA',
  )
  assert.equal(p.er, p.ihc.startsWith('ER 90'))
  assert.equal(p.her, p.ihc.includes('HER2 3+'))
  if (params.start !== 3) assert.throws(() => cmd('order', 'hist'))
  for (const key of [
    'core',
    'hist',
    'ihc',
    'ct',
    'genes',
    'cbc',
    'chem',
    'board',
  ]) {
    cmd('order', key)
    step()
  }
  assert.equal(s.boardReady, true)
  cmd('add', null, drug)
  cmd('add', null, rt)
  cmd('change', 1, 'parallel')
  cmd('run')
  cmd('adjust', null, { delay: 2, percent: 80, support: 'Антиеметики' })
  let count = 0
  while (s.queue.length) {
    assert(count++ < 18)
    step()
  }
  assert.equal(s.cycles, 3)
  assert(!s.active)
  assert(!s.result)
  assert.equal(s.correct, s.emergencies)
  cmd('add', null, { ...drug, line: 2, cycles: 1 })
  cmd('run')
  while (s.queue.length) step()
  assert.equal(s.line, 2)
  if (!s.met) {
    cmd('add', null, surgery)
    cmd('run')
    step()
    step()
    assert.equal(s.local, 0)
    for (let i = 0; i < 3; i++) {
      cmd('order', 'follow')
      step()
    }
    if (s.met) relapses++
  }
  assert(!s.result)
  cmd('finish')
  assert(s.result.score >= 0 && s.result.score <= 100)
  assert.throws(() => cmd('next'))
}
assert.equal(stages.size, 5)
assert.equal(subtypes.size, 4)
assert(alerts > 0 && relapses > 0)
assert.equal(outcomes.size, 5)
for (const [args, result] of [
  [[100, 100, 70], 'PR'],
  [[10, 10, 12], 'SD'],
  [[25, 25, 30], 'PD'],
  [[30, 30, 0], 'CR'],
  [[0, 0, 0], 'NE'],
  [[0, 0, 12, true], 'PD'],
])
  assert.equal(recist(...args), result)
import { step } from './course.mjs'
import { profiles,profile } from './profiles.mjs'
import { arms,questions,tests } from './catalog.mjs'
import { report,reply } from './documents.mjs'
import { tnm,required } from './generator.mjs'
import { diseases } from './patient.mjs'
const call=(s,action,key,value)=>act(s,{action,key,value})
function order(s,key){
  call(s,'order',key)
  if(tests[key][1])call(s,'next')
  assert(!/undefined|NaN/.test(s.log.at(-1).text))
}
const sets = new Map()
const streams = new Set()
const add=(k,v)=>{if(!sets.has(k))sets.set(k,new Set());sets.get(k).add(v)}
let count=0
const stats=diseases.map(()=>({cases:0,localized:0,nodes:0,met:0,shrink:0,stable:0,grow:0,safety:0,recurrence:0,upgraded:0}))
const expected=[[],['IB','IIB','IVB'],['IIA','IIIB','IVA'],['I','IIA','IV'],['IIA','IIIB','IVA'],['IB','IIB','IV'],['II','IIIA','IVB'],['I','IVA','IVB'],['I','III','IV']]
function run(opts) {
  const s=create(opts), p=s.p, i=p.site
  assert.deepEqual(s,create(opts))
  assert(!('p' in visible(s)) && !visible(s).course?.choices)
  assert.equal(p.stage,expected[i][opts.extent-1])
  assert.equal(!!p.m,opts.extent===3)
  assert.equal(p.n || p.m, +(opts.extent>1))
  assert.equal(s.distant,p.target??p.liver)
  assert.equal(visible(s).avatar,opts.avatar)
  assert(p.hist && p.ihc && p.genes)
  add(i,p.mm+'-'+p.hist+'-'+p.stage)
  if(opts.seed===0 && p.m)streams.add(p.responseNoise)
  const ct=report(s,'ct')
  assert.equal(ct.includes('метастазы во всех'),p.organ===1)
  assert.equal(ct.includes('обоих лёгких'),p.organ===2)
  assert.equal(ct.includes('грудных позвонках'),p.organ===3)
  if(p.m) {
    add('organs',p.organ)
    assert.equal(report(s,'liver').includes('Метастаз,'),p.organ===1)
    if(p.site===7) assert.equal(p.mCode,p.organ===3?'1b':'1c')
    if(p.site===1) assert.notEqual(p.organ,2)
  }
  assert(!ct.includes('подмышеч'))
  if(i!==7)assert(ct.includes(p.mm+' мм'))
  if(i===7)assert(p.male && report(s,'psa').includes(p.psa+' нг/мл'))
  if(i===8)assert.equal(p.t,p.mm<=40?'1a':'1b')
  if(i===1)assert(p.mm>30 && p.mm<=40)
  if(i===5)assert(p.mm>20 && p.mm<=40)
  if([2,4].includes(i))assert.equal(p.msi,p.genes.includes('MSI-H'))
  for (const [j,q] of questions.entries()){
    const a=reply(s,j)
    assert(a,q)
    if(p.male)assert(!/замечала|видела|лечилась|курила|принесла|слышала|сама\.|заметила/.test(a),a)
  }
  if(opts.seed<4) for(const k of Object.keys(tests)){
    if(!['restage','follow'].includes(k)) {
      const result=report(structuredClone(s),k)
      assert(result && !/NaN|undefined/.test(result),i+' '+k+' '+result)
    }
  }
  call(s,'ask',1);call(s,'ask',4);order(s,'exam')
  call(s,'note',null,{note:'Проверка'})
  if(opts.start!==3 && opts.start!==5){
    order(s,'core')
    assert.throws(()=>order(s,'hist'))
    if(i===7) order(s,'mpmri')
    if(i===8) order(s,'renalct')
    order(s,profile(p)?.biopsy || (i===1?'lung':'bowel'))
    order(s,'hist')
  }
  order(s,'board')
  assert(!s.boardReady)
  assert(!visible(s).course.choices)
  for (const key of required(p))if(!s.known[key])order(s,key)
  order(s,'board')
  assert(s.boardReady)
  assert.throws(()=>call(s,'add',null,drug))
  call(s,'diff',null,[diseases[i],'Воспалительное заболевание'])
  call(s,'diagnose',null,{dx:diseases[i],hist:i===8?'Светлоклеточный ПКР':i===6?'Уротелиальная карцинома':'Аденокарцинома',
    phenotype:'Не применимо',tnm:tnm(p),stage:p.stage,ecog:String(p.ecog),arm:arms[p.m?2:0]})
  let j=0
  while(step(s)){
    assert(++j<=8)
    const item=step(s), v=visible(s).course
    assert(item.label && v.choices.includes(item.label),i+' '+j)
    if(opts.seed<5){
      const copy=structuredClone(s)
      call(copy,'course',item.other)
      assert(copy.missed.includes(j-1) && !copy.queue.length)
    }
    const day=s.day
    if(item.days===0){
      assert(visible(s).urgentVisit)
      assert.throws(()=>call(s,'order','cbc'))
      assert.throws(()=>call(s,'next'))
      assert(reply(s,1).includes(p.incident===3?'Ноги':'дышать'))
    }
    if(item.alternate && opts.seed%2) {
      assert(v.choices.includes(item.alternate))
      call(s,'course',item.alternate)
    } else call(s,'course',item.label)
    if(item.days===0){
      assert(s.alertHandled && !s.queue.length)
      assert.equal(s.day,day)
      continue
    }
    assert.throws(()=>call(s,'course',item.label))
    const restored=JSON.parse(JSON.stringify(s))
    call(s,'next')
    call(restored,'next')
    assert.deepEqual(restored.log,s.log)
    assert(s.day>day && s.progress===j)
    assert(!/NaN|undefined/.test(s.log.at(-1).text))
  }
  assert.equal(visible(s).course.total,j)
  if(p.m){
    add('responses',s.response);add('line',s.line);add('toxicity',!!s.recovered)
    assert.equal(s.chart.length,3)
    assert.equal(s.chart[0].mm,p.mm+p.target)
    if(p.incident>1) {
      assert(s.alertResolved)
      add('emergency',p.incident+'-'+p.confirmed)
    }
  }else if(i===7 && !p.n)add('upgrade',s.upgrade)
  else {
    add('relapse',s.relapse)
    if(i===2)add('pN',s.nodePositive)
  }
  call(s,'finish')
  assert.equal(s.result.score,100,JSON.stringify(s.result.criteria))
  assert(s.result.profile.includes('c'+tnm(p)))
  assert.deepEqual(create(visible(s).replay).p,p)
  const row=stats[i]
  row.cases++
  row[['','localized','nodes','met'][p.level]]++
  if(p.m){
    if(s.response.startsWith('Уменьшение'))row.shrink++
    else if(s.response.startsWith('Рост'))row.grow++
    else row.stable++
    if(s.recovered)row.safety++
  }else{
    if(s.relapse && s.pd)row.recurrence++
    if(s.upgrade)row.upgraded++
  }
  count++
}
for(let choice=1;choice<=8;choice++)for(let extent=1;extent<=3;extent++)for(let seed=0;seed<48;seed++){
  const start=seed%6
  const opts={choice,extent,seed,mode:(seed>>2)%2,start,sex:choice===7||seed%3?'male':'female',avatar:seed%9}
  if(start===2 && choice>2 && !profile({site:choice}).screening){
    assert.throws(()=>create(opts));opts.start=1
  }
  run(opts)
}
for(let seed=0;seed<150;seed++)for(const sex of ['male','female','auto']){
  const s=create({choice:-1,sex,seed,start:seed%4,mode:0})
  assert(s.p.site!==0||!s.p.male)
  assert(s.p.site!==7||s.p.male)
  if(sex!=='auto')assert.equal(s.p.male,sex==='male')
}
for(let level=1;level<=3;level++){
  const {p}=create({seed:1,choice:0,start:0,extent:level})
  assert.equal(p.m?3:p.n?2:1,level)
}
assert.equal(streams.size,8)
assert.throws(()=>create({choice:0,sex:'male',seed:1,start:0}))
assert.throws(()=>create({choice:7,sex:'female',seed:1,start:0}))
for(const [k,v] of sets) {
  console.log(k,typeof k==='number'?v.size:[...v])
  assert(v.size>=(typeof k==='number'?15:k==='responses'?3:2))
}
console.log({count,breast:1000,alerts,relapses,randomSex:450})

assert.equal(sets.get('emergency').size,4)
for(const choice of diseases.keys()){
  for(const start of [4,5]){
    const s=create({seed:12,choice,start,extent:1,mode:0})
    assert.equal(!!s.known.hist,start===5)
    assert.equal(!!s.known.ihc,start===5)
    assert(s.known.cbc && s.log.every(e=>e.text && !e.text.includes('undefined')))
    assert(!visible(s).metrics)
    call(s,'batch',null,['exam','ct','ct','echo','skeletal'])
    assert.equal(visible(s).calendar.length,3)
    assert.equal(visible(s).metrics.bmi,(s.p.weight/(s.p.height/100)**2).toFixed(1))
    assert.equal(visible(s).metrics.bsa,Math.sqrt(s.p.weight*s.p.height/3600).toFixed(2))
    const before=structuredClone(s)
    assert.throws(()=>call(s,'batch',null,['hepatic','skeletal']))
    assert.deepEqual(s,before)
    call(s,'withdraw','skeletal')
    assert.throws(()=>call(s,'withdraw','skeletal'))
    while(s.queue.length)call(s,'next')
    assert(s.known.ct && s.known.echo && !s.known.skeletal)
  }
}
let scenarios=0
for(let choice=1;choice<=8;choice++)for(let organ=1;organ<=3;organ++){
  for(let event=1;event<=3;event++){
    const config={seed:17,choice,start:5,extent:3,mode:1,options:{organ,event,kidney:2,ageBand:3}}
    if((choice===1&&organ===2)||(event===3&&organ!==3)){
      assert.throws(()=>create(config));continue
    }
    const s=create(config)
    assert.equal(s.p.organ,organ)
    assert.equal(s.p.incident,event)
    assert(s.p.kidneyRisk && s.p.age>=70 && s.p.age<80)
    assert.equal(report(s,'skeletal').includes('Множественные'),organ===3)
    assert.equal(report(s,'hepatic').includes('вторичные'),organ===1)
    assert.equal(report(s,'abdo').includes('Множественные'),organ===1)
    assert.deepEqual(create({...config,options:{...config.options,event:1}}).p.mm,s.p.mm)
    scenarios++
  }
}
console.log('Additional M+ settings',scenarios)
if(process.argv.includes('--report')){
  const {writeFileSync}=await import('node:fs')
  const lines=[
    '# OncoSim 0.5.2 · Проверка процедурных случаев','',
    'Команда для повторного запуска из корня проекта — `node oncosim/test.mjs --report`.','',
    'Все числа показывают прохождения симулятора. Частоты исходов заданы программно и не являются оценками прогноза или эффективности лечения.','',
    'На каждую из восьми нозологий приходится 48 значений seed (0–47) в каждой группе распространённости. Варианты старта и режима чередуются. Врач выбирает предусмотренные сценарием решения. Контроль недопустимых действий проводится на копиях состояния.','',
    '| Нозология | N0M0 | N+M0 | M+ | Уменьшение | Стабилизация | Рост | Осложнение | Подтверждённый рецидив M0 |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...stats.slice(1).map((r,i)=>[diseases[i+1],r.localized,r.nodes,r.met,r.shrink,r.stable,r.grow,r.safety,r.recurrence].join(' | ')).map(x=>'| '+x+' |'),
    '',
    'Изменение размеров отражает первый контроль при M+. Осложнение учитывается в этих же случаях и может сочетаться с любым ответом. В группе M0 учитывается только подтверждённое метастатическое поражение после нового очага. У пациентов на активном наблюдении при раке простаты отдельно получено повышений группы ISUP — '+stats[7].upgraded+'.','',
    'Дополнительно проверено '+scenarios+' допустимых сочетаний локализации метастазов и событий при M+. Все девять нозологий проверены для двух новых стартов, отмены, пакетных назначений и расчётов. Подтверждение и исключение обеих неотложных гипотез проверены отдельно.','',
    'Дополнительно проверены 1 000 случаев РМЖ, 450 случайных сочетаний пола и нозологии, согласованность маркеров, полнота обследования перед лечением, повтор исходного профиля и восстановление очереди событий после сериализации.','',
    'Это проверка программной логики. Для учебного внедрения требуются клиническая валидация и сверка с региональными рекомендациями.'
  ]
  writeFileSync(new URL('./SIMULATION.md',import.meta.url),lines.join('\n')+'\n')
}

{
  const s=create({seed:42,choice:1,start:3,extent:1,mode:0})
  for(const key of ['nutrition', 'nephro', 'colorectal', 'gastro', 'cardio', 'pall', 'brain', 'ecg', 'ions', 'ldh', 'urine', 'coag', 'ferritin', 'cea', 'ca19', 'bronch']){
    assert(!Object.hasOwn(tests,key))
    assert.throws(()=>call(s,'order',key))
    assert.throws(()=>call(s,'batch',null,['ct',key]))
    s.queue.push({key,day:1})
  }
  s.queue.push({key:'board',day:2},{key:'ct',day:3},{key:'course',day:9})
  restoreOrders(s)
  assert.deepEqual(s.queue.map(e=>e.key),['board','ct','course'])
}
