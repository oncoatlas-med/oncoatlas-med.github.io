import { ages,spread,incidents,renal } from './scenarios.mjs'
import { extents } from './generator.mjs'
import { profiles } from './profiles.mjs'
import { MockSimulationProvider } from './api.mjs'
import { diseases, starts } from './patient.mjs'
import {
  questions,
  tests,
  procedures,
  modalities,
  hypotheses,
  arms,
  historyTypes,
  loadAtlas,
} from './catalog.mjs'
import { describe } from './engine.mjs'
import { supported } from './rules.mjs'

const api = new MockSimulationProvider(),
  $ = (q) => document.querySelector(q)
const root = $('#root'),
  dialog = $('dialog'),
  panel = $('#panel')
let s,
  records,
  atlas = [],
  busy = false,
  page = 'visit',
  timer
const h = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
    .replaceAll('>', '&gt;')
const btn = (id, label, cls = '') =>
  `<button type="button" data-go="${id}" class="${cls}">${label}</button>`
const field = (key, title, list, val) =>
  `<label>${title}<select name="${key}">${list.map((v) => `<option ${v == val ? 'selected' : ''}>${h(v)}</option>`).join('')}</select></label>`
const num = (key, title, val, min = 1, max = 100, step = 1) =>
  `<label>${title}<input type="number" name="${key}" required min="${min}" max="${max}" step="${step}" value="${val}"></label>`
const form = (id, html, label = 'Сохранить') =>
  `<form id="${id}">${html}<button class="primary wide">${label}</button></form>`
