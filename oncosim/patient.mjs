import { generate } from './generator.mjs'
import { profiles, profile } from './profiles.mjs'
// Stable draws are independent of wall clock, session id and storage operations.
export function draw(s) {
  s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0
  return s.rng / 4294967296
}
export const diseases = ['Рак молочной железы', 'НМРЛ', 'Рак ободочной кишки', ...profiles.map(x => x.dx)]
export const starts = [
  'Жалобы',
  'Случайная находка',
  'Скрининг',
  'Установленный диагноз',
  'Направление с исследованиями',
  'Второе мнение',
]
export function patient(s, choice, start, sex = 'auto', extent = 0) {
  const pick = (a) => a[Math.floor(draw(s) * a.length)]
  const pool = diseases.map((_, i) => i).filter(i =>
    !(sex === 'male' && i === 0) && !(sex === 'female' && i === 7) &&
    (start !== 2 || i < 3 || profile({site:i}).screening))
  const site = choice < 0 ? pick(pool) : choice
  if (!pool.includes(site)) throw Error('Проверьте пол, нозологию и начальную ситуацию')
  const male = site === 7 || (site !== 0 && (sex === 'male' || (sex === 'auto' && (s.seed & 1) === 1)))
  // Split clinical streams after site selection. Keep v0.3 breast draws stable.
  if(site) {
    let x = (s.seed ^ Math.imul(site,0x9e3779b9)) >>> 0
    x = Math.imul(x ^ (x >>> 16),0x85ebca6b)
    x = Math.imul(x ^ (x >>> 13),0xc2b2ae35)
    s.rng = (x ^ (x >>> 16)) >>> 0
  }
  const extra = profile({site})
  if (start === 2 && extra && !extra.screening) throw Error('Скрининг не предусмотрен в этом случае')
  const age = pick([52, 55, 58, 61, 64, 68])
  const side = pick(['правой', 'левой'])
  const loc = extra?.loc ?? [
    side + ' молочной железы, верхненаружный квадрант',
    'верхней доли правого лёгкого',
    'сигмовидной кишки',
  ][site]
  const [mm, n, m, stage] =
    extra ? [extra.mm, 0, 0, extra.stage] : site === 1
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
            ].filter((row,i) => extent ? (row[2]?3:row[1]?2:1) === extent : start !== 2 || i<3),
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
    extra ? extra.genes : site === 1
      ? 'EGFR del19 выявлена, ALK без перестройки'
      : site === 2
        ? 'KRAS G12D, BRAF V600E не выявлен'
        : pick([
            'В крови выявлен патогенный вариант BRCA1',
            'Патогенных вариантов BRCA1/2 в крови не выявлено',
          ]) +
          '. В опухоли PIK3CA H1047R ' +
          pick(['выявлен', 'не выявлен'])
  const ecog = !extra && m ? 1 : pick([0, 1])
  const symptom = [
    'нащупала уплотнение в ' + side + ' груди',
    'кашляю без мокроты',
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
  const data = {
    male, site,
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
    name: male ? pick(['Алексей','Игорь','Сергей','Михаил','Павел','Виктор']) + ' ' +
      pick(['Петрович','Андреевич','Иванович','Алексеевич']) :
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
    weight: pick(male ? [71,79,84,90] : [60,68,75,82]),
    height: pick(male ? [170,176,182] : [159,164,170]),
    growth: draw(s),
    sensitivity: draw(s),
    ...(extra && {
      loc: extra.loc, mm: extra.mm, n: 0, m: 0, t: extra.t, stage: extra.stage,
      hist: extra.hist, subtype: extra.hist, ihc: extra.ihc, genes: extra.genes,
      complaint: [extra.symptom, extra.finding, extra.screening, 'У меня есть заключение по опухоли. Что дальше?'][start],
    }),
  }
  if(start===4)data.complaint='Меня направили с результатами обследования. Нужно ли уточнить характер образования?'
  if(start===5)data.complaint='Хочу получить второе мнение до начала лечения. Все выписки со мной.'
  if (male) {
    data.family = data.family.replace('слышала','слышал')
    data.complaint = data.complaint.replace('заметила','заметил').replace('принесла','принёс').replace('видела','видел')
  }
  return site ? generate(data,extent,start,()=>draw(s)) : data
}
