import {metastaticReport} from './scenarios.mjs'
// Sampling weights are scenario coverage choices, not estimates of incidence.
export const extents = ['Случайная','Без поражения узлов и метастазов','Регионарные узлы, M0','Отдалённые метастазы']
const nodes = ['', 'корня правого лёгкого', 'вдоль сигмовидных сосудов', 'перигастральный',
  'мезоректальный', 'перипанкреатический', 'обтураторный слева', 'внутренний подвздошный слева', 'паракавальный']
const groups = [null,
  ['IB','IIB','IVB'], ['IIA','IIIB','IVA'], ['I','IIA','IV'],
  ['IIA','IIIB','IVA'], ['IB','IIB','IV'], ['II','IIIA','IVB'],
  ['I','IVA','IVB'], ['I','III','IV']]
const mCodes = ['', '1c1','1a','1','1a','1','1b','1c','1']
export const tnm = p => 'T'+p.t+'N'+(p.nCode ?? p.n)+'M'+(p.mCode ?? p.m)
export function generate(p, extent, start, random) {
  const int = (a,b) => a+Math.floor(random()*(b-a+1))
  const pick = (...a) => a[int(0,a.length-1)]
  const site = p.site
  const level = extent || int(1,start===2 ? 2 : 3)
  if(![1,2,3].includes(level)) throw Error('Проверьте распространённость')
  const advanced = level>1, met = level===3
  const mm = [0,int(31,40),int(24,58),int(21,49),int(25,51),int(21,40),int(18,47),
    advanced?int(16,28):int(6,12),advanced?int(45,69):int(18,40)][site]
  const t = ['', '2a','3','2','3','2','2',advanced?'2b':'1c',advanced?'1b':'1a'][site]
  const n = +(level===2 || (met && random()<0.65))
  Object.assign(p,{proc:4,level,mm,t,n,m:+met,stage:groups[site][level-1],
    nCode:n && [2,4].includes(site)?'1a':String(n),mCode:met?mCodes[site]:'0',
    node:n?'Один подозрительный регионарный лимфоузел ('+nodes[site]+'), короткая ось '+int(15,23)+' мм.':'Подозрительных регионарных лимфоузлов нет.',
    liver:met?int(21,44):0,grade:pick(1,2,2,3),depth:int(1,5),
    hb:[2,3,4,6].includes(site)?int(100,129):int(122,151),
    loss:start===0?int(0,met?10:4):0,ecog:met?pick(0,1,1,2):pick(0,1),
    duration:int(2,12),kidneyRisk:random()<0.23,marker:int(16,80),
    responseNoise:random(),relapseNoise:random(),toxNoise:random(),pathNoise:random()})
  if (site===1) {
    p.driver=pick('EGFR','ALK','negative')
    p.hist='Аденокарцинома G'+p.grade
    p.ihc='TTF-1 и Napsin A положительны, p40 отрицательный. PD-L1 TPS '+pick(0,5,35,65,90)+'%'
    p.genes={EGFR:'EGFR del19 выявлена, ALK без перестройки',ALK:'Перестройка ALK выявлена, EGFR без активирующих вариантов',negative:'В расширенной панели не выявлены доступные в модели драйверные мишени'}[p.driver]
  }
  if ([2,4].includes(site)) {
    p.hist='Аденокарцинома G'+p.grade
    p.msi=site===2 ? random()<0.3 : met && random()<0.3
    p.ras=pick(true,false)
    p.ihc='CDX2 и SATB2 положительны. '+(p.msi?'Утрата MSH2 и MSH6, dMMR':'Экспрессия белков MMR сохранена, pMMR')
    p.genes=(p.msi?'MSI-H':'MSS')+', '+(p.ras?'KRAS G12D':'KRAS и NRAS без мутаций')+', BRAF V600E не выявлен'
  }
  if (site===3) {
    p.hist='Тубулярная аденокарцинома G'+p.grade
    p.her2=pick(true,false)
    p.ihc='HER2 '+(p.her2?'3+':'0')+', pMMR, PD-L1 CPS '+pick(1,5,10)
  }
  if (site===5) {
    p.hist='Протоковая аденокарцинома G'+p.grade
    p.brca=random()<0.25
    p.genes='KRAS '+pick('G12D','G12V')+'. В крови '+(p.brca?'выявлен патогенный вариант BRCA2':'патогенных вариантов BRCA1/2 не выявлено')
  }
  if (site===6) {
    p.genes=pick('Выявлен вариант FGFR3 S249C','В исследованных участках FGFR3 изменений нет')
    p.ihc=pick('GATA3 и уроплакин II положительны','GATA3 и p63 положительны')
  }
  if (site===7) {
    p.psa=advanced?int(220,met?1500:650)/10:int(43,84)/10
    p.hist='Ацинарная аденокарцинома, '+(advanced?pick('Глисон 4+4=8, ISUP 4','Глисон 4+5=9, ISUP 5')+', поражено '+int(6,12)+' из 16 столбиков':'Глисон 3+3=6, ISUP 1, поражено '+int(1,2)+' из 16 столбиков, до 10%')
    p.volume=int(40,59)
  }
  if (site===8) {
    p.grade=advanced?pick(2,3):pick(1,2)
    p.hist='Светлоклеточный почечно-клеточный рак, WHO/ISUP '+p.grade
  }
  p.subtype=p.hist
  p.evidence=['','Диаметр более 3 и не более 4 см без инвазии соседних структур.',
    'Есть инвазия параколической клетчатки.', 'Инвазия собственной мышечной оболочки. Использована клиническая группировка AJCC 8.',
    'Выход в мезоректальную клетчатку на '+p.depth+' мм.', 'Диаметр более 2 и не более 4 см, артериальной инвазии нет.',
    'В препарате ТУР выявлена инвазия детрузора.', (advanced?'Пальпируется поражение более половины одной доли.':'Непальпируемая опухоль, ISUP 1.')+' ПСА '+p.psa+' нг/мл.',
    'Узел ограничен почкой, диаметр '+mm+' мм.'][site]+' '+p.node+(met?' Множественные метастазы только в печени.':' Отдалённых очагов не выявлено.')
  return p
}
export function required(p) {
  return [[],['ct','ihc','genes','spirometry'],['ct','ihc','colon'],['ct','eus','gast','ihc'],
    ['ct','pelvis','colon','ihc'],['ct','panct'],['ct','cysto','chem'],
    ['psa','dre','mpmri',...(p.level>1?['ct']:[])],['ct','renalct','chem']][p.site]
    .concat(p.m && ![6,8].includes(p.site)?['chem']:[])
    .concat(p.m && [2,4,5].includes(p.site)?['genes']:[])
}

