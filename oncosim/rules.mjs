import { lengthOf } from './trajectory.mjs'
import { tnm } from './generator.mjs'
import { profile, ready } from './profiles.mjs'
import { diseases } from './patient.mjs'
import { arms } from './catalog.mjs'
import { truth } from './documents.mjs'

export function recist(base, nadir, current, newLesion = false) {
  if (newLesion) return 'PD'
  if (!base) return 'NE'
  if (!current) return 'CR'
  if (current >= nadir * 1.2 && current - nadir >= 5) return 'PD'
  return current <= base * 0.7 ? 'PR' : 'SD'
}
export function evaluate(s, a) {
  const p = s.p,
    k = s.known,
    issues = [],
    warn = (x) => issues.push(x)
  if (!s.asked.includes(6)) warn('Не собран аллергологический анамнез')
  if (!k.hist) warn('Нет морфологической верификации')
  if (!k.ct) warn('Не оценена распространённость')
  if (!k.ihc) warn('Не получен рецепторный профиль')
  if (!s.diagnosis) warn('Не оформлен клинический диагноз')
  if (!s.boardReady) warn('Нет полноценного консилиума')
  if (a.type === 0) {
    const n = a.name.toLowerCase()
    if (a.id === 'demo-tchp' && !a.support.includes('Г-КСФ'))
      warn('Проверьте первичную профилактику Г-КСФ при TCHP')
    if (
      a.id === 'demo-tn' &&
      (p.her || p.er || s.met || p.stage === 'IA' || s.operated)
    )
      warn(
        'Несоответствие неоадъювантному сценарию тройного негативного РМЖ II–III стадии',
      )
    if (a.id === 'demo-tchp' && (s.met || p.stage === 'IA'))
      warn('Схема из другой группы стадий')
    if (!k.cbc || !k.chem) warn('Нет исходного ОАК или биохимии')
    if (
      /летрозол|анастрозол|тамоксифен|фулвестрант|эндокрин|экземестан/.test(
        n,
      ) &&
      !p.er
    )
      warn('Нет гормональной мишени')
    if (/трастузумаб(?! дерукстекан)|пертузумаб|^thp|^t-dm1/.test(n) && !p.her)
      warn('Нет HER2-позитивности для выбранной терапии')
    if (
      /трастузумаб|пертузумаб|доксорубицин|^thp|^t-dm1|^(dd)?ac /.test(n) &&
      !k.echo
    )
      warn('Не оценена ФВ ЛЖ')
    if (
      /олапариб|талазопариб/.test(n) &&
      (!k.genes || !p.genes.startsWith('В крови'))
    )
      warn('Не подтверждён патогенный вариант BRCA')
    if (
      a.id.startsWith('c004-') &&
      !a.id.startsWith(
        'c004-' + (s.met ? 'IV' : p.stage.replace(/[ABC]$/, '')) + '-',
      )
    )
      warn('Схема из другой группы стадий')
    if (s.progressed && a.line === s.line)
      warn('После прогрессирования проверьте необходимость смены линии')
    if (a.line < s.line) warn('Номер линии уменьшился')
    if (a.label === 'Препараты' && !a.reg)
      warn('Нет подтверждения регистрации в выгрузке РФ')
    if (!supported(a)) warn('Нет модели эффективности этой позиции')
  }
  if (a.type === 1) {
    if (s.met)
      warn('При M1 обоснование локальной операции требует отдельного разбора')
    if (s.nodes && a.axilla === 'Без вмешательства')
      warn('Не оценены подозрительные регионарные узлы')
    if (a.op === 'Секторальная резекция' && s.local > 50)
      warn(
        'Необходимо обосновать возможность сохранения органа при размере более 5 см',
      )
    if (!s.cycles && !s.met && p.stage !== 'IA' && (p.her || !p.er))
      warn('Следовало обсудить неоадъювантный подход')
  }
  if (a.type === 2) {
    if (a.field === 'Молочная железа' && s.op === 'Мастэктомия')
      warn('Проверить область после мастэктомии')
    if (a.field === 'Кости') warn('Нет описанных костных очагов')
  }
  return issues
}
export const cytotoxic = (a) =>
  /паклитаксел|доцетаксел|карбоплатин|доксорубицин|эрибулин|капецитабин|винорелбин|циклофосфамид|^THP|^AC |^ddAC /i.test(
    a.name,
  )
