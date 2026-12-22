(() => {
  'use strict';

  const root = document.getElementById('prospects');
  const library = root.closest('main');
  const catalog = document.getElementById('prospects-catalog');
  const detail = document.getElementById('prospects-detail');
  const query = document.getElementById('prospects-query');
  const category = document.getElementById('prospects-category');
  const maturity = document.getElementById('prospects-maturity');
  const results = document.getElementById('prospects-results');
  const count = document.getElementById('prospects-count');
  const { articles, categories, stages, sections, reviewed } = ONCO_PROSPECTS;
  const entries = new Map(articles.map(article => [article.id, article]));
  const prefix = '#prospects';

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function link(label, href, external = false) {
    const el = node('a', label);
    if (external ? /^https:\/\/[^\s]+$/i.test(href) : /^(?:\.\/index\.html)?#[\w/-]+$/.test(href)) {
      el.href = href;
    }
    return el;
  }

  function options(select, values) {
    for (const [id, label] of values) {
      const option = node('option', label);
      option.value = id;
      select.append(option);
    }
  }

  function normalize(text) {
    return text.normalize('NFKC').toLowerCase().replaceAll('ё', 'е')
      .replace(/[‑–—−]/g, '-').replace(/\s+/g, ' ').trim();
  }

  options(category, categories.map((label, index) => [index, label]));
  options(maturity, Object.entries(stages)
    .filter(([id]) => articles.some(article => article.maturity.some(([stage]) => stage === id))));

  const indexes = new Map(articles.map(article => [
    article.id,
    normalize([article.title, article.lead, categories[article.category],
      ...article.body, ...article.maturity.flat()].join(' ')),
  ]));

  function renderList() {
    const terms = normalize(query.value).split(' ').filter(Boolean);
    const matches = articles.filter(article => (
      (!category.value || article.category === Number(category.value))
      && (!maturity.value || article.maturity.some(([stage]) => stage === maturity.value))
      && terms.every(term => indexes.get(article.id).includes(term))
    ));

    count.textContent = matches.length ? 'Материалов: ' + matches.length : 'Материалы не найдены';
    results.replaceChildren(...matches.map(article => {
      const item = node('li');
      const anchor = link('', prefix + '/' + article.id);
      const labels = [...new Set(article.maturity.map(([stage]) => stages[stage]))];
      anchor.append(node('h3', article.title), node('p', article.lead),
        node('p', labels.join(' · '), 'small muted'));
      item.append(anchor);
      return item;
    }));
  }

  function addLinks(container, links, external) {
    const list = node('ul');
    for (const [label, href] of links) {
      const item = node('li');
      item.append(link(label, href, external));
      list.append(item);
    }
    container.append(list);
  }

  function renderArticle(article) {
    const back = link('← Перспективные направления', prefix);
    back.className = 'back-link';
    const title = node('h1', article?.title ?? 'Материал не найден', 'article-heading');
    title.tabIndex = -1;
    detail.replaceChildren(back, title);

    if (article) {
      detail.append(node('p', article.lead, 'lead'),
        node('p', categories[article.category], 'small muted'));
      for (const [index, heading] of sections.entries()) {
        const section = node('section');
        section.append(node('h2', heading));
        if (index === 11) {
          const list = node('ul');
          for (const [stage, approach] of article.maturity) {
            const item = node('li');
            item.append(node('strong', stages[stage] + ' · '), document.createTextNode(approach));
            list.append(item);
          }
          section.append(list);
        } else {
          section.append(...article.body[index].split('\n\n').map(paragraph => node('p', paragraph)));
        }
        detail.append(section);
      }

      detail.append(node('h2', 'Связанные материалы ОнкоАтласа'));
      addLinks(detail, article.related, false);
      detail.append(node('h2', 'Научная литература'));
      addLinks(detail, article.sources, true);
      const date = node('time', reviewed.split('-').reverse().join('.'));
      date.dateTime = reviewed;
      const updated = node('p', 'Научная актуализация · ', 'small muted');
      updated.append(date);
      detail.append(updated);
    }

    title.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function route() {
    const hash = window.location.hash;
    const active = hash === prefix || hash.startsWith(prefix + '/');
    library.classList.toggle('prospects-open', active);
    root.hidden = !active;
    if (!active) return;

    const articleId = hash.slice(prefix.length + 1);
    const showArticle = hash !== prefix;
    catalog.hidden = showArticle;
    detail.hidden = !showArticle;
    if (showArticle) renderArticle(entries.get(articleId));
    else {
      renderList();
      const heading = document.getElementById('prospects-title');
      heading.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  query.addEventListener('input', renderList);
  category.addEventListener('change', renderList);
  maturity.addEventListener('change', renderList);
  window.addEventListener('hashchange', route);
  route();
})();