const modes = ['Учебный', 'Экзаменационный']
function popup(title, html) {
  document.body.append($('#error'))
  $('#error').hidden = true
  panel.innerHTML =
    '<div class="row"><h2>' +
    title +
    '</h2>' +
    btn('close', 'Закрыть', 'plain') +
    '</div>' +
    html
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function error(e) {
  const el = $('#error')
  ;(dialog.open ? panel : document.body).append(el)
  el.hidden = false
  el.textContent = e.message || e
  clearTimeout(timer)
  timer = setTimeout(() => (el.hidden = true), 4400)
}
const icon = (n) =>
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
  [
    'M4 4h16v12H9l-5 4z M8 8h8M8 12h4',
    'M5 3v7a5 5 0 0010 0V3M4 3h3m6 0h3M10 15v1a5 5 0 0010 0v-3M18 10a2 2 0 104 0 2 2 0 10-4 0',
    'M8 3h8m-6 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
    'M4 18L18 4m-3-1 6 6M3 21l4-1L19 8l-3-3L4 17z',
    'M3 7l9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5',
    'M8 11a4 4 0 100-8 4 4 0 100 8M1 21a7 7 0 0114 0m0-17a4 4 0 010 7m2 3q5 1 5 7',
    'M5 12l7-7a5 5 0 017 7l-7 7a5 5 0 01-7-7M9 8l7 7',
    'M2 12h5l3-8 4 16 3-8h5',
    'M5 21V4h14v17zM9 9h6M9 13h6M9 17h3',
    'M3 5h18v16H3zM7 3v5m10-5v5M3 10h18M8 15h8',
    'M5 3h14v18H5zM8 7h8M8 12h2m4 0h2M8 16h2m4 0h2',
  ][n] +
  '"/></svg>'
const portrait = (i, male=false) => `<span class="portrait face${i}${male?' male':''}" role="img" aria-label="Аватар ${i+1}"></span>`
const portraits = Array.from({length:9}, (_,i) => portrait(i))
async function menu() {
  records = await api.list()
  s = null
  page = 'visit'
  const unfinished = records.filter((x) => x.score == null)
  $('#status').textContent = 'Симулятор'
  root.innerHTML = `<section class="hero"><div><small>ОНКОАТЛАС &nbsp; / &nbsp; КЛИНИЧЕСКАЯ ПРАКТИКА</small><h1>Виртуальный<br>онкологический пациент</h1><p>Проведите консультацию, соберите доказательства, составьте план лечения и проследите за состоянием пациента.</p><div class="buttons">${btn('new', '＋ Новый пациент', 'primary')}${unfinished.length ? btn('open:' + unfinished[0].id, 'Продолжить случай →') : ''}</div></div><aside class="faces">${portraits.map((x,i)=>i%2?portrait(i,true):x).join('')}</aside></section>
 <div class="menu">${btn('history', icon(8) + 'История прохождений <b>' + records.length + ' ›</b>')}${btn('stats', icon(7) + 'Статистика <b>›</b>')}</div>
 <section class="note"><strong>Версия 0.5.2</strong> &nbsp; 9 нозологий • Процедурные случаи с выбором распространённости. Биология опухоли и результаты контроля зависят от параметров случая. Случаи сохраняются только в этом браузере.</section>`
}
function newCase() {
  popup(
    'Новый пациент',
    form(
      'newcase',
      field('sex', 'Пол пациента', ['Автоматически','Мужчина','Женщина']) +
      field('choice', 'Нозология', ['Случайная', ...diseases], diseases[0]) +
        field('start', 'Начальная ситуация', starts) +
        field('extent','Распространённость',extents) +
        field('mode', 'Режим', modes) +
        field('ageBand','Возраст',ages) +
        '<div id="variants">' + field('kidney','Функция почек',renal) +
        '<div id="metOptions">'+field('organ','Локализация метастазов',spread)+
        field('incident','После первого контроля',incidents)+'</div></div>' +
        '<small id="variantHint"></small>' +
        '<details><summary>Выбрать портрет</summary><label class="check"><input type="radio" name="avatar" value="-1" checked>Автоматически</label><div class="faces">' +
        portraits.map((face,i) => `<label><input type="radio" name="avatar" value="${i}" aria-label="Портрет ${i+1}">${face}</label>`).join('') +
        '</div></details>' +
        '<p>В учебном режиме доступны подсказки. На экзамене разбор откроется после завершения.</p><details><summary>Повторить по seed</summary>' +
        num(
          'seed',
          'Число для воспроизведения',
          crypto.getRandomValues(new Uint32Array(1))[0],
          0,
          4294967295,
        ) +
        '</details>',
      'Начать консультацию',
    ),
  )
  const choice = panel.querySelector('[name=choice]'), start = panel.querySelector('[name=start]')
  const sex = panel.querySelector('[name=sex]')
  const seed = panel.querySelector('[name=seed]')
  const {extent,organ,incident,kidney}=panel.querySelector('form').elements
  function sync(e) {

    if (e?.target === sex && ((sex.selectedIndex === 1 && choice.selectedIndex === 1) ||
        (sex.selectedIndex === 2 && choice.selectedIndex === 8))) choice.selectedIndex = 0
    choice.options[1].disabled = sex.selectedIndex === 1
    choice.options[8].disabled = sex.selectedIndex === 2
    const specific = choice.selectedIndex>1
    const show = specific && extent.selectedIndex===3
    panel.querySelector('#variants').hidden=!specific
    panel.querySelector('#metOptions').hidden=!show
    panel.querySelector('#variantHint').textContent=!specific ?
      'Выберите конкретную нозологию кроме РМЖ для настройки функции почек и вариантов M+.' :
      show?'Неврологический сценарий связан с поражением костей.':'Для выбора локализации метастазов и внепланового события установите M+.'
    if(!specific)kidney.selectedIndex=0
    if(!show)organ.selectedIndex=incident.selectedIndex=0
    organ.options[2].disabled=choice.selectedIndex===2
    if(organ.selectedOptions[0].disabled)organ.selectedIndex=0
    if(incident.selectedIndex===3){
      if(e?.target===organ && organ.selectedIndex!==3)incident.selectedIndex=0
      else organ.selectedIndex=3
    }
    const auto = sex.selectedIndex === 0
    const male = sex.selectedIndex === 1 || (auto && (choice.selectedIndex === 8 ||
        (choice.selectedIndex > 1 && Number(seed.value)%2 === 1)))
    const unknown = auto && choice.selectedIndex === 0
    panel.querySelector('.faces').hidden = unknown
    panel.querySelector('summary').textContent = unknown ? 'Для выбора портрета укажите пол или нозологию' :
      'Портрет · ' + (male ? 'мужчина' : 'женщина') + ' · 9 вариантов'
    if (unknown) panel.querySelector('[name=avatar]').checked = true
    panel.querySelectorAll('.portrait').forEach(x => x.classList.toggle('male', male))
    const extra = profiles.find(p => p.dx === choice.value)
    start.options[2].disabled = !!extra && !extra.screening
    if (start.selectedOptions[0].disabled) start.selectedIndex = 0
  }
  choice.onchange = sex.onchange = extent.onchange = organ.onchange = incident.onchange = seed.oninput = sync
  sync()
}
const card = (e) =>
  `<article><small>День ${e.day} · ${historyTypes[e.group]}</small><b>${h(e.title)}</b>${h(e.text)}</article>`
function chart() {
  if (!s.chart.length) return ''
  const top = Math.max(1, ...s.chart.map((v) => v.mm))
  return (
    (s.procedural?'<h3>Отслеживаемые очаги, мм</h3><p>Первичный очаг и один измеряемый отдалённый очаг при его наличии. Костные очаги без мягкотканного компонента не суммируются. Учебная динамика, без оценки по RECIST.</p>':'<h3>Сумма диаметров, мм</h3>') + '<table><thead><tr><th>День</th><th>мм</th><th>Динамика</th></tr></thead><tbody>' +
    s.chart
      .map(
        (v) =>
          '<tr><td>' +
          v.day +
          '</td><td>' +
          v.mm +
          '</td><td><meter max="' +
          top +
          '" value="' +
          v.mm +
          '"></meter></td></tr>',
      )
      .join('') +
    '</tbody></table>'
  )
}
const journal = () => s.log.slice().reverse().map(card).join('')
const toolNames = [
  'Опрос пациента',
  'Осмотр',
  'Исследования',
  'Биопсия и морфология',
  'Диагноз и TNM',
  'Запросить консилиум',
  'План лечения',
  'Контроль и наблюдение',
  'Заметки врача',
  'Назначения и сроки',
  'Расчёты и результаты',
]
const tools = ['ask', 'exam', 'lab', 'bio', 'dx', 'order:board', 'plan', 'control', 'notes', 'calendar', 'metrics']
const hint = () =>
  s.course?.info || (s.course?.choices ? 'Сопоставьте результаты в карте и выберите следующий этап в плане лечения.' : !s.asked.length
    ? 'Начните с жалоб и влияния симптомов на активность.'
    : !s.known.exam
      ? 'Сопоставьте анамнез с данными осмотра.'
      : !s.tissue
        ? 'Локализуйте очаг и выберите способ получения ткани.'
        : !s.known.hist
          ? 'Проверьте, направлен ли материал на гистологию.'
          : !s.diagnosis
            ? 'Каких данных не хватает для оценки распространённости и биологии опухоли?'
            : 'Проверьте полноту данных перед консилиумом и план контроля.')
function workspace() {
  dialog.close()
  document.body.append($('#error'))
  window.scrollTo(0, 0)
  if (s.result) return review()
  $('#status').textContent = modes[s.mode] + ' · День ' + s.day
  const events = s.log.filter((e) => e.group === 2 || e.group === 5)
  const last = s.log.at(-1)
  const attention = s.urgent || s.reading
  root.innerHTML = `<div class="row heading">${btn('menu', '‹ Меню', 'plain')}<small>✓ Сохранено на устройстве</small>${btn('finish', 'Завершить случай', 'plain')}</div>
 <div class="mobile">${['Карта', 'Приём', 'Инструменты'].map((t, i) => btn('tab:' + i, t, page === ['file', 'visit', 'tools'][i] ? 'selected' : '')).join('')}</div>
 <div class="desk ${page}">
 <section class="file"><h2>${icon(8)} Карта пациента</h2><h3>${h(s.name)}</h3><p>${s.asked.includes(0) ? h(s.log.find((e) => e.title === questions[0]).text) : 'Возраст не уточнён'} · ${s.male ? 'Мужчина':'Женщина'}</p>
 <div class="note">${h(s.log[0].text)}</div>
 ${s.diff.length ? '<h4>Гипотезы</h4>' + h(s.diff.join(', ')) : ''}
 ${
   s.asked.length
     ? '<details><summary>Анамнез · ' +
       s.asked.length +
       '</summary>' +
       s.log
         .filter((e) => e.group === 1)
         .map(card)
         .join('') +
       '</details>'
     : ''
 }
 ${s.diagnosis ? card(s.log.findLast((e) => e.title === 'Клиническое заключение')) : ''}
 <h4>Результаты · ${events.length}</h4>${events.slice(-2).reverse().map(card).join('') || '<p>Заключений пока нет</p>'}
 ${btn('journal', 'Вся карта и журнал →', 'wide')}${chart()}</section>
 <section class="visit"><h2>${icon(0)} Консультация</h2>
 <div class="conversation">${portrait(s.avatar,s.male)}<div>
 <small>${h(s.name)}</small><div class="bubble">${h(s.log[0].text)}</div>
 ${last.group === 1 ? '<div class="bubble mine">' + h(last.title) + '</div><div class="bubble">' + h(last.text) + '</div>' : ''}
 ${btn('ask', 'Задать вопрос ›', 'wide')}</div></div>
 ${last.group > 1 ? card(last) : ''}
 ${
   s.urgentVisit ? '<div class="urgent">'+btn('plan','Срочно • оценить симптомы','primary wide')+'</div>' :
   attention
     ? '<div class="urgent">' +
       btn(
         s.urgent ? 'triage' : 'read',
         s.urgent
           ? 'Срочно • оценить осложнение'
           : 'Интерпретировать результат',
         'primary wide',
       ) +
       '</div>'
     : '<div class="next">' +
       (s.waiting.length
         ? '<p>Ожидается • ' + s.waiting.join(', ') + '</p>' + (s.calendar.length?btn('calendar','Сроки и отмена','plain'):'')
         : '') +
       (s.active ? '<p>Выполняется лечебный план</p>' : '') +
       (s.hasNext
         ? btn('next', 'Перейти к следующему событию →', 'primary wide')
         : s.course?.choices ? btn('plan','Выбрать тактику →','primary wide')
         : s.course && s.course.index === s.course.total ? btn('finish','Перейти к разбору','primary wide')
         : '<p>Выберите действие в инструментах врача</p>') +
       '</div>'
 }
 ${s.mode ? '' : '<details><summary>Подсказка преподавателя</summary><p>' + h(s.advice || hint()) + '</p></details>'}</section>
 <section class="tools"><h2>${icon(4)} Инструменты</h2>${tools.map((id, i) => btn(id, icon(i) + (id === 'order:board' && s.waiting.includes(tests.board[0]) ? 'Консилиум назначен' : toolNames[i]) + '<b>›</b>', 'tool')).join('')}
 <p>${s.course?.total ? 'Тактика · выполнено ' + s.course.index + ' из ' + s.course.total : 'Данные учебного случая'}</p>
 ${btn('refs', 'Шкалы и калькуляторы ↗', 'plain')}</section></div>`
}
function review() {
  const r = s.result
  $('#status').textContent = 'Разбор случая'
  root.innerHTML =
    '<section class="review">' +
    btn('menu', '‹ Главное меню', 'plain') +
    (s.replay?btn('replay','Повторить исходный случай','plain'):'') +
    '<h1>Разбор случая · ' +
    r.score +
    '%</h1><small>Выполнение учебных критериев • seed ' +
    s.seed +
    '</small><p>' +
    h(r.profile) +
    '</p><h2>Клинические решения</h2>' +
    r.criteria
      .map(
        ([x, y]) =>
          '<article>' +
          (y ? '✓ Выполнено' : '○ Не подтверждено') +
          ' — ' +
          x +
          '</article>',
      )
      .join('') +
    '<h2>Проверка безопасности</h2>' +
    h(
      r.flags.join('. ') ||
        'Срабатываний нет. Проверка неполная и не подтверждает безопасность.',
    ) +
    (s.procedural ? '<h2>Обоснование стадии</h2>' : '<h2>Возможная тактика</h2>') +
    r.alternative +
    chart() +
    '<p>Баллы не зависят от исхода. Невыполненные этапы при раннем завершении остаются незачтёнными.</p>' +
    btn('refs', 'Источники и ограничения') +
    '<details><summary>Все решения и результаты</summary>' +
    journal() +
    '</details></section>'
}
function diagnosis() {
  const d = s.diagnosis || {}
  popup(
    'Диагноз и стадирование',
    form(
      'diff',
      hypotheses
        .map(
          (x) =>
            '<label class="check"><input type="checkbox" name="hyp" value="' +
            x +
            '" ' +
            (s.diff.includes(x) ? 'checked' : '') +
            '>' +
            x +
            '</label>',
        )
        .join(''),
      'Зафиксировать гипотезы',
    ) +
      '<h3>Исходный клинический диагноз</h3>' +
      form(
        'diagnose',
        field('dx', 'Нозология', hypotheses, d.dx) +
          field(
            'hist',
            'Гистология',
            [
              'Не определена',
              'Карцинома неспециального типа',
              'Дольковая карцинома',
              'Аденокарцинома',
              'Плоскоклеточная карцинома',
              'Уротелиальная карцинома',
              'Светлоклеточный ПКР',
            ],
            d.hist,
          ) +
          field(
            'phenotype',
            'Фенотип',
            [
              'Не определён',
              'HR+ HER2−',
              'HR+ HER2+',
              'HR− HER2+',
              'Тройной негативный',
              'Не применимо',
            ],
            d.phenotype,
          ) +
          '<div class="grid">' +
          ['T', 'N', 'M']
            .map((k, i) =>
              field(
                k,
                k,
                [
                  ['X', '0', '1', '1a', '1b', '1c', '2', '2a', '2b', '3', '4'],
                  ['X', '0', '1', '1a', '2', '3'],
                  ['X', '0', '1', '1a', '1b', '1c', '1c1'],
                ][i],
                d[k],
              ),
            )
            .join('') +
          '</div>' +
          field(
            'stage',
            'Исходная стадия',
            [
              'Не определена',
              'I',
              'IA',
              'IB',
              'II',
              'IIA',
              'IIB',
              'IIIA',
              'IIIB',
              'IIIC',
              'IV',
              'IVA',
              'IVB',
            ],
            d.stage,
          ) +
          field('ecog', 'ECOG', ['Не оценён', 0, 1, 2, 3, 4], d.ecog) +
          field('arm', 'Резектабельность', ['Не оценена', ...arms], d.arm),
      ),
  )
}
const adjust = () =>
  num('percent', 'Доля от плановой дозы, %', 100, 1, 100) +
  num('delay', 'Отсрочка, дней', 0, 0, 60) +
  field('support', 'Сопровождение', [
    'Без сопровождения',
    'Антиеметики',
    'Антиеметики и Г-КСФ',
    'Г-КСФ',
  ])
function plan() {
  const referrals = s.course?.index || s.waiting.length > s.calendar.length ? '' :
    '<details><summary>Профильные консультации</summary>' + orders('surgeon radio uro') + '</details>'

  if (!s.known.hist && (s.male || s.procedural))
    return popup('План лечения',referrals + 'Для выбора тактики получите морфологическое заключение.')
  if (s.course) {
    const v = s.course
    return popup('План лечения', referrals +
      (v.total ? '<p>Выполнено этапов ' + v.index + ' из ' + v.total + '</p>' +
      '<progress class="trajectory" max="' + v.total + '" value="' + v.index + '"></progress>' : '') +
      (v.index ? '<details><summary>Предыдущие этапы</summary>' +
        s.log.filter(e => e.title.startsWith('Результат этапа') || e.title.startsWith('План •')).map(card).join('') + '</details>' : '') +
      (s.log.findLast(e=>e.title.startsWith('Результат этапа')) ? card(s.log.findLast(e=>e.title.startsWith('Результат этапа'))) : '') +
      '<h3>' + h(v.info || v.prompt) + '</h3>' +
      (v.choices || []).map((x,i) => btn('course:'+i,h(x),'wide')).join('') +
      '<p>Варианты тактики ограничены условиями случая. Сроки и вероятности условны.</p>')
  }
  popup(
    'План лечения', referrals +
    (s.active
      ? '<p>Активный этап</p>' +
        s.current.map((x) => '<article>' + h(x) + '</article>').join('') +
        (s.canAdjust ? btn('adjust', 'Коррекция цикла') : '') +
        btn('stop', 'Остановить план')
      : '') +
      s.plan
        .map(
          (a, i) =>
            (i
              ? '<center>' +
                (a.parallel ? '＋ одновременно' : '↓') +
                '</center>'
              : '') +
            '<article><b>' +
            modalities[a.type] +
            '</b>' +
            h(describe(a)) +
            '<div class="buttons">' +
            (i
              ? btn('up:' + i, '↑') +
                btn(
                  'parallel:' + i,
                  a.parallel ? 'Последовательно' : 'Параллельно',
                )
              : '') +
            (i < s.plan.length - 1 ? btn('down:' + i, '↓') : '') +
            btn('remove:' + i, 'Удалить') +
            '</div></article>',
        )
        .join('') +
      '<h3>Добавить этап</h3>' +
      modalities.map((x, i) => btn('add:' + i, '＋ ' + x, 'wide')).join('') +
      '<p>Параллельный запуск возможен для ЛТ и системного этапа. Совместимость автоматически не проверяется.</p>' +
      (s.plan.length && !s.active
        ? btn('run', 'Запустить план', 'primary wide')
        : ''),
  )
}
function add(i) {
  const body = [
    field('label', 'Каталог', ['Схемы', 'Препараты']) +
      '<label>Поиск<input id="search" placeholder="Название или МНН"></label><label>Выбор<select required name="id"></select></label><p id="details"></p>' +
      '<label>Плановая доза и единицы по компонентам<input required maxlength="350" pattern=".*[0-9].*" title="Укажите числовую дозу с единицами" name="dose" placeholder="Учебная запись без персональных данных"></label>' +
      num('line', 'Линия', s.line || 1, 1, 20) +
      num('cycles', 'Число циклов', 1, 1, 40) +
      num('interval', 'Интервал, дней', 21, 7, 90) +
      adjust(),
    field('op', 'Операция', procedures) +
      field('volume', 'Объём', [
        'Сектор с краями',
        'Вся железа',
        'Железа с сохранением кожи',
      ]) +
      field('axilla', 'Лимфодиссекция', [
        'Без вмешательства',
        'БСЛУ',
        'Аксиллярная диссекция',
      ]) +
      field('recon', 'Реконструкция', [
        'Без реконструкции',
        'Имплант',
        'Аутологичная',
      ]) +
      '<p>Лобэктомия и колэктомия вне модели.</p>',
    field('method', 'Метод', ['3D-CRT', 'IMRT', 'VMAT']) +
      field('goal', 'Цель', ['Адъювантная', 'Паллиативная', 'Радикальная']) +
      field('field', 'Область', [
        'Молочная железа',
        'Грудная стенка',
        'Железа и регионарные узлы',
        'Кости',
      ]) +
      num('rod', 'РОД, Гр', '', 0.1, 30, 0.01) +
      num('sod', 'СОД, Гр', '', 0.1, 100, 0.01) +
      num('fractions', 'Число фракций', '', 1, 70),
  ]
  popup(
    modalities[i],
    form(
      'add',
      '<input type="hidden" name="type" value="' + i + '">' + body[i],
      'Добавить в план',
    ),
  )
  if (i === 0) {
    const f = $('#add'),
      sel = f.elements.id
    function detail() {
      const a = atlas.find((x) => x.id === sel.value)
      $('#details').textContent = a
        ? (supported(a) ? 'Демо-модель. ' : 'Ответ не поддерживается. ') +
          a.details
        : 'Нет совпадений'
      f.querySelector('button').disabled = !a || !supported(a)
    }
    function refresh() {
      const term = $('#search').value.toLowerCase()
      sel.innerHTML = atlas
        .filter(
          (x) =>
            x.kind === f.elements.label.value &&
            x.name.toLowerCase().includes(term),
        )
        .map(
          (x) => '<option value="' + h(x.id) + '">' + h(x.name) + '</option>',
        )
        .join('')
      detail()
    }
    $('#search').oninput = f.elements.label.onchange = refresh
    sel.onchange = detail
    refresh()
  }
}
const orders = (keys) =>
  keys
    .split(' ')
    .map((k) =>
      btn(
        'order:' + k,
        tests[k][0] +
          (s.waiting.includes(tests[k][0]) ? ' · назначено' :
            (s.known[k] ? ' · повторить' : '') + (tests[k][1] ? ' · ' + tests[k][1] + ' дн.' : ' · сразу') + ' ＋'),
        'wide',
      ),
    )
    .join('')
async function send(action, key, value, again = false) {
  s = await api.send(s.id, s.revision, { action, key, value })
  page = 'visit'
  workspace()
  if (again) plan()
}
async function click(id) {
  const [cmd, k] = id.split(':'),
    i = +k
  switch (cmd) {
    case 'menu':
      await menu()
      break
    case 'close':
      dialog.close()
      break
    case 'replay':
      if (s?.replay) {
        s = await api.start(s.replay)
        page = 'visit'
        workspace()
      }
      break
    case 'new':
      newCase()
      break
    case 'open':
      s = await api.get(k)
      workspace()
      break
    case 'history':
      popup(
        'История прохождений',
        records
          .map((v) =>
            btn(
              'open:' + v.id,
              h(v.name) +
                ' · ' +
                modes[v.mode] +
                ' · день ' +
                v.day +
                ' · ' +
                (v.score == null ? 'Продолжить' : v.score + '%') +
                '<br><small>' +
                new Date(v.updated).toLocaleString('ru') +
                '</small>',
              'wide',
            ),
          )
          .join('') || 'Случаев пока нет.',
      )
      break
    case 'stats': {
      const done = records.filter((v) => v.score != null)
      popup(
        'Статистика',
        'Начато — ' +
          records.length +
          ' · завершено — ' +
          done.length +
          modes
            .map((x, i) => {
              const a = done.filter((v) => v.mode === i)
              return (
                '<p>' +
                x +
                ' · ' +
                a.length +
                ' случаев. Средняя оценка ' +
                (a.length
                  ? Math.round(a.reduce((t, v) => t + v.score, 0) / a.length) +
                    '%'
                  : '—') +
                '</p>'
              )
            })
            .join(''),
      )
      break
    }
    case 'tab':
      page = ['file', 'visit', 'tools'][i]
      workspace()
      break
    case 'journal':
      popup('Карта и журнал', chart() + journal())
      break
    case 'ask':
      popup(
        'Опрос пациента',
        questions
          .map((x, j) =>
            j === 8 && s.male ? '' : btn('question:' + j, (s.asked.includes(j) ? '✓ ' : '') + x, 'wide'),
          )
          .join(''),
      )
      break
    case 'question':
      return send('ask', i)
    case 'exam':
      return send('order', 'exam')
    case 'notes':
      popup('Заметки врача', form('note', '<label>Наблюдения и план<textarea name="note" maxlength="1500" required rows="5" placeholder="Только данные учебного случая"></textarea></label>') +
        s.log.filter(e => e.title === 'Заметка врача').reverse().map(card).join(''))
      break
    case 'calendar':
      calendar()
      break
    case 'withdraw':
      await send('withdraw',k)
      calendar()
      break
    case 'metrics':
      metrics()
      break
    case 'lab':
      popup(
        'Исследования',
        btn('calendar','Назначить несколько исследований','wide') +
        '<input type="search" aria-label="Найти исследование" placeholder="Поиск по названию">' +
        Object.entries({
          ...groups(),
        }).map(([name, keys]) => '<div class="group"><h3>' + name + '</h3>' + orders(keys) + '</div>').join('') +
        '<p id="empty" hidden>Исследование не найдено</p>',
      )
      panel.querySelector('input').oninput = e => {
        const norm = x => x.toLowerCase().replaceAll('ca','са').replace(/[^а-яёa-z0-9]/g, '')
        const q = norm(e.target.value)
        for (const group of panel.querySelectorAll('.group')) {
          for (const b of group.querySelectorAll('button'))
            b.hidden = !norm(b.textContent).includes(q)
          group.hidden = !group.querySelector('button:not([hidden])')
        }
        $('#empty').hidden = !!panel.querySelector('.group:not([hidden])')
      }
      break
    case 'bio':
      popup(
        'Биопсия и морфология',
        orders('core node lung bowel liver gastric fnb turb renal' + (s.male?' prostate':'')) +
          '<h3>Анализ материала</h3>' +
          orders('hist ihc genes'),
      )
      break
    case 'control':
      popup(
        'Контроль и наблюдение',
        (s.course ? btn('plan','Контроль в плане лечения','wide') : orders('restage follow')) +
          chart(),
      )
      break
    case 'order':
      return send('order', k)
    case 'dx':
      diagnosis()
      break
    case 'course':
      return send('course', s.course.choices[i])
    case 'plan':
      plan()
      break
    case 'add':
      if (!i && !atlas.length) atlas = await loadAtlas()
      add(i)
      break
    case 'up':
    case 'down':
    case 'remove':
    case 'parallel':
      return send('change', i, cmd, true)
    case 'adjust':
      popup('Коррекция предстоящего цикла', form('adjust', adjust()))
      break
    case 'stop':
      popup(
        'Смена тактики',
        '<p>Удалить невыполненные этапы? Полученные результаты сохранятся.</p>' +
          btn('cancelPlan', 'Остановить лечение'),
      )
      break
    case 'cancelPlan':
      return send('stop')
    case 'run':
    case 'next':
      return send(cmd)
    case 'read':
      popup(
        'RECIST 1.1 • таргетные очаги',
        card(s.log.at(-1)) +
          ['CR', 'PR', 'SD', 'PD', 'NE']
            .map((x) => btn('score:' + x, x, 'wide'))
            .join(''),
      )
      break
    case 'score':
      return send('read', null, k)
    case 'triage':
      popup(
        'Неотложное состояние',
        card(s.log.at(-1)) +
          form(
            'triage',
            field('grade', 'CTCAE v5.0', [1, 2, 3, 4]) +
              field('help', 'Решение', [
                'Плановый визит',
                'Срочная госпитализация',
                'Продолжение цикла',
              ]),
          ),
      )
      break
    case 'finish':
      popup(
        'Завершить случай?',
        '<p>Продолжить его после разбора будет нельзя.</p>' +
          btn('done', 'Получить разбор', 'primary'),
      )
      break
    case 'done':
      return send('finish')
    case 'refs':
      popup(
        'ОнкоАтлас',
        '<p>Справочные инструменты открываются отдельно.</p>' +
          [
            ['scales/ecog', 'ECOG'],
            ['calculators/recist', 'RECIST 1.1'],
            ['calculators/bsa', 'Площадь тела'],
            [
              'scales/ctcae',
              'CTCAE v6.0 • в симуляции для лихорадки используется v5.0',
            ],
          ]
            .map(
              ([url, name]) =>
                '<p><a href="../#' +
                url +
                '" target="_blank" rel="noopener">' +
                name +
                ' ↗</a></p>',
            )
            .join('') +
          '<a href="https://github.com/oncoatlas-med/oncoatlas-med.github.io/tree/main/oncosim#readme" target="_blank" rel="noopener">Источники и ограничения ↗</a>',
      )
      break
  }
}
async function submit(f) {
  const data = new FormData(f),
    a = Object.fromEntries(data)
  for (const input of f.querySelectorAll(
    'input[type=number],input[type=hidden]',
  ))
    a[input.name] = Number(input.value)
  if (f.getAttribute('id') === 'newcase') {
    s = await api.start({
      choice: diseases.indexOf(a.choice),
      start: starts.indexOf(a.start),
      mode: modes.indexOf(a.mode),
      seed: a.seed,
      extent: extents.indexOf(a.extent),
      options:{ageBand:ages.indexOf(a.ageBand),organ:spread.indexOf(a.organ),event:incidents.indexOf(a.incident),kidney:renal.indexOf(a.kidney)},
      avatar: Number(a.avatar),
      sex: a.sex === 'Мужчина' ? 'male' : a.sex === 'Женщина' ? 'female' : 'auto',
    })
    workspace()
    return
  }
  if(f.id==='batch'){
    await send('batch',null,data.getAll('test'))
    calendar()
    return
  }
  if (f.getAttribute('id') === 'diagnose')
    a.tnm = 'T' + a.T + 'N' + a.N + 'M' + a.M
  if (f.getAttribute('id') === 'add' && a.type === 0) {
    const item = atlas.find((x) => x.id === a.id)
    a.name = item.name
    a.reg = item.details.includes('Есть совпадение')
  }
  return send(
    f.getAttribute('id'),
    null,
    f.getAttribute('id') === 'diff' ? data.getAll('hyp') : a,
    f.getAttribute('id') === 'add',
  )
}
async function safely(fn) {
  if (busy) return
  busy = true
  try {
    await fn()
  } catch (e) {
    error(e)
  } finally {
    busy = false
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]')
  if (b) safely(() => click(b.dataset.go))
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  safely(() => submit(e.target))
})
dialog.onclose = () => {
  const el = $('#error')
  if (el) {
    el.hidden = true
    document.body.append(el)
  }
}
safely(menu)