export const supported = (a) =>
  ['demo-tchp', 'demo-tn'].includes(a.id) ||
  a.id.startsWith('c004-') ||
  (!/^c\d{3}-/.test(a.id) &&
    /^(анастрозол|тамоксифен|летрозол|фулвестрант|паклитаксел|доцетаксел|капецитабин|трастузумаб|олапариб|эрибулин)$/i.test(
      a.name,
    ))
export function assess(s) {
  const p = s.p,
    d = s.diagnosis || {},
    k = s.known
  const criteria = [
    [
      'Жалобы, анамнез, осмотр',
      s.asked.includes(1) && s.asked.includes(4) && k.exam,
    ],
    [
      'Дифференциальный ряд',
      s.diff.length >= 2 && s.diff.includes(diseases[p.site]),
    ],
    [
      'Морфология до лечения',
      k.hist && !s.flags.includes('Нет морфологической верификации'),
    ],
    [
      profile(p) ? 'Стадирование и профильное исследование' : 'Распространённость и ИГХ до лечения',
      (profile(p) ? ready(s) : k.ct && k.ihc) &&
        !s.flags.some((x) => /распространённость|рецепторный/.test(x)),
    ],
    ['Нозология', d.dx === diseases[p.site]],
    [
      'Гистотип',
      d.hist ===
        (p.site
          ? (p.site === 8 ? 'Светлоклеточный ПКР' : p.site === 6 ? 'Уротелиальная карцинома' : 'Аденокарцинома')
          : p.hist.includes('дольковая')
            ? 'Дольковая карцинома'
            : 'Карцинома неспециального типа'),
    ],
    ['Фенотип', d.phenotype === (p.site ? 'Не применимо' : p.subtype)],
    ['Исходная cTNM', d.tnm === tnm(p)],
    ['Исходная стадия', d.stage === p.stage],
    ['Функциональный статус', d.ecog === String(p.ecog)],
    ['Резектабельность по модели', d.arm === arms[p.m ? 2 : 0]],
    ['Консилиум по полным данным', s.boardReady],
  ]
  if (p.site) {
    const total = lengthOf(s)
    for (let i = 0; i < total; i++) criteria.push([
      'Тактика • этап ' + (i + 1) + ' выполнен с первой попытки',
      s.progress > i && !s.missed?.includes(i)
    ])
  }
  if (!p.site) {
    if (p.m) criteria.push(['Системная терапия при диссеминации', s.cycles > 0])
    else criteria.push(['Локальный этап при M0', s.operated])
    criteria.push(
      [
        'Начато лечение без замечаний проверяемых правил',
        s.treated && !s.flags.length,
      ],
      ['Контроль после лечения', s.monitored],
    )
    if (s.op === 'Секторальная резекция' && !p.m)
      criteria.push(['ЛТ после органосохраняющей операции', s.irradiated])
    if (s.emergencies)
      criteria.push([
        'Реакция на осложнение и степень CTCAE',
        s.correct === s.emergencies,
      ])
    if (s.readings)
      criteria.push(['Интерпретация RECIST', s.matches === s.readings])
  }
  return {
    profile: truth(p),
    score: Math.round(
      (100 * criteria.filter((x) => x[1]).length) / criteria.length,
    ),
    criteria: criteria.map(([x, y]) => [x, !!y]),
    flags: [...new Set(s.flags)],
    alternative: p.site
      ? (p.evidence || profile(p)?.evidence || '') + ' Сопоставьте исходную стадию с последующими результатами. Варианты и сроки в модели условны.'
      : (p.m
          ? 'При M1 обсуждают системное лечение по подтипу и раннюю симптоматическую поддержку.'
          : p.stage === 'IA'
            ? 'Сопоставьте органосохраняющую операцию с последующей ЛТ и мастэктомию.'
            : 'Обсудите на консилиуме последовательность системной терапии и операции, статус узлов и показания к ЛТ.') +
        (p.er
          ? ' Оцените место эндокринотерапии.'
          : ' При отрицательных ER/PR эндокринотерапия не обоснована.') +
        (p.her
          ? ' Рассмотрите анти-HER2 подход с контролем функции сердца.'
          : '') +
        (!p.er && !p.her
          ? ' При тройном негативном фенотипе обсудите химиотерапию и критерии добавления иммунотерапии.'
          : ''),
  }
}
