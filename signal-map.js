(function initSignalMap(groups,cross) {
  const el = id => document.getElementById('signal-' + id);
  const svg = el('svg');
  const surface = el('surface');
  const ns = 'http://www.w3.org/2000/svg';
  const markerColor = '#466580';
  el('activate').querySelector('path').setAttribute('fill', markerColor);
  el('inhibit').querySelector('path').setAttribute('stroke', markerColor);
  function draw(tag, attrs, parent, label) {
    const item = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value);
    if (label) item.textContent = label;
    parent.append(item);
    return item;
  }

  const width = 1520, height = 1760, boxWidth = 356, boxHeight = 408;
  const palette = ['#215b9b','#106b67','#65408b','#914819'];
  const nodes = new Map();
  const background = draw('g', {}, svg);
  const wires = draw('g', {'aria-hidden':'true'}, svg);
  const foreground = draw('g', {}, svg);
  const pathway = el('pathway');
  groups.forEach((group, index) => {
    group.x = 18 + (index % 4) * 380;
    group.y = 16 + Math.floor(index / 4) * 440;
    const color = palette[Math.floor(index / 4)];
    draw('rect', {x:group.x,y:group.y,width:boxWidth,height:boxHeight,rx:16,fill:'#f8fafc',stroke:'#bbcbd9'},background);
    draw('rect', {x:group.x+2,y:group.y+2,width:boxWidth-4,height:56,rx:14,fill:color},background);
    draw('text', {x:group.x+15,y:group.y+25,fill:'white','font-size':21,'font-weight':700},background,group.title);
    draw('text', {x:group.x+15,y:group.y+45,fill:'#f1f5fb','font-size':13},background,group.role);
    pathway.add(new Option(group.title, String(index)));
    group.nodes.forEach(([id,label,description], row) => {
      const x = group.x + boxWidth / 2, y = group.y + 85 + row * 46;
      const item = draw('g', {class:'signal-node',role:'button',tabindex:0,'aria-label':label,'aria-pressed':'false'}, foreground);
      draw('rect',{x:x-122,y:y-15,width:244,height:30,rx:8,stroke:color,fill:'white'},item);
      item.dataset.signalNode = id;
      draw('text',{x,y:y+5,'text-anchor':'middle',fill:'#152b44','font-size':15,'font-weight':650},item,label);
      nodes.set(id,{id,label,description,group,row,x,y,item});
      item.addEventListener('click', () => { if (!dragged) selectNode(id); });
      item.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectNode(id);
        }
      });
    });
  });

  const links = [];
  function wire([from,to,type,note], crossLink = false, index = 0) {
    const a = nodes.get(from), b = nodes.get(to);
    const direction = Math.sign(b.y-a.y);
    let d;
    if (crossLink) {
      const side = a.x <= b.x ? 1 : -1;
      const targetSide = a.x === b.x ? side : -side;
      const lane = 182 + index % 4 * 4;
      const startLane = a.x + side * lane, endLane = b.x + targetSide * lane;
      const corridor = Math.min(a.group.y,b.group.y) + boxHeight + 4 + index % 4 * 5;
      d = `M ${a.x+side*122} ${a.y} H ${startLane} V ${corridor} H ${endLane} V ${b.y} H ${b.x+targetSide*122}`;
    } else if (b.row === a.row + 1) {
      d = `M ${a.x} ${a.y+15} V ${b.y-15}`;
    } else {
      const lane = direction < 0 ? -1 : 1;
      const x = a.x + lane * 122;
      const bend = a.x + lane * (131 + index % 5 * 7);
      d = `M ${x} ${a.y} H ${bend} V ${b.y} H ${x}`;
    }
    const item = draw('path', {
      d, class:crossLink?'signal-edge signal-cross':'signal-edge',
      'marker-end':`url(#signal-${type})`
    }, wires);
    links.push({from,to,type,note,crossLink,item});
  }
  groups.forEach(group => group.edges.forEach((edge,i) => wire(edge,false,i)));
  cross.forEach((edge,i) => wire(edge,true,i));

  let selected = null;
  function selectNode(id) {
    selected = id;
    const node = nodes.get(id);
    const neighbors = new Set([id]);
    const list = el('connections');
    list.replaceChildren();
    for (const edge of links) {
      if (edge.from !== id && edge.to !== id) continue;
      const outgoing = edge.from === id;
      const peer = nodes.get(outgoing ? edge.to : edge.from);
      neighbors.add(peer.id);
      const row = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = peer.label;
      button.addEventListener('click', () => {
        focusNode(peer.id);
        svg.focus();
      });
      const verb = edge.type === 'inhibit' ? 'подавляет' : 'передаёт сигнал';
      row.append(outgoing ? `Выход · ${verb} → ` : `Вход · ${verb} ← `, button);
      if (edge.note) row.append(' · ' + edge.note);
      list.append(row);
    }
    for (const [key, value] of nodes) {
      value.item.classList.toggle('signal-muted', !neighbors.has(key));
      value.item.classList.toggle('signal-active', key === id);
      value.item.setAttribute('aria-pressed', String(key === id));
    }
    el('selection').hidden = false;
    el('node-title').textContent = node.label + ' · ' + node.group.title;
    el('node-description').textContent = node.description;
    refreshWires();
  }

  function refreshWires() {
    for (const link of links) {
      const active = selected && (link.from === selected || link.to === selected);
      link.item.classList.toggle('signal-edge-active', Boolean(active));
      link.item.classList.toggle('signal-muted', Boolean(selected && !active));
      link.item.classList.toggle('signal-edge-hidden', link.crossLink && !active && !el('cross-toggle').checked);
    }
  }
  function clearSelection() {
    selected = null;
    for (const node of nodes.values()) {
      node.item.classList.remove('signal-active','signal-muted');
      node.item.setAttribute('aria-pressed','false');
    }
    el('selection').hidden = true;
    refreshWires();
  }
  el('cross-toggle').addEventListener('change', refreshWires);
  el('clear').addEventListener('click', () => {
    clearSelection();
    svg.focus();
  });
  refreshWires();

  let view = {x:0,y:0,w:width,h:height};
  let fit = 1;
  let scaleNow = 1;
  function bound(origin, span, total) {
    if (span >= total) return (total - span) / 2;
    const margin = Math.min(40, span / 8);
    return Math.min(total - span + margin, Math.max(-margin, origin));
  }
  let paintFrame = null;
  function setView(x,y,scale) {
    if (!Number.isFinite(scale) || scale <= 0) return;
    const w = svg.clientWidth / scale, h = svg.clientHeight / scale;
    if (!w || !h) return;
    scaleNow = scale;
    view = {x:bound(x,w,width),y:bound(y,h,height),w,h};
    if (paintFrame !== null) return;
    paintFrame = requestAnimationFrame(() => {
      paintFrame = null;
      svg.setAttribute('viewBox', `${view.x} ${view.y} ${view.w} ${view.h}`);
      el('scale').textContent = `${Math.round(scaleNow / fit * 100)} %`;
    });
  }
  function center(x,y,scale) {
    setView(x-svg.clientWidth/scale/2,y-svg.clientHeight/scale/2,scale);
  }
  function overview() {
    if (!svg.clientWidth || !svg.clientHeight) return;
    fit = Math.min(svg.clientWidth/width, svg.clientHeight/height);
    center(width/2,height/2,fit);
  }
  function zoom(factor, px = .5, py = .5) {
    const scale = Math.min(4,Math.max(fit,scaleNow*factor));
    setView(view.x+px*(view.w-svg.clientWidth/scale),view.y+py*(view.h-svg.clientHeight/scale),scale);
  }
  function focusNode(id) {
    const node = nodes.get(id);
    selectNode(id);
    pathway.value = String(groups.indexOf(node.group));
    const readableScale = Math.min(1.12, svg.clientWidth / 274);
    center(node.x,node.y,Math.max(scaleNow,readableScale));
  }
  el('zoom-in').addEventListener('click', () => zoom(1.35));
  el('zoom-out').addEventListener('click', () => zoom(1/1.35));
  el('reset').addEventListener('click', () => {
    clearSelection();
    pathway.value = '';
    overview();
  });
  pathway.addEventListener('change', () => {
    clearSelection();
    if (!pathway.value) return overview();
    const group = groups[Number(pathway.value)];
    const scale = Math.min(svg.clientWidth/(boxWidth+30),svg.clientHeight/(boxHeight+30));
    center(group.x+boxWidth/2,group.y+boxHeight/2,scale);
  });
  svg.addEventListener('wheel', event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const bounds = svg.getBoundingClientRect();
    zoom(Math.exp(-event.deltaY / 270),(event.clientX-bounds.left)/bounds.width,(event.clientY-bounds.top)/bounds.height);
  },{passive:false});
  svg.addEventListener('keydown', event => {
    if (event.target !== svg) return;
    const step = view.w / 12;
    const shifts = {ArrowUp:[0,-step],ArrowDown:[0,step],ArrowLeft:[-step,0],ArrowRight:[step,0]};
    const scale = scaleNow;
    if (shifts[event.key]) {
      event.preventDefault();
      setView(view.x+shifts[event.key][0],view.y+shifts[event.key][1],scale);
    } else if (['+','=','-','0'].includes(event.key)) {
      event.preventDefault();
      if (event.key === '0') el('reset').click();
      else zoom(event.key === '-' ? 1/1.35 : 1.35);
    }
  });

  const point = event => ({x:event.clientX,y:event.clientY});
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  let dragged = false;
  let pointer = null;
  surface.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    dragged = false;
    pointer = {id:event.pointerId,position:point(event)};
  });
  surface.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    const next = point(event);
    if (!dragged && distance(pointer.position,next) < 4) return;
    dragged = true;
    if (!surface.hasPointerCapture(event.pointerId)) surface.setPointerCapture(event.pointerId);
    setView(view.x-(next.x-pointer.position.x)/scaleNow,view.y-(next.y-pointer.position.y)/scaleNow,scaleNow);
    pointer.position = next;
  });
  for (const name of ['pointerup','pointercancel','pointerleave','lostpointercapture']) {
    surface.addEventListener(name, event => {
      if (pointer?.id === event.pointerId && (name !== 'pointerleave' || !surface.hasPointerCapture(event.pointerId))) pointer = null;
    });
  }

  // Touch Events on the HTML surface avoid handing gesture ownership to SVG descendants.
  const touches = new Map();
  let tap = null;
  let bounds = null;
  surface.addEventListener('touchstart', event => {
    event.preventDefault();
    if (!touches.size) {
      const first = event.changedTouches[0];
      tap = {position:point(first),node:event.target.closest('[data-signal-node]')?.dataset.signalNode};
      bounds = surface.getBoundingClientRect();
    }
    for (const touch of Array.from(event.changedTouches)) touches.set(touch.identifier,point(touch));
    if (touches.size > 1) tap = null;
  }, {passive:false});
  surface.addEventListener('touchmove', event => {
    event.preventDefault();
    if (!touches.size) return;
    const before = [...touches.values()];
    for (const touch of Array.from(event.changedTouches)) {
      if (touches.has(touch.identifier)) touches.set(touch.identifier,point(touch));
    }
    const [first,second] = touches.values();
    if (second) {
      const oldDistance = distance(before[0],before[1]);
      const newDistance = distance(first,second);
      if (oldDistance < 1 || newDistance < 1) return;
      const oldX = (before[0].x+before[1].x)/2-bounds.left;
      const oldY = (before[0].y+before[1].y)/2-bounds.top;
      const nextX = (first.x+second.x)/2-bounds.left;
      const nextY = (first.y+second.y)/2-bounds.top;
      const nextScale = Math.min(4,Math.max(fit,scaleNow*newDistance/oldDistance));
      setView(view.x+oldX/scaleNow-nextX/nextScale,view.y+oldY/scaleNow-nextY/nextScale,nextScale);
    } else {
      const previous = tap?.position ?? before[0];
      if (tap && distance(previous,first) < 6) return;
      tap = null;
      setView(view.x-(first.x-previous.x)/scaleNow,view.y-(first.y-previous.y)/scaleNow,scaleNow);
    }
  }, {passive:false});
  function finishTouch(event) {
    if (event.cancelable) event.preventDefault();
    for (const touch of Array.from(event.changedTouches)) touches.delete(touch.identifier);
    if (event.type === 'touchcancel') tap = null;
    if (touches.size) return;
    if (tap?.node) selectNode(tap.node);
    tap = null;
  }
  surface.addEventListener('touchend',finishTouch,{passive:false});
  surface.addEventListener('touchcancel',finishTouch);

  const search = el('search');
  const results = el('results');
  const aliases = {ras:'KRAS NRAS HRAS',ctnnb:'CTNNB1 beta-catenin',nfkb:'NFKB NF-kappaB',yap:'YAP1 WWTR1 TAZ'};
  function normalize(value) {
    return value.toLowerCase().replaceAll('ё','е').replaceAll('β','beta')
      .replaceAll('κ','k').replaceAll('α','alpha').replace(/[^\p{L}\p{N}]+/gu,'');
  }
  function filter() {
    const terms = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    results.replaceChildren();
    if (terms.length) {
      const query = terms.join('');
      const matches = [...nodes.values()].filter(node => {
        const fields = [node.id,node.label,aliases[node.id] || '',node.description,node.group.title].map(normalize);
        return terms.every(term => fields.some(field => field.includes(term)));
      });
      const rank = node => {
        const label = normalize(node.label);
        if (label === query || (aliases[node.id] || '').split(' ').some(alias => normalize(alias) === query)) return 0;
        if (label.startsWith(query)) return 1;
        return normalize(node.description).includes(query) ? 2 : 3;
      };
      matches.sort((a,b) => rank(a)-rank(b));
      for (const node of matches) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = `${node.label} · ${node.group.title}`;
        button.addEventListener('click', () => {
          focusNode(node.id);
          results.hidden = true;
          svg.focus({preventScroll:true});
        });
        results.append(button);
      }
      if (!results.childElementCount) results.textContent = 'Совпадений нет';
    }
    results.hidden = !terms.length;
  }
  search.addEventListener('input',filter);
  search.addEventListener('focus',filter);
  search.addEventListener('keydown',event => {
    if (event.key === 'Escape' && !results.hidden) {
      event.preventDefault();
      results.hidden = true;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      results.querySelector('button')?.focus();
    }
    if (event.key === 'Enter' && !results.hidden) {
      event.preventDefault();
      results.querySelector('button')?.click();
    }
  });

  const dialog = el('dialog');
  const body = el('body');
  const dock = body.parentElement;
  const expand = el('expand');
  expand.addEventListener('click', () => {
    if (dialog.open) return dialog.close();
    dialog.append(body);
    expand.textContent = 'Выйти из полноэкранного режима';
    dialog.showModal();
  });
  dialog.addEventListener('close', () => {
    dock.append(body);
    expand.textContent = 'На весь экран';
    expand.focus();
  });
  new ResizeObserver(() => {
    if (!svg.clientWidth || !svg.clientHeight) return;
    if (Math.abs(scaleNow-fit) < .005) {
      overview();
      return;
    }
    fit = Math.min(svg.clientWidth/width,svg.clientHeight/height);
    center(view.x+view.w/2,view.y+view.h/2,Math.max(fit,scaleNow));
  }).observe(svg);
  overview();
})([
  {
    title: "RTK–RAS–MAPK",
    role: "Пролиферация и дифференцировка",
    nodes: [
      ["egf","EGF","Лиганд EGFR."],
      ["egfr","EGFR / RTK","EGFR — пример рецепторной тирозинкиназы. Активирующие варианты могут поддерживать передачу сигнала."],
      ["sos","GRB2–SOS","Адаптер GRB2 рекрутирует SOS, который способствует обмену GDP на GTP у RAS."],
      ["ras","RAS–GTP","KRAS, NRAS и HRAS передают сигнал в активном GTP-связанном состоянии."],
      ["raf","RAF","RAF, включая BRAF, фосфорилирует MEK. BRAF V600E активирует каскад."],
      ["mek","MEK1/2","MAP2K1 и MAP2K2 фосфорилируют ERK."],
      ["erk","ERK1/2","MAPK3 и MAPK1 меняют активность цитоплазматических и ядерных мишеней."]
    ],
    edges: [
      ["egf","egfr","activate",""],
      ["egfr","sos","activate",""],
      ["sos","ras","activate",""],
      ["ras","raf","activate",""],
      ["raf","mek","activate",""],
      ["mek","erk","activate",""]
    ]
  },
  {
    title: "PI3K–AKT–mTOR",
    role: "Рост, метаболизм и выживание",
    nodes: [
      ["pi3k","PI3K класса IA","PIK3CA кодирует каталитическую субъединицу p110α, которая образует PIP3 из PIP2."],
      ["pip3","PIP3","Мембранный липид рекрутирует AKT и PDK1."],
      ["pten","PTEN","Дефосфорилирует PIP3. Утрата функции ослабляет торможение пути."],
      ["akt","AKT","PDK1 и mTORC2 фосфорилируют AKT. AKT подавляет активность комплекса TSC."],
      ["tsc","TSC1/2","Комплекс ограничивает накопление активного RHEB–GTP."],
      ["rheb","RHEB–GTP","Активирует mTORC1 на лизосомальной мембране."],
      ["mtor","mTORC1","Регулирует синтез белка через S6K и 4E-BP1."]
    ],
    edges: [
      ["pi3k","pip3","activate",""],
      ["pip3","akt","activate",""],
      ["pten","pip3","inhibit",""],
      ["akt","tsc","inhibit",""],
      ["tsc","rheb","inhibit",""],
      ["rheb","mtor","activate",""]
    ]
  },
  {
    title: "JAK–STAT",
    role: "Ответ на цитокины",
    nodes: [
      ["cyt","Цитокины","Например, IL-6 активирует рецепторный комплекс с gp130."],
      ["cytr","Цитокиновый рецептор","Активирует ассоциированные JAK при связывании лиганда."],
      ["jak","JAK","JAK2 V617F поддерживает передачу сигнала при ряде миелопролиферативных новообразований."],
      ["stat","STAT3 / STAT5","После фосфорилирования STAT димеризуются и регулируют транскрипцию."],
      ["socs","SOCS","Индуцируемые белки SOCS ограничивают передачу сигнала через JAK."]
    ],
    edges: [
      ["cyt","cytr","activate",""],
      ["cytr","jak","activate",""],
      ["jak","stat","activate",""],
      ["stat","socs","activate",""],
      ["socs","jak","inhibit",""]
    ]
  },
  {
    title: "WNT–β-катенин",
    role: "Клеточная судьба и самообновление",
    nodes: [
      ["wnt","WNT","Канонические WNT-лиганды активируют комплекс Frizzled–LRP5/6."],
      ["fzd","FZD–LRP5/6","Передаёт сигнал через Dishevelled и снижает активность комплекса разрушения β-катенина."],
      ["apc","APC–AXIN–GSK3","Комплекс способствует деградации β-катенина. Утрата APC ослабляет этот контроль."],
      ["ctnnb","β-катенин","CTNNB1 кодирует β-катенин. Стабилизирующие варианты способствуют его накоплению."],
      ["tcf","TCF/LEF","Ядерный β-катенин совместно с TCF/LEF регулирует транскрипцию."]
    ],
    edges: [
      ["wnt","fzd","activate",""],
      ["fzd","apc","inhibit",""],
      ["apc","ctnnb","inhibit",""],
      ["ctnnb","tcf","activate",""]
    ]
  },
  {
    title: "TGF‑β–SMAD",
    role: "Контроль роста и пластичность",
    nodes: [
      ["tgfb","TGF‑β","Лиганд активирует рецепторный комплекс TGFBR2–TGFBR1."],
      ["tgfr","TGFBR2–TGFBR1","Рецептор типа II активирует рецептор типа I, который фосфорилирует SMAD2/3."],
      ["smad23","SMAD2/3","Фосфорилированные SMAD2/3 образуют комплекс со SMAD4."],
      ["smad4","Комплекс со SMAD4","Передаёт сигнал в ядро. Утрата SMAD4 может нарушить ответ."],
      ["tgresp","Транскрипционный ответ","В зависимости от контекста возможны ограничение пролиферации, EMT и поддержка инвазии."]
    ],
    edges: [
      ["tgfb","tgfr","activate",""],
      ["tgfr","smad23","activate",""],
      ["smad23","smad4","activate",""],
      ["smad4","tgresp","activate",""]
    ]
  },
  {
    title: "Notch",
    role: "Клеточная судьба",
    nodes: [
      ["dll","DLL / JAG","Мембранные лиганды соседней клетки связывают рецептор NOTCH."],
      ["notch","NOTCH","После контакта с лигандом становится доступен для последовательного расщепления."],
      ["cleave","ADAM / γ-секретаза","Последовательное расщепление высвобождает внутриклеточный домен NOTCH."],
      ["nicd","NICD","Переходит в ядро. Активирующие варианты NOTCH1 встречаются при Т-лимфобластном лейкозе."],
      ["rbp","RBPJ–MAML","Ядерный комплекс с NICD регулирует гены, включая HES и HEY."]
    ],
    edges: [
      ["dll","notch","activate",""],
      ["notch","cleave","activate",""],
      ["cleave","nicd","activate",""],
      ["nicd","rbp","activate",""]
    ]
  },
  {
    title: "Hedgehog",
    role: "Развитие и пролиферация",
    nodes: [
      ["shh","SHH","Лиганд связывается с PTCH1 и снимает его тормозящее действие на SMO."],
      ["ptch","PTCH1","Без лиганда ограничивает SMO. Утрата PTCH1 может активировать путь."],
      ["smo","SMO","Активный SMO меняет обработку и активность факторов GLI."],
      ["sufu","SUFU","Ограничивает активность GLI."],
      ["gli","GLI","Регулирует транскрипцию генов развития и пролиферации."]
    ],
    edges: [
      ["shh","ptch","inhibit",""],
      ["ptch","smo","inhibit",""],
      ["smo","gli","activate",""],
      ["sufu","gli","inhibit",""]
    ]
  },
  {
    title: "Hippo–YAP/TAZ",
    role: "Механические сигналы и рост",
    nodes: [
      ["mst","MST1/2–SAV1","Один из комплексов, активирующих LATS1/2. На сеть Hippo также влияют контакты и механика ткани."],
      ["lats","LATS1/2","Фосфорилируют YAP/TAZ, ограничивая их ядерную активность."],
      ["yap","YAP / TAZ","Коактиваторы YAP1 и WWTR1 при накоплении в ядре взаимодействуют с TEAD."],
      ["tead","TEAD","Комплекс с YAP/TAZ регулирует гены роста и выживания."]
    ],
    edges: [
      ["mst","lats","activate",""],
      ["lats","yap","inhibit",""],
      ["yap","tead","activate",""]
    ]
  },
  {
    title: "NF‑κB",
    role: "Воспаление и выживание",
    nodes: [
      ["tnf","TNF","Пример сигнала для канонической ветви NF‑κB."],
      ["tnfr","TNFR1","Через адаптерные комплексы и убиквитиновую сигнализацию активирует IKK."],
      ["ikk","Комплекс IKK","Фосфорилирует IκBα, что ведёт к его деградации."],
      ["ikb","IκBα","Удерживает NF‑κB в цитоплазме."],
      ["nfkb","NF‑κB (RELA/p50)","Регулирует экспрессию генов воспаления и выживания."]
    ],
    edges: [
      ["tnf","tnfr","activate",""],
      ["tnfr","ikk","activate",""],
      ["ikk","ikb","inhibit",""],
      ["ikb","nfkb","inhibit",""]
    ]
  },
  {
    title: "Клеточный цикл",
    role: "Переход G1 → S",
    nodes: [
      ["cycd","Циклин D–CDK4/6","Фосфорилирует RB и уменьшает его тормозящее действие на E2F."],
      ["p16","p16 · CDKN2A","Ингибирует CDK4/6. Утрата CDKN2A может ослабить контроль G1."],
      ["rb","RB · RB1","Ограничивает активность E2F. Утрата RB1 снимает это ограничение."],
      ["e2f","E2F","Активирует транскрипцию генов, необходимых для входа в S-фазу."],
      ["ccne","Циклин E–CDK2","Поддерживает переход в S-фазу и дальнейшее фосфорилирование RB."]
    ],
    edges: [
      ["p16","cycd","inhibit",""],
      ["cycd","rb","inhibit",""],
      ["rb","e2f","inhibit",""],
      ["e2f","ccne","activate",""],
      ["ccne","rb","inhibit",""]
    ]
  },
  {
    title: "ATM/ATR–p53",
    role: "Ответ на повреждение ДНК",
    nodes: [
      ["damage","Повреждение ДНК","Двуцепочечные разрывы и стресс репликации включают разные ветви ответа."],
      ["atm","ATM–CHK2","Преимущественно отвечает на двуцепочечные разрывы."],
      ["atr","ATR–CHK1","Особенно важен при стрессе репликации."],
      ["p53","p53 · TP53","При повреждении ДНК может запускать остановку цикла или апоптоз."],
      ["mdm","MDM2","Способствует деградации p53. p53 индуцирует MDM2, формируя обратную связь."],
      ["p21","p21 · CDKN1A","Индуцируется p53 и тормозит циклин-CDK-комплексы."],
      ["repair","BRCA1/2–RAD51","Исполнительный модуль гомологичной рекомбинации. BRCA2 способствует загрузке RAD51."]
    ],
    edges: [
      ["damage","atm","activate",""],
      ["damage","atr","activate",""],
      ["atm","p53","activate",""],
      ["atr","p53","activate",""],
      ["p53","mdm","activate",""],
      ["mdm","p53","inhibit",""],
      ["p53","p21","activate",""],
      ["atm","repair","activate",""]
    ]
  },
  {
    title: "Апоптоз",
    role: "Митохондриальная и рецепторная ветви",
    nodes: [
      ["bh3","BH3-only","Белки, включая BIM, PUMA и NOXA, сдвигают баланс семейства BCL-2 к апоптозу."],
      ["bcl","BCL-2 / BCL-XL / MCL1","Антиапоптотические белки ограничивают активацию BAX/BAK."],
      ["bax","BAX / BAK","Олигомеризация повышает проницаемость наружной мембраны митохондрий."],
      ["apaf","Цитохром c–APAF1","Цитохром c участвует в сборке апоптосомы и активации каспазы-9."],
      ["casp9","Каспаза-9","Инициаторная каспаза митохондриальной ветви."],
      ["casp8","FAS–FADD–каспаза-8","После активации рецептора смерти комплекс запускает внешнюю ветвь апоптоза."],
      ["casp3","Каспазы-3/7","Эффекторные каспазы обеих ветвей."]
    ],
    edges: [
      ["bh3","bcl","inhibit",""],
      ["bcl","bax","inhibit",""],
      ["bh3","bax","activate",""],
      ["bax","apaf","activate",""],
      ["apaf","casp9","activate",""],
      ["casp9","casp3","activate",""],
      ["casp8","casp3","activate",""]
    ]
  },
  {
    title: "KEAP1–NRF2",
    role: "Ответ на окислительный стресс",
    nodes: [
      ["ros","Окислительный стресс","Окислители и электрофилы меняют состояние чувствительных цистеинов KEAP1."],
      ["keap","KEAP1–CUL3","Способствует убиквитинированию NRF2. Утрата KEAP1 может стабилизировать NRF2."],
      ["nrf","NRF2 · NFE2L2","Стабилизированный NRF2 накапливается в ядре и активирует гены через ARE."],
      ["are","Гены ответа на стресс","Например, NQO1 и GCLC участвуют в детоксикации и поддержании редокс-баланса."]
    ],
    edges: [
      ["ros","keap","inhibit",""],
      ["keap","nrf","inhibit",""],
      ["nrf","are","activate",""]
    ]
  },
  {
    title: "Гипоксия–HIF–VEGF",
    role: "Метаболизм и ангиогенез",
    nodes: [
      ["hyp","Гипоксия","При снижении доступности кислорода уменьшается активность PHD."],
      ["phd","PHD","При наличии кислорода гидроксилируют HIF-α, создавая условие для его распознавания VHL."],
      ["vhl","VHL","Распознаёт гидроксилированный HIF-α и способствует его деградации."],
      ["hif","HIF‑1α / HIF‑2α","Стабилизированные субъединицы образуют комплекс с HIF‑1β и регулируют ответ на гипоксию."],
      ["vegf","VEGF‑A","Одна из мишеней HIF. Сигнал через VEGFR2 влияет на эндотелий."],
      ["vegfr","VEGFR2","Поддерживает ангиогенный ответ эндотелиальных клеток."]
    ],
    edges: [
      ["hyp","phd","inhibit",""],
      ["phd","vhl","activate",""],
      ["vhl","hif","inhibit",""],
      ["hif","vegf","activate",""],
      ["vegf","vegfr","activate",""]
    ]
  },
  {
    title: "MYC",
    role: "Транскрипционная регуляция роста",
    nodes: [
      ["myc","MYC","Фактор транскрипции. Амплификация или перестройка может повышать его экспрессию."],
      ["max","MYC–MAX","Димер связывает E-box-последовательности и регулирует транскрипцию."],
      ["mycout","Рибосомный биогенез","Среди выходов сети MYC — программы биогенеза рибосом, метаболизма и клеточного цикла."]
    ],
    edges: [
      ["myc","max","activate",""],
      ["max","mycout","activate",""]
    ]
  },
  {
    title: "LKB1–AMPK",
    role: "Энергетический стресс",
    nodes: [
      ["energy","Рост AMP/ADP","Снижение энергетического заряда клетки способствует активации AMPK."],
      ["lkb","LKB1 · STK11","Киназа, фосфорилирующая AMPK. Утрата STK11 может нарушить энергетический контроль."],
      ["ampk","AMPK","При энергетическом стрессе ограничивает анаболизм и способствует адаптации."],
      ["raptor","RAPTOR","Фосфорилирование RAPTOR под действием AMPK ограничивает активность комплекса mTORC1."]
    ],
    edges: [
      ["energy","ampk","activate",""],
      ["lkb","ampk","activate",""],
      ["ampk","raptor","activate",""]
    ]
  }
], [
  ["egfr","pi3k","activate","Активированные RTK могут рекрутировать PI3K через адаптерные белки."],
  ["ras","pi3k","activate","RAS–GTP может связывать и активировать отдельные изоформы PI3K."],
  ["erk","cycd","activate","Сигнал ERK может повышать экспрессию циклина D."],
  ["erk","myc","activate","Сигнал ERK может поддерживать активность MYC, в том числе через фосфорилирование."],
  ["tcf","myc","activate","MYC — одна из транскрипционных мишеней канонического WNT в отдельных тканях."],
  ["nicd","myc","activate","В Т-клеточном контексте активный NOTCH1 может повышать транскрипцию MYC."],
  ["p21","ccne","inhibit","p21 ограничивает активность циклин E–CDK2."],
  ["p53","bh3","activate","p53 индуцирует экспрессию BH3-only-белков PUMA и NOXA."],
  ["ampk","tsc","activate","AMPK может активировать тормозящий mTORC1 комплекс TSC."],
  ["raptor","mtor","inhibit","Связь обозначает торможение mTORC1 при фосфорилировании RAPTOR киназой AMPK."],
  ["vegfr","pi3k","activate","В эндотелии VEGFR2 активирует сигнальные ветви PI3K–AKT."],
  ["vegfr","erk","activate","В эндотелии VEGFR2 может передавать сигнал к ERK через PLCγ и PKC."]
]);
