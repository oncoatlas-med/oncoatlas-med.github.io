const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { runInNewContext } = require('node:vm');

const library = pathToFileURL(resolve(__dirname, '../learning-library.html')).href;
const home = pathToFileURL(resolve(__dirname, '../index.html')).href;
const data = runInNewContext(readFileSync(resolve(__dirname, '../perspectives-data.js'), 'utf8') + '\nONCO_PROSPECTS');
const cards = require('../cards.json');
const drugs = require('../drugs.json');
const markers = require('../markers.json');

assert.ok(data.articles.length >= 25);
assert.equal(data.articles[0].id, 'p53');
assert.equal(new Set(data.articles.map(article => article.id)).size, data.articles.length);
assert.equal(new Set(data.articles.map(article => article.category)).size, data.categories.length);
for (const article of data.articles) {
  assert.match(article.id, /^[a-z0-9-]+$/);
  assert.equal(article.body.length, data.sections.length);
  assert.ok(article.body.every((section, i) => i === 11 || section.trim().length > 30), article.id);
  assert.ok(article.maturity.length && article.maturity.every(([stage, approach]) =>
    data.stages[stage] && approach.trim()), article.id);
  assert.ok(article.sources.length && article.sources.every(([label, href]) =>
    label && new URL(href).protocol === 'https:'), article.id);
  for (const [label, href] of article.related) {
    assert.ok(label, article.id);
    const [path, fragment] = href.split('#');
    const [route, id] = fragment.split('/');
    if (path === './index.html') {
      const valid = route === 'card' ? cards.some(card => card.id === id)
        : route === 'regimens' ? drugs.some(drug => drug.id === fragment.split('/')[2])
        : route === 'markers' && Boolean(markers[Number(id)]);
      assert.ok(valid, href);
    } else {
      assert.ok(!path && (/^topic-[1-8]$/.test(fragment)
        || route === 'prospects' && data.articles.some(entry => entry.id === id)), href);
    }
  }
}
console.log(data.articles.length + ' articles validated');

if (process.argv.includes('--browser')) {
  testBrowser().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

async function testBrowser() {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error' && message.text().includes('Content Security Policy')) errors.push(message.text());
      });
      await page.goto(library + '#topic-8');
      await page.locator('#diagnostic-methods:not([hidden]) input').fill('МРТ');
      await page.getByRole('link', { name: 'Перспективные направления', exact: true }).click();
      const list = page.locator('#prospects-results > li');
      assert.equal(await list.count(), data.articles.length);
      await page.locator('#prospects-query').fill('ReACp53');
      assert.equal(await list.count(), 1);
      await page.locator('#prospects-category').selectOption('2');
      assert.equal(await list.count(), 0);
      await page.locator('#prospects-category').selectOption('1');
      await page.locator('#prospects-maturity').selectOption('II');
      assert.equal(await list.count(), 1);
      await page.locator('#prospects-maturity').selectOption('approved');
      assert.equal(await list.count(), 0);
      await page.locator('#prospects-maturity').selectOption('pre');
      await list.getByRole('link').click();
      await page.getByRole('heading', { name: data.articles[0].title, level: 1, exact: true }).waitFor();
      assert.equal(await page.locator('#prospects-detail h2').count(), 18);
      await page.getByRole('link', { name: /← Перспективные направления/ }).click();
      assert.equal(await list.count(), 1);
      await page.getByRole('link', { name: /← Библиотека знаний/ }).click();
      await page.locator('#histogenesis:not([hidden])').waitFor();
      await page.goto(library + '#topic-4');
      await page.locator('#prospects-biomarker-link a').click();
      await page.getByRole('heading', { name: data.articles[0].title, level: 1, exact: true }).waitFor();
      for (const item of data.articles) {
        await page.goto(library + '#prospects/' + item.id);
        await page.getByRole('heading', { name: item.title, level: 1, exact: true }).waitFor();
        assert.equal(await page.locator('#prospects-detail a[href^="https://"]').count(), item.sources.length);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), item.id + ' overflow');
      }
      await page.goto(library + '#prospects/missing');
      await page.getByRole('heading', { name: 'Материал не найден' }).waitFor();
      await page.goto(home + '#card/c016');
      const warning = page.getByRole('button', { name: 'Закрыть предупреждение' });
      if (await warning.isVisible()) await warning.click();
      await page.locator('a[href="./learning-library.html#prospects/p53"]').first().click();
      await page.getByRole('heading', { name: data.articles[0].title, level: 1, exact: true }).waitFor();
      await page.goto(home + '#regimens/drugs/lifileucel');
      await page.locator('a[href="./learning-library.html#prospects/til"]').click();
      await page.getByRole('heading', { name: 'Терапия опухоль-инфильтрирующими лимфоцитами', level: 1 }).waitFor();
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log('Desktop and mobile catalog, search, filters, routes, cross-links and runtime passed.');
  } finally {
    await browser.close();
  }
}
