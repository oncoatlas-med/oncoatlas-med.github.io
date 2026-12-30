// Stable draws are independent of wall clock, session id and storage operations.
export function draw(s) {
  s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0
  return s.rng / 4294967296
}
export const diseases = ['Рак молочной железы', 'НМРЛ', 'Рак ободочной кишки']
export const starts = [
  'Жалобы',
  'Случайная находка',
  'Скрининг',
  'Установленный диагноз',
]
export function patient(s, choice, start) {
  const pick = (a) => a[Math.floor(draw(s) * a.length)]
  const site = choice < 0 ? pick([0, 1, 2]) : choice
  const age = pick([52, 55, 58, 61, 64, 68])
  const side = pick(['правой', 'левой'])
  const loc = [
    side + ' молочной железы, верхненаружный квадрант',
    'верхней доли правого лёгкого',
    'сигмовидной кишки',
  ][site]
  const [mm, n, m, stage] =
    site === 1
      ? [36, 0, 0, 'IB']
      : site === 2
        ? [32, 0, 0, 'IIA']
        : pick(
            [
              [16, 0, 0, 'IA'],
              [28, 0, 0, 'IIA'],
              [34, 1, 0, 'IIB'],
              [58, 1, 0, 'IIIA'],
              [42, 1, 1, 'IV'],
            ].slice(0, start === 2 ? 3 : 5),
          )
  const t =
    site === 1 ? '2a' : site === 2 ? '3' : mm <= 20 ? '1' : mm <= 50 ? '2' : '3'
  const subtype = pick([
    'HR+ HER2−',
    'HR+ HER2+',
    'HR− HER2+',
    'Тройной негативный',
  ])
  const er = subtype.startsWith('HR+'),
    her = subtype.includes('HER2+')
  const hist = site
    ? 'Аденокарцинома G2'
    : (er && !her && draw(s) < 0.32
        ? 'Инвазивная дольковая карцинома'
        : 'Инвазивная карцинома неспециального типа') + (er ? ' G2' : ' G3')
  const ihc = [
    `ER ${er ? 90 : 0}%, PR ${er ? 60 : 0}%, HER2 ${her ? '3+' : pick(['0', '1+'])}, Ki-67 ${er && !her ? pick([15, 28]) : pick([45, 65])}%`,
    'TTF-1 и Napsin A положительны, p40 отрицательный',
    'CDX2 и SATB2 положительны, экспрессия белков MMR сохранена',
  ][site]
  const genes =
    site === 1
      ? 'EGFR del19 выявлена, ALK без перестройки'
      : site === 2
        ? 'KRAS G12D, BRAF V600E не выявлен'
        : pick([
            'В крови выявлен патогенный вариант BRCA1',
            'Патогенных вариантов BRCA1/2 в крови не выявлено',
          ]) +
          '. В опухоли PIK3CA H1047R ' +
          pick(['выявлен', 'не выявлен'])
  const ecog = m ? 1 : pick([0, 1])
  const symptom = [
    'нащупала уплотнение в ' + side + ' груди',
    'меня беспокоит сухой кашель',
    'заметила кровь в стуле',
  ][site]
  const complaint =
    start === 0
      ? 'Я ' + symptom + '.'
      : start === 1
        ? 'Меня направили из-за случайной находки на ' +
          ['КТ грудной клетки', 'рентгенограмме грудной клетки', 'КТ живота'][
            site
          ] +
          '.'
        : start === 2
          ? [
              'После маммографии меня вызвали повторно.',
              'После низкодозной КТ направили на обследование.',
              'Тест кала на скрытую кровь положительный.',
            ][site]
          : 'Я принесла заключение после биопсии. Что дальше?'
  return {
    site,
    age,
    side,
    loc,
    mm,
    n,
    m,
    t,
    stage,
    subtype: site ? hist : subtype,
    er: !site && er,
    her: !site && her,
    hist,
    ihc,
    genes,
    ecog,
    complaint,
    name:
      pick(['Ирина', 'Вера', 'Марина', 'Елена', 'Наталья']) +
      ' ' +
      pick(['Петровна', 'Викторовна', 'Игоревна', 'Алексеевна']),
    duration: pick([2, 4, 6]),
    history: pick([
      'Гипертензия, принимаю амлодипин.',
      'Сахарный диабет 2 типа, принимаю метформин.',
      'Хронических болезней нет, лекарств не принимаю.',
    ]),
    family: pick(['У мамы был рак яичника.', 'У близких о раке не слышала.']),
    weight: pick([60, 68, 75, 82]),
    height: pick([159, 164, 170]),
    growth: draw(s),
    sensitivity: draw(s),
  }
}