export function findings(s,k) {
  const p=s.p, i=p.site, mm=p.mm+' мм'
  const liver=metastaticReport(p) || (p.m?'В обеих долях печени множественные метастазы во всех сегментах, крупнейший '+p.liver+' мм. По условию радикальное удаление всех очагов невозможно.':'Отдалённых метастазов не выявлено.')
  if(k==='ct') return (i===7?'Простата оценена отдельно по МРТ.':'Образование '+p.loc+' — '+mm+'. ')+
    ['','Плевра и главные бронхи свободны.','Инвазия параколической клетчатки без вовлечения других органов.','Соседние органы не вовлечены.','Локальная оценка по МРТ.','Магистральные артерии свободны.','Перивезикальная клетчатка интактна.','','Синус и почечная вена свободны.'][i]+' '+p.node+' '+liver
  if(k==='liver' && p.organ>1)return 'В печени нет мишени для биопсии.'
  if(k==='liver' && p.m) return 'Биопсия печени. Метастаз, морфология соответствует первичному очагу в области '+p.loc+'. '+p.hist.split(',')[0]+'.'
  if(k==='abdo') return (i===8?'Узел нижнего полюса правой почки '+mm+'. ':i===6?'Образование стенки мочевого пузыря '+mm+'. ':i===5?'Расширен панкреатический проток. ':'')+
    (p.liver?'Множественные очаги обеих долей печени до '+p.liver+' мм.':'Печень без видимых очагов.')
  if(k==='chem') return 'Креатинин '+(p.kidneyRisk?148:78)+' мкмоль/л, расчётный клиренс креатинина по условию '+(p.kidneyRisk?39:85)+' мл/мин. Альбумин '+(p.m?34:42)+' г/л, билирубин 14 мкмоль/л.'
  if(k==='cea' && [2,4].includes(i)) return 'РЭА '+(p.marker/(p.m?1:10)).toFixed(1)+' нг/мл.'
  if(k==='ca19' && i===5) return 'CA 19-9 '+p.marker*(p.m?11:3)+' Ед/мл.'
  if(i===3 && k==='gast') return 'В антруме язвенный дефект '+mm+' с приподнятыми неровными краями.'
  if(i===3 && k==='eus') return 'Опухоль антрума '+mm+' инфильтрирует собственную мышечную оболочку без выхода за её пределы. '+p.node
  if(i===4 && k==='pelvis') return 'Нижний полюс в 7 см от анального края, длина '+mm+'. Инвазия мезоректальной клетчатки на '+p.depth+' мм. До фасции '+(p.n?2:8)+' мм. '+p.node
  if(i===4 && k==='colon') return 'Опухоль длиной '+mm+' от 7 см выше анального края. Аппарат проходит. Проксимальнее без опухолей.'
  if(i===5 && k==='panct') return 'Гиповаскулярный узел тела железы '+mm+'. Нет контакта с магистральными сосудами. '+p.node+' '+(p.organ>1?'Печень без видимых метастазов.':liver)
  if(i===5 && k==='eus') return 'Гипоэхогенный узел тела поджелудочной железы '+mm+'. '+p.node
  if(i===6 && k==='cysto') return 'Солидная опухоль левой боковой стенки '+mm+'. Устья свободны.'
  if(i===7 && k==='psa') return 'ПСА '+(p.psa+0.2).toFixed(1)+' нг/мл, повторно '+p.psa+' нг/мл. Признаков инфекции нет.'
  if(i===7 && k==='dre') return p.level===1?'Узлы не пальпируются.':'Уплотнение занимает более половины левой доли, правая доля свободна. Фиксации нет.'
  if(i===7 && k==='mpmri') return 'Объём '+p.volume+' см³. Слева в периферической зоне очаг '+mm+', PI-RADS '+(p.level===1?4:5)+'. Выхода за капсулу нет. '+p.node
  if(i===8 && k==='renalct') return 'Солидное образование нижнего полюса правой почки '+mm+' с контрастным усилением. В пределах почки. '+(p.level===1?'Экзофитный узел, резекция возможна.':'Сложная центральная локализация, резекция технически невозможна по условию.')+' '+p.node
  if(i===8 && k==='uro' && s.known.renalct) return p.level===1?'Обсудить нефронсберегающую операцию и функцию почек.':'Сопоставить данные о лимфоузлах и отдалённых очагах с возможностью радикального вмешательства.'
  if(k==='surgeon' && p.site===7 && p.level===1 && s.known.mpmri) return 'Оцените риск по ПСА, ISUP и клинической категории T. Обсудите предпочтения пациента.'
  if(i===7 && k==='uro' && s.known.psa) return 'ПСА подтверждён повторно. Сопоставить с пальпацией, МРТ и группой ISUP.'
}
