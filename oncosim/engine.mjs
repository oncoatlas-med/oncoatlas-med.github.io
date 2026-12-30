import { configure } from './scenarios.mjs'
import { courseView, step } from './course.mjs'
import { ready } from './profiles.mjs'
import { draw, patient, starts } from './patient.mjs'
import { questions, tests, procedures, modalities } from './catalog.mjs'
import { report, reply, burden } from './documents.mjs'
import { evaluate, assess, recist, cytotoxic, supported } from './rules.mjs'

function log(s, title, text, group = 3) {
  s.log.push({ day: s.day, title, text, group })
}
function queue(s, key, days, data = {}) {
  s.queue.push({ key, day: s.day + days, ...data })
  s.queue.sort(
    (a, b) =>
      a.day - b.day || Number(b.key === 'urgent') - Number(a.key === 'urgent'),
  )
}
function resetBase(s) {
  s.base = s.nadir = s.local + s.distant
  s.newLesion = false
}
export function create({ seed, choice, start, mode, id, avatar, sex, extent = 0, options={}, generation=5 }) {
  const s = {
    id,
    seed,
    initial: {seed,choice,start,mode,avatar,sex,extent,options,generation},
    rng: seed,
    start,
    mode,
    day: 0,
    log: [],
    queue: [],
    asked: [],
    known: {},
    plan: [],
    flags: [],
    diff: [],
    chart: [],
    cycles: 0,
    line: 0,
    emergencies: 0,
    correct: 0,
    matches: 0,
    readings: 0,
  }
  const p = (s.p = patient(s, choice, start, sex, extent))
  if(generation>=5) configure(p,seed,options)
  s.avatar = Number.isInteger(avatar) && avatar >= 0 && avatar < 9 ? avatar : seed % 9
  s.local = p.mm
  s.nodes = p.n
  s.distant = p.m ? (p.target ?? p.liver ?? 24) : 0
  s.met = !!p.m
  resetBase(s)
  log(s, starts[start], p.complaint, 0)
  if(start===4 || start===5){
    const incoming=['mam','ct','colon','gast','colon','panct','cysto','mpmri','renalct'][p.site]
    for(const k of ['cbc',p.site===7?'psa':'chem',incoming]){
      s.known[k]=true
      log(s,'Из направления • '+tests[k][0],report(s,k),2)
    }
  }
  if (start === 3 || start===5) {
    s.tissue = s.known.hist = true
    log(s, 'Выписка', report(s, 'hist'), 2)
    if(start===5){
      s.known.ihc=true
      log(s,'Из направления • '+tests.ihc[0],report(s,'ihc'),2)
    }
  }
  return s
}
export function visible(s) {
  const {
    id,
    day,
    mode,
    log,
    asked,
    known,
    plan,
    diff,
    diagnosis,
    chart,
    result,
    urgent,
    line,
  } = s
  return structuredClone({
    id,
    day,
    mode,
    log,
    asked,
    known,
    plan,
    diff,
    diagnosis,
    chart,
    result,
    urgent,
    line,
    avatar: s.avatar ?? s.seed % 9,
    name: s.p.name,
    procedural: !!s.p.proc,
    male: !!s.p.male,
    course: courseView(s),
    advice: s.mode ? null : s.advice,
    active: !!s.active,
    canAdjust: s.queue.some((e) => e.key === 'treat' && e.a.type === 0),
    current: s.queue
      .filter((e) => ['treat', 'radiation', 'path'].includes(e.key))
      .map((e) => describe(e.a)),
    reading: !!s.pending,
    metrics:s.known.exam ? {height:s.p.height,weight:s.p.weight,
      bmi:(s.p.weight/(s.p.height/100)**2).toFixed(1),
      bsa:Math.sqrt(s.p.height*s.p.weight/3600).toFixed(2)} : null,
    calendar:s.queue.filter(e=>Object.hasOwn(tests,e.key)).map(e=>({key:e.key,day:e.day})),
    urgentVisit: !!(s.alert && !s.alertHandled),
    waiting: s.queue.filter(e => tests[e.key] || e.key === 'course').map(e => e.key === 'course' ? 'Этап тактики · день ' + e.day : tests[e.key][0]),
    hasNext: s.queue.length > 0,
    tissue: s.tissue,
    seed: result ? s.seed : undefined,
    replay: result && s.initial ? {generation:4,...s.initial} : undefined,
  })
}
function check(ok, msg) {
  if (!ok) throw Error(msg)
}
function control(s, follow) {
  if (follow) {
    if (
      !s.local &&
      !s.distant &&
      draw(s) < (0.09 + 0.21 * s.p.growth) * (s.adjuvant ? 0.6 : 1)
    ) {
      s.distant = 16
      s.met = s.newLesion = true
    } else {
      for (const k of ['local', 'distant'])
        if (s[k]) s[k] += Math.round(3 + draw(s) * 10 * s.p.growth)
    }
  }
  const mm = s.local + s.distant
  const score = recist(s.base, s.nadir, mm, s.newLesion)
  const text =
    burden(s) +
    ' Сумма ' +
    mm +
    ' мм. Исходно ' +
    s.base +
    ' мм, надир ' +
    s.nadir +
    ' мм.' +
    (s.newLesion ? ' Новый очаг в печени.' : '')
  s.chart.push({ day: s.day, mm })
  s.pending = score
  if (score === 'PD') s.progressed = true
  s.nadir = Math.min(s.nadir, mm)
  if (s.treated) s.monitored = true
  log(s, follow ? 'Визит наблюдения' : 'Контроль • измерения', text, 5)
}
function schedule(s) {
  if (!s.plan.length) {
    s.active = false
    return
  }
  const group = [s.plan.shift()]
  while (s.plan[0]?.parallel) group.push(s.plan.shift())
  s.active = group.length
  for (const a of group)
    queue(s, 'treat', a.type === 0 ? a.delay + 1 : group.length === 2 ? 1 : 3, {
      a,
      cycle: 1,
    })
}
function completed(s) {
  s.active -= 1
  if (!s.active) schedule(s)
}
function treat(s, { a, cycle }) {
  const flags = evaluate(s, a)
  if (cycle === 1) {
    s.advice = flags.join('. ')
    s.flags.push(...flags)
    log(s, 'Начало этапа • ' + modalities[a.type], describe(a), 4)
  }
  s.treated = true
  if (a.type === 1) {
    const residual = s.local,
      positive = !!s.nodes
    s.local = 0
    s.operated = true
    s.op = a.op
    s.tissue = true
    if (a.axilla !== 'Без вмешательства') s.nodes = 0
    resetBase(s)
    log(
      s,
      'Протокол операции',
      a.op +
        ' на ' +
        s.p.side +
        ' молочной железе. Удалено ' +
        a.volume +
        '. ' +
        a.axilla +
        '. Реконструкция — ' +
        a.recon +
        '. Материал маркирован, направлен на исследование. Гемостаз достигнут.',
      4,
    )
    queue(s, 'path', 6, { residual, positive, a })
    return
  }
  if (a.type === 2) {
    queue(s, 'radiation', Math.ceil((a.fractions * 7) / 5), { a })
    return
  }
  s.cycles++
  if (cycle === 1) {
    s.line = a.line
    resetBase(s)
    s.progressed = false
  }
  const match = !flags.some((x) =>
    /мишени|позитивности|BRCA|другой группы|Несоответствие/.test(x),
  )
  const effective =
    match && draw(s) < ((0.4 + 0.49 * s.p.sensitivity) * a.percent) / 100
  if (!s.local && !s.distant && effective) s.adjuvant = true
  for (const k of ['local', 'distant'])
    if (s[k]) {
      s[k] = Math.round(
        s[k] *
          (effective ? 0.52 + draw(s) * 0.32 : 1 + draw(s) * s.p.growth * 0.55),
      )
      if (s[k] < 4) s[k] = 0
    }
  if (!s.local && effective) s.nodes = 0
  if (!effective && !s.met && draw(s) < 0.13 * s.p.growth) {
    s.met = s.newLesion = true
    s.distant = 14
  }
  log(
    s,
    'Линия ' + a.line + ' • цикл ' + cycle + ' из ' + a.cycles,
    a.name +
      ' · ' +
      a.dose +
      ' · введено ' +
      a.percent +
      '% плановой дозы. ' +
      a.support,
    4,
  )
  if (
    cytotoxic(a) &&
    draw(s) < ((a.support.includes('Г-КСФ') ? 0.07 : 0.23) * a.percent) / 100
  )
    queue(s, 'urgent', Math.min(6, a.interval - 1))
  if (cycle < a.cycles) queue(s, 'treat', a.interval, { a, cycle: cycle + 1 })
  else queue(s, 'response', a.interval)
}
export function describe(a) {
  if (a.type === 0)
    return (
      a.name +
      ' · ' +
      a.dose +
      ' · ' +
      a.percent +
      '% · линия ' +
      a.line +
      ' · ' +
      a.cycles +
      ' цикл., каждые ' +
      a.interval +
      ' дн. · отсрочка ' +
      a.delay +
      ' дн. · ' +
      a.support
    )
  if (a.type === 1) return [a.op, a.volume, a.axilla, a.recon].join(' · ')
  return [
    a.method,
    a.goal,
    a.field,
    'РОД ' + a.rod + ' Гр',
    'СОД ' + a.sod + ' Гр',
    a.fractions + ' фр.',
  ].join(' · ')
}
function next(s) {
  check(s.queue.length, 'Назначьте исследование, лечение или наблюдение.')
  const e = s.queue.shift(),
    k = e.key
  s.day = e.day
  if (k === 'course' && s.p.proc) {
    const item = step(s)
    const result = item.run(s,e.choice)
    s.progress=(s.progress||0)+1
    log(s,'Результат этапа '+s.progress,result,5)
  } else if (k === 'course') {
    const item = step(s)
    let result = item.result
    if (item.op) {
      s.operated = true
      s.local = 0
    }
    if (s.p.site === 2 && !s.progress) {
      s.nodePositive = draw(s) < 0.5
      if (s.nodePositive) result = 'После резекции сигмовидной кишки pT3N1a, cM0, R0. Метастаз 5 мм в 1 из 19 лимфоузлов, G2, pMMR.'
    }
    if (s.p.site === 7 && s.progress === 2) {
      s.upgrade = draw(s) < 0.5
      result += s.upgrade ? ' Очаг увеличился до 14 мм. Глисон 4+3, ISUP 3.' :
        ' Очаг стабилен. Глисон 3+3, ISUP 1, объём поражения прежний.'
    }
    if ([4,6].includes(s.p.site) && !s.progress) s.cycles = 1
    if (s.p.site === 4 && !s.progress) s.hadRT = true
    s.progress = (s.progress || 0) + 1
    log(s, 'Результат этапа ' + s.progress, result, 5)
  } else if (k === 'urgent') {
    s.urgent = true
    s.emergencies++
    log(
      s,
      'Срочно • внеплановое обращение',
      'Озноб, температура 38,7 °C, АЧН 0,6 ×10⁹/л, АД 118/74. Признаков органной недостаточности нет. План приостановлен.',
      5,
    )
  } else if (k === 'treat') treat(s, e)
  else if (k === 'path') {
    const { residual: r, positive, a } = e
    s.known.hist = true
    log(
      s,
      'Послеоперационная морфология',
      (r
        ? s.p.hist + ', инвазивный компонент ' + r + ' мм.'
        : 'Инвазивной опухоли в ложе нет. Опухолевое ложе с фиброзом.') +
        ' Края свободны. ' +
        (a.axilla === 'Без вмешательства'
          ? 'Узлы не представлены.'
          : (positive ? '1' : '0') +
            ' из ' +
            (a.axilla === 'БСЛУ' ? 3 : 12) +
            ' узлов с метастазом.'),
      2,
    )
    completed(s)
  } else if (k === 'radiation') {
    s.hadRT = true
    if (e.a.field !== 'Кости') {
      if (s.operated) {
        s.adjuvant = true
        s.irradiated = e.a.field.toLowerCase().includes('железа')
      } else if (e.a.field !== 'Грудная стенка' && draw(s) < 0.6)
        s.local = Math.round(s.local * 0.7)
    }
    log(
      s,
      'Завершена ЛТ',
      describe(e.a) + '. Локальная гиперемия кожи без десквамации.',
      4,
    )
    completed(s)
  } else if (k === 'response') {
    control(s, false)
    completed(s)
  } else if (k === 'restage' || k === 'follow') control(s, k === 'follow')
  else {
    const doc = report(s, k)
    s.known[k] = true
    if (k === 'board' && ready(s))
      s.boardReady = true
    log(s, tests[k][0], doc, 2)
  }
}
// Filter pending orders retired in 0.5.2 without changing historical reports.
const retired = new Set(['nutrition', 'nephro', 'colorectal', 'gastro', 'cardio', 'pall', 'brain', 'ecg', 'ions', 'ldh', 'urine', 'coag', 'ferritin', 'cea', 'ca19', 'bronch'])
export function restoreOrders(s) {
  s.queue = s.queue.filter(e => !retired.has(e.key))
  return s
}
export function act(s, { action, key, value: a }) {
  check(!s.result, 'Случай завершён')
  if(s.alert && !s.alertHandled)
    check(['course','finish','note','ask'].includes(action),'Сначала оцените внеплановое обращение')
  if (s.urgent)
    check(
      ['triage', 'finish'].includes(action),
      'Сначала оцените неотложное состояние',
    )
  if (s.pending)
    check(
      ['read', 'finish'].includes(action),
      'Сначала интерпретируйте контроль',
    )
  switch (action) {
    case 'batch': {
      check(Array.isArray(a) && a.length && a.every(k=>Object.hasOwn(tests,k)),'Выберите исследования')
      const trial=structuredClone(s)
      for(const k of new Set(a))act(trial,{action:'order',key:k})
      Object.assign(s,trial)
      break
    }
    case 'withdraw': {
      const pos=s.queue.findIndex(e=>e.key===key)
      check(pos>=0 && Object.hasOwn(tests,key),'Отмена недоступна')
      s.queue.splice(pos,1)
      log(s,'Назначение отменено',tests[key][0])
      break
    }
    case 'course': {
      const view = courseView(s), item = step(s)
      check(view?.choices?.includes(key), 'Этап недоступен')
      check(!s.queue.length, 'Сначала получите ожидаемые результаты')
      if (key !== item.label && key !== item.alternate) {
        s.missed = [...new Set([...(s.missed || []), view.index])]
        s.flags.push(key + ' — ' + item.reason)
        log(s, 'Решение отложено', s.mode ? 'Этап не выполнен. Выберите другую тактику.' : item.reason)
        break
      }
      log(s, 'План • этап ' + (view.index + 1), key, 4)
      queue(s, 'course', item.days + (key===item.alternate?4:0), {choice:key})
      if(item.days===0) next(s)
      break
    }
    case 'note':
      check(typeof a.note === 'string' && a.note.trim() && a.note.length <= 1500, 'Введите заметку до 1500 символов')
      log(s, 'Заметка врача', a.note.trim(), 3)
      break
    case 'ask':
      check(questions[key], 'Нет вопроса')
      if (!s.asked.includes(key)) s.asked.push(key)
      log(s, questions[key], reply(s, key), 1)
      break
    case 'order':
      check(Object.hasOwn(tests,key), 'Нет исследования')
      check(!s.alert || s.alertResolved,'Сначала завершите внеплановый этап')
      if (['psa','mpmri','prostate'].includes(key)) check(s.p.male, 'В этом случае исследование неприменимо')
      if (key === 'prostate') check(s.known.mpmri, 'Для навигации нужна МРТ простаты')
      if (key === 'renal') check(s.known.renalct, 'Сначала уточните мишень на многофазной КТ')
      if (s.p.site && (s.progress || s.queue.some(e => e.key === 'course')))
        check(key === 'genes' || key === 'ihc', 'После начала этапа контроль доступен в плане лечения')
      if (s.p.site && s.known.hist && key === 'restage') throw Error('Контроль включён в этапы плана лечения')
      check(!s.queue.some((e) => e.key === key), 'Уже назначено')
      if (key === 'hist') check(s.tissue, 'Нет материала биопсии')
      if (['ihc', 'genes'].includes(key))
        check(s.known.hist, 'Сначала получите гистологию')
      if (key === 'follow') {
        check(
          !s.p.site,
          'Контроль включён в этапы плана лечения',
        )
        check(!s.active, 'Сначала завершите активный этап')
      }
      if (!tests[key][1]) {
        s.known[key] = true
        log(s, tests[key][0], report(s, key), 2)
      } else {
        queue(s, key, tests[key][1])
        log(s, 'Назначение', tests[key][0])
      }
      break
    case 'diff':
      s.diff = a
      log(s, 'Гипотезы', a.join(', '))
      break
    case 'diagnose':
      s.diagnosis = a
      log(
        s,
        'Клиническое заключение',
        [
          a.dx,
          a.hist,
          a.phenotype,
          'c' + a.tnm,
          a.stage,
          'ECOG ' + a.ecog,
          a.arm,
        ].join(' · '),
      )
      break
    case 'add':
      check(!s.p.site, 'Откройте этапы плана после морфологической верификации')
      if (a.type === 0)
        check(supported(a), 'Нет модели ответа для этой позиции')
      if (a.type === 1)
        check(
          (a.op === procedures[0]) === (a.volume === 'Сектор с краями'),
          'Уточните объём резекции для выбранной операции',
        )
      if (a.type === 1)
        check(
          procedures.slice(0, 2).includes(a.op) &&
            !s.operated &&
            !s.plan.some((v) => v.type === 1) &&
            !s.queue.some((e) => e.a?.type === 1),
          'Операция вне модели или уже назначена',
        )
      if (a.type === 2)
        check(
          Math.abs(a.rod * a.fractions - a.sod) < 0.01,
          'СОД не совпадает с РОД × число фракций',
        )
      a.parallel = false
      s.plan.push(a)
      log(s, 'В план', describe(a))
      break
    case 'change': {
      const i = key,
        j = i + (a === 'up' ? -1 : 1)
      check(s.plan[i], 'Этап не найден')
      if (a === 'remove') s.plan.splice(i, 1)
      else if (a === 'parallel') s.plan[i].parallel = !s.plan[i].parallel
      else if (s.plan[j]) [s.plan[i], s.plan[j]] = [s.plan[j], s.plan[i]]
      if (s.plan.length) s.plan[0].parallel = false
      log(
        s,
        'Обновление плана',
        s.plan
          .map((v, i) => (i ? (v.parallel ? ' + ' : ' → ') : '') + describe(v))
          .join('') || 'План очищен',
      )
      break
    }
    case 'run':
      check(
        !s.queue.some((v) => v.key === 'follow'),
        'Завершите назначенный визит наблюдения',
      )
      check(s.plan.length && !s.active, 'Нет доступного плана')
      for (let i = 1; i < s.plan.length; i++)
        if (s.plan[i].parallel)
          check(
            !s.plan[i - 1].parallel &&
              [s.plan[i].type, s.plan[i - 1].type].sort().join() === '0,2',
            'Параллельно поддерживаются только системная и лучевая терапия',
          )
      schedule(s)
      log(s, 'План запущен', 'Этапы выполняются по событиям.')
      break
    case 'adjust': {
      const e = s.queue.find((v) => v.key === 'treat' && v.a.type === 0)
      check(e, 'Нет предстоящего цикла')
      e.a.percent = a.percent
      e.day += a.delay
      e.a.support = a.support
      s.queue.sort(
        (a, b) =>
          a.day - b.day ||
          Number(b.key === 'urgent') - Number(a.key === 'urgent'),
      )
      log(
        s,
        'Коррекция',
        a.percent + '% · отсрочка ' + a.delay + ' дн. · ' + a.support,
      )
      break
    }
    case 'stop':
      s.queue = s.queue.filter(
        (e) => tests[e.key] || ['urgent', 'path'].includes(e.key),
      )
      s.active = s.queue.some((e) => e.key === 'path') ? 1 : 0
      s.plan = []
      log(
        s,
        'Смена тактики',
        'Невыполненные лечебные этапы отменены. Можно составить новый план.',
      )
      break
    case 'next':
      next(s)
      break
    case 'triage':
      if (a.grade === '3' && a.help === 'Срочная госпитализация') s.correct++
      else
        s.flags.push(
          'Фебрильная нейтропения G3 — проверьте степень и срочность помощи',
        )
      s.urgent = false
      for (const e of s.queue) e.day += 7
      s.day += 7
      s.advice =
        'Фебрильная нейтропения G3. В модели требуется срочная госпитализация.'
      log(
        s,
        'Неотложная помощь',
        a.help +
          ' · CTCAE ' +
          a.grade +
          '. В модели сработал протокол безопасности. После стационарной помощи температура и АЧН нормализовались.',
        5,
      )
      break
    case 'read': {
      const expected = s.pending
      s.readings++
      if (a === expected) s.matches++
      else
        s.flags.push(
          'Оценка ' + a + ' при расчётном ' + expected + ' на день ' + s.day,
        )
      log(
        s,
        'Оценка ответа',
        a + (s.mode ? '' : ' · расчёт модели ' + expected),
        5,
      )
      s.pending = null
      break
    }
    case 'finish':
      if (s.pending || s.urgent || (s.alert && !s.alertHandled))
        s.flags.push('Случай завершён без оценки последнего события')
      s.result = assess(s)
      break
    default:
      throw Error('Действие не поддерживается')
  }
}
