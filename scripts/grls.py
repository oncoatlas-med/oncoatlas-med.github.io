"""python scripts/grls.py <официальный ZIP ГРЛС> (openpyxl). Срез и ручные исключения пересматривать вместе."""
import io, json, re, sys, zipfile
from collections import defaultdict
from pathlib import Path
import openpyxl

def norm(s):
    return re.sub('[^а-яa-z0-9]', '', str(s).lower().replace('ё','е'))

db = defaultdict(list)
historical = set()
with zipfile.ZipFile(sys.argv[1]) as archive:
    for name in archive.namelist():
        assert name.startswith('grls2026-12-28-')
        current = name.split('-1-')[-1].startswith(('Действующий','Выдано_по_правилам','Действует_'))
        sheet = openpyxl.load_workbook(io.BytesIO(archive.read(name)), read_only=True).active
        for i, row in enumerate(sheet.values):
            if i == 4:
                assert 'Международное' in row[9]
            if i < 6 or not row[9]:
                continue
            key = norm(row[9])
            historical.add(key)
            if current and not row[5] and row[10] and 'субстанция' not in row[10].lower():
                db[key].append((row[8],row[2],row[9],row[10]))

aliases = dict(line.split('|') for line in """БЦЖ|Вакцина для иммунотерапии рака мочевого пузыря
Лютеций-177 дотатат|Лютеция (177Lu) оксодотреотид
Абиратерона ацетат|Абиратерон
Триоксид мышьяка|Мышьяка триоксид
Эрибулина мезилат|Эрибулин
Левотироксин|Левотироксин натрия
Экземестан|Эксеместан
Босутиниб|Бозутиниб
Тисагенлеклейсел|Тисагенлеклейцел
Эпинефрин (адреналин)|Эпинефрин
Мирветуксимаб соравтанзин|Мирветуксимаб соравтансин
Талкетамаб|Талкветамаб
Лютеций-177 випивотид тетраксетан|Лютеция177Luвипивотидтетраксетан
Радия-223 дихлорид|Радия хлорид 223Ra
Ко-тримоксазол|котримоксазолсульфаметоксазолтриметоприм
Фтордезоксиглюкоза (¹⁸F)|Флудезоксиглюкоза18F
Йобенгуан (¹²³I)|Йобенгуан123I
Натрия йодид (¹³¹I)|Натрия йодид131I""".splitlines())
forms = {
    'Пегилированный липосомальный доксорубицин': ('Доксорубицин','Келикс'),
    'Наб-паклитаксел': ('Паклитаксел','Абраксан'),
    'Липосомальный иринотекан': ('Иринотекан','Онивайд'),
    'Азацитидин, таблетки': ('Азацитидин','Онурег'),
    'Пертузумаб + трастузумаб + гиалуронидаза': ('Пертузумаб Трастузумаб','Фесго'),
}
for name in ['Атезолизумаб','Трастузумаб','Ритуксимаб','Даратумумаб']:
    forms[name+' + гиалуронидаза'] = (name,'подкож')
# Не выводить отсутствие РУ только из несовпадения названий сложных форм.
manual = {'БЦЖ','Висмута субцитрат','Кальцитонин лосося','Тиогуанин','Мегестрола ацетат','Фоскарнет натрия','Пентамидина изетионат','Релуголикс','Динутуксимаб'}
other = {'Амивантамаб + гиалуронидаза':'Амивантамаб','Пембролизумаб + берагиалуронидаза альфа':'Пембролизумаб','Ниволумаб + гиалуронидаза':'Ниволумаб','Гемцитабин, внутрипузырная система':'Гемцитабин','Кармустин, имплантат':'Кармустин'}
path = Path('drugs.json')
drugs = json.loads(path.read_text())
for d in drugs:
    name = d['name']
    term, fragment = forms.get(name,(aliases.get(name,name),''))
    key = norm(term)
    hits = [r for r in db[key] if fragment in r[0] or fragment in r[3]]
    if hits:
        trade, number, inn, form = sorted(hits,key=lambda r:('ЛП-№' not in r[1], r[1]))[0]
        status = dict(state='match',trade=trade,number=number,inn=inn)
    elif name in other:
        trade,number,inn,_ = next(r for r in db[norm(other[name])] if 'инфуз' in r[3])
        status = dict(state='missing',other=f'{trade} ({number}), в/в')
    elif (key in historical and not db[key]) or name in {'Ниволумаб + релатлимаб','Децитабин + цедазуридин','Авутометиниб + дефактиниб','Даунорубицин + цитарабин'}:
        status = dict(state='missing')
    elif name in manual or key in historical or name in forms or any(x in name for x in ['(', '+',',','¹','⁶','аспарагиназа','Аспарагиназа','ДОТАТАТ','Лютеций','Порфимер','Дронабинол','Пафолацианин','Ропэгинтерферон']):
        status = dict(state='review')
    else:
        status = dict(state='missing')
    d['grls'] = status
path.write_text(json.dumps(drugs,ensure_ascii=False,indent=2)+'\n')
