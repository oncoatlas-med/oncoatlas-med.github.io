(() => {
  const map = document.getElementById('immune-map');
  const sources = {
    cycle: ['Chen и Mellman · цикл противоопухолевого иммунитета', 'https://pubmed.ncbi.nlm.nih.gov/23890059/'],
    checks: ['NCI · ингибиторы иммунных контрольных точек', 'https://www.cancer.gov/about-cancer/treatment/types/immunotherapy/checkpoint-inhibitors'],
    lag: ['NEJM · RELATIVITY-047', 'https://doi.org/10.1056/NEJMoa2109970'],
    transfer: ['NCI · перенос Т-клеток', 'https://www.cancer.gov/about-cancer/treatment/types/immunotherapy/t-cell-transfer-therapy'],
    tcr: ['FDA · Tecelra', 'https://www.fda.gov/vaccines-blood-biologics/cellular-gene-therapy-products/tecelra'],
    til: ['FDA · Amtagvi', 'https://www.fda.gov/vaccines-blood-biologics/cellular-gene-therapy-products/amtagvi'],
    vaccine: ['NCI · терапевтические вакцины', 'https://www.cancer.gov/about-cancer/treatment/types/immunotherapy/cancer-treatment-vaccines'],
    virus: ['FDA · инструкция Imlygic', 'https://www.fda.gov/media/94129/download'],
    optim: ['JCO · OPTiM', 'https://doi.org/10.1200/JCO.2014.58.3377'],
    bis: ['FDA · тарлатамаб', 'https://www.fda.gov/drugs/resources-information-approved-drugs/fda-approves-tarlatamab-dlle-extensive-stage-small-cell-lung-cancer'],
  };
  // Each interaction lists its participating cells in the same order as the diagram.
  const layers = [
    ['Активация', ['Дендритная клетка', 'Наивная CD8⁺ Т-клетка'], [
      ['Пептид–HLA-I → TCR/CD8', 'Кросс-презентация', 'Дендритная клетка может захватить опухолевый антиген и представить его на HLA-I. TCR распознаёт конкретный комплекс пептид–HLA, а CD8 служит корецептором. Это задаёт специфичность ответа.', 'Терапевтические вакцины используют презентацию антигена. Сипулейцел‑T — пример клеточного продукта для определённой клинической ситуации при раке предстательной железы.', 'Представление антигена само по себе не гарантирует эффективный Т-клеточный ответ.', ['cycle','vaccine']],
      ['CD80/CD86 → CD28', 'Костимуляция', 'CD80 и CD86 на антигенпрезентирующей клетке связывают CD28 на Т-клетке. Вместе с сигналом TCR и сигналами цитокинов это способствует активации и клональной экспансии.', 'В карте этот контакт показан как физиологический сигнал.', 'Цитокиновый контекст и свойства антигенпрезентирующей клетки влияют на итог ответа.', ['cycle','checks']],
      ['CD80/CD86 ↔ CTLA‑4', 'Торможение костимуляции', 'CTLA‑4 на активированных Т-клетках и регуляторных Т-клетках ограничивает доступ CD28 к CD80/CD86. Для карты этот механизм показан на этапе активации.', 'Ипилимумаб и тремелимумаб — антитела к CTLA‑4.', 'Показания и сочетания препаратов зависят от нозологии и страны. Возможны иммунно-опосредованные нежелательные явления.', ['checks']],
    ]],
    ['Контакт с опухолью', ['CD8⁺ Т-лимфоцит', 'Опухолевая клетка'], [
      ['TCR/CD8 ← пептид–HLA-I', 'Распознавание опухоли', 'Эффекторная CD8⁺ Т-клетка распознаёт опухолевый пептид на HLA-I. Снижение экспрессии HLA-I или утрата антигена способны ограничить распознавание.', 'Распознавание пептида в комплексе с HLA используют продукты TCR‑T.', 'Эффект зависит от антигена, HLA и состояния опухолевого микроокружения.', ['cycle','tcr']],
      ['PD‑1 ↔ PD‑L1', 'Ингибирующий сигнал PD‑1', 'PD‑1 на Т-клетке при связывании с PD‑L1 на опухолевых или иммунных клетках ослабляет сигналы активации. У PD‑1 есть также лиганд PD‑L2.', 'Анти‑PD‑1: пембролизумаб, ниволумаб. Анти‑PD‑L1: атезолизумаб, дурвалумаб.', 'Критерии отбора различаются по нозологии. Если требуется оценка PD‑L1, метод и порог определяются конкретным показанием.', ['checks']],
      ['LAG‑3 ↔ HLA-II', 'Ингибирующий сигнал LAG‑3', 'LAG‑3 экспрессируется на активированных Т-клетках. HLA-II — один из его лигандов. На схеме он может находиться на антигенпрезентирующей клетке микроокружения.', 'Релатлимаб применяется в комбинации с ниволумабом в определённых ситуациях при меланоме.', 'RELATIVITY‑047 изучал комбинацию при нерезектабельной или метастатической меланоме. Другие опухоли требуют отдельных доказательств.', ['checks','lag']],
      ['Перфорин и гранзимы →', 'Эффекторная фаза', 'После распознавания мишени цитотоксический Т-лимфоцит выделяет гранулы. Перфорин способствует доставке гранзимов, которые запускают гибель клетки-мишени.', 'Этот эффекторный механизм могут задействовать цитотоксические клеточные терапии.', 'Наличие контакта с мишенью ещё не означает эффективный цитолиз.', ['cycle','transfer']],
    ]],
    ['Клеточная терапия и антитела', ['Т-лимфоцит', 'Опухолевая клетка'], [
      ['CAR → CD19 / BCMA', 'CAR‑T', 'Химерный рецептор распознаёт поверхностный антиген напрямую. Для распознавания мишени CAR не требует презентации пептида на HLA.', 'Тисагенлеклейсел — пример анти-CD19 CAR‑T, идекабтаген виклейсел — анти-BCMA CAR‑T.', 'Продукты и показания различаются. Важные риски включают синдром высвобождения цитокинов и нейротоксичность.', ['transfer']],
      ['TCR → пептид–HLA', 'TCR‑T', 'Т-клетка с модифицированным TCR распознаёт пептид на определённом варианте HLA. Источником пептида может быть внутриклеточный опухолевый белок.', 'Афамитресген аутолейцел распознаёт пептид MAGE-A4 в контексте определённых вариантов HLA-A*02.', 'Для примера с Tecelra важны тип опухоли, экспрессия MAGE-A4 и совместимый HLA. Точные критерии приведены в инструкции FDA.', ['tcr']],
      ['CD3 ← антитело → антиген', 'Биспецифические антитела', 'Одна часть молекулы связывает CD3 на Т-клетке, другая — поверхностный антиген опухоли. Это сближает клетки и направляет цитотоксичность.', 'Блинатумомаб: CD19 × CD3. Тарлатамаб: DLL3 × CD3.', 'Выбор зависит от нозологии и показания. Синдром высвобождения цитокинов и неврологические реакции требуют мониторинга по инструкции.', ['bis']],
      ['TIL → опухолевые антигены', 'TIL-терапия', 'Лимфоциты, инфильтрирующие опухоль, выделяют из опухолевого материала, размножают вне организма и возвращают пациенту. Их собственные TCR распознают опухолевые антигены.', 'Лифилейцел — пример аутологичного TIL-продукта для определённых пациентов с меланомой.', 'Показание ограничено клиническим контекстом. Переносимость зависит также от сопровождающего лечения.', ['transfer','til']],
    ]],
    ['Онколитический вирус', ['Онколитический вирус', 'Опухолевая клетка'], [
      ['Введение в очаг →', 'Локальное лечение', 'T‑VEC вводят в доступные опухолевые очаги. На карте показан путь после внутриочагового введения.', 'Талимоген лагерпарепвек (T‑VEC, Imlygic). FDA указывает местное лечение определённых нерезектабельных кожных, подкожных и узловых очагов меланомы после рецидива.', 'Инструкция FDA относит иммунодефицит и беременность к противопоказаниям.', ['virus']],
      ['Лизис → опухолевые антигены', 'Местный онколиз', 'Гибель части опухолевых клеток высвобождает антигены и может способствовать локальному иммунному ответу.', 'T‑VEC. В OPTiM оценивали в том числе частоту длительного ответа.', 'Инструкция FDA указывает, что улучшение общей выживаемости и эффект на висцеральные метастазы не доказаны.', ['virus','optim']],
      ['Антигены → АПК → Т-клетки', 'Связь с адаптивным иммунитетом', 'Высвобожденный антиген может захватываться и представляться антигенпрезентирующими клетками. Затем возможна активация опухоль-специфических Т-клеток.', 'Описан предполагаемый компонент действия T‑VEC.', 'Биологический механизм не гарантирует клинический ответ в отдалённых очагах.', ['virus','cycle']],
    ]],
  ];

  const tabs = map.querySelector('.immune-tabs');
  const drawing = map.querySelector('.immune-drawing');
  const detail = map.querySelector('.immune-detail');
  let layerIndex = 0;
  function showItem(index) {
    drawing.querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    const [label, title, mechanism, drugs, limits, refs] = layers[layerIndex][2][index];
    const art = drawing.querySelector('.immune-art');
    art.classList.toggle('immune-show-apc', layerIndex === 1 && index === 2);
    drawing.querySelectorAll('.immune-cell-label')[1].textContent =
      art.classList.contains('immune-show-apc') ? 'АПК микроокружения' : layers[layerIndex][1][1];
    drawing.querySelector('.immune-edge-label').textContent = label;
    detail.querySelector('h3').textContent = title;
    [mechanism, drugs, limits].forEach((value, i) => detail.querySelectorAll('dd')[i].textContent = value);
    detail.querySelector('.immune-sources').replaceChildren(...refs.map(key => {
      const link = document.createElement('a');
      [link.textContent, link.href] = sources[key];
      return link;
    }));
  }
  function selectLayer(index) {
    layerIndex = index;
    const [title, cells, items] = layers[index];
    tabs.querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    drawing.querySelector('svg').setAttribute('aria-label', title + '. ' + cells.join(' и '));
    drawing.querySelectorAll('.immune-cell-label').forEach((label, i) => label.textContent = cells[i]);
    drawing.querySelector('.immune-art').dataset.layer = String(index);
    drawing.querySelector('.immune-paths').replaceChildren(...items.map(([label], i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => showItem(i));
      return button;
    }));
    showItem(0);
  }
  layers.forEach(([title], index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.addEventListener('click', () => selectLayer(index));
    tabs.append(button);
  });
  selectLayer(0);
})();