function groups(){
  return {
    'Лаборатория':'cbc chem'+(s.male?' psa':''),
    'Осмотр и функциональная диагностика':'dre spirometry echo',
    'Визуализация':'mam us ct abdo pelvis panct renalct hepatic skeletal spine'+(s.male?' mpmri':''),
    'Эндоскопия':'colon gast eus cysto'
  }
}
function calendar(){
  const due=s.calendar.map(({key,day})=>
    '<div class="due"><div><small>День '+day+'</small><br>'+h(tests[key][0])+'</div>'+btn('withdraw:'+key,'Отменить','plain')+'</div>').join('')
  const items=Object.entries(groups()).map(([name,keys])=>
    '<details><summary>'+name+'</summary>'+keys.split(' ').map(k=>{
      const pending=s.calendar.some(x=>x.key===k)
      return '<label class="check"><input type="checkbox" name="test" value="'+k+'" '+(pending?'disabled':'')+'>'+
        h(tests[k][0])+' <small>· '+(pending?'назначено':(s.known[k]?'повтор · ':'')+'день '+(s.day+tests[k][1]))+'</small></label>'
    }).join('')+'</details>').join('')
  popup('Назначения и сроки',
    '<h3>Сегодня · день '+s.day+'</h3>'+(due||'<p>Ожидаемых исследований нет.</p>')+
    (s.urgentVisit || s.course?.index || s.waiting.length>s.calendar.length && s.course ?
      '<p>Продолжите этап в плане лечения.</p>'+btn('plan','План лечения','wide'):
      '<h3>Пакет исследований</h3>'+form('batch',items,'Назначить выбранные')))
  const f=panel.querySelector('#batch')
  if(f){
    const refresh=()=>{
      const n=f.querySelectorAll('input:checked').length
      f.querySelector('button').disabled=!n
      f.querySelector('button').textContent='Назначить выбранные · '+n
    }
    f.onchange=refresh
    refresh()
  }
}
function metrics(){
  const m=s.metrics
  const history=s.log.filter(e=>e.group===2||e.group===5).reverse()
  const title=x=>x.title.replace(/^Из направления • /,'')
  const names=[...new Set(history.map(title))]
  popup('Расчёты и результаты',
    (m?'<div class="measures"><article><small>ИМТ</small><b>'+m.bmi+' кг/м²</b></article><article><small>Площадь тела</small><b>'+m.bsa+' м²</b></article></div>'+
      '<p>Исходный осмотр · '+m.height+' см, '+m.weight+' кг. Площадь поверхности тела рассчитана по формуле Мостеллера.</p>':
      '<p>Для расчётов нужны рост и масса тела.</p>'+btn('exam','Выполнить осмотр','wide'))+
    chart()+(history.length?field('filter','Сравнить результаты',['Все результаты',...names])+'<div id="results"></div>':'<p>Результатов пока нет.</p>'))
  const picker=panel.querySelector('[name=filter]')
  if(!picker)return
  picker.onchange=()=>{panel.querySelector('#results').innerHTML=history.filter(x=>!picker.selectedIndex||title(x)===picker.value).map(card).join('')}
  picker.onchange()
}
