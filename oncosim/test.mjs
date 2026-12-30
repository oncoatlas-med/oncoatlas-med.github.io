import assert from 'node:assert/strict'
import { create, visible, act } from './engine.mjs'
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
for (let choice = 1; choice <= 2; choice++) {
  const s = create({ choice, seed: 8, mode: 1, start: 1 })
  for (const key of [choice === 1 ? 'lung' : 'bowel', 'hist', 'ihc', 'ct']) {
    act(s, { action: 'order', key })
    act(s, { action: 'next' })
  }
  assert(visible(s).diagnosticOnly)
  assert.throws(() => act(s, { action: 'add', value: drug }))
}
console.log(
  '1000 cases,',
  alerts,
  'interruptions,',
  relapses,
  'relapses,',
  ...outcomes,
)

import { profiles } from './profiles.mjs'
import { arms, questions, tests } from './catalog.mjs'
import { report, reply } from './documents.mjs'
let count = 0
for (const [i, extra] of profiles.entries()) {
  for (const start of [0,1,2,3]) for (const mode of [0,1]) {
    const opts = {choice: i+3, start, mode, avatar: 8, seed: 41}
    if (start === 2 && !extra.screening) {
      assert.throws(() => create(opts))
      continue
    }
    const s = create(opts)
    assert.equal(visible(s).avatar, 8)
    assert.equal(s.p.complaint, s.log[0].text)
    questions.forEach((_,j) => assert(reply(s,j)))
    for (const k of Object.keys(tests)) {
      if (!['restage','follow'].includes(k)) assert(report(structuredClone(s),k),k)
    }
    const order = key => {
      act(s, {action:'order',key})
      if (tests[key][1]) act(s,{action:'next'})
    }
    act(s,{action:'note',value:{note:'Проверка'}})
    for (const key of [1,4]) act(s,{action:'ask',key})
    order('exam')
    if (start !== 3) {
      order('core')
      assert.throws(()=>order('hist'))
      order(extra.biopsy)
      order('hist')
    }
    order('ct')
    order('board')
    assert(!s.boardReady)
    order(extra.study)
    order('board')
    assert(s.boardReady)
    act(s,{action:'diff',value:[extra.dx,'НМРЛ']})
    act(s,{action:'diagnose',value:{
      dx:extra.dx, hist:i===3?'Уротелиальная карцинома':'Аденокарцинома',
      phenotype:'Не применимо', tnm:'T'+extra.t+'N0M0',
      stage:extra.stage, ecog:String(s.p.ecog), arm:arms[0],
    }})
    act(s,{action:'finish'})
    assert.equal(s.result.score,100,JSON.stringify(s.result.criteria))
    count++
  }
}
console.log(count,'new diagnostic paths')
