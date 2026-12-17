import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Script, runInNewContext } from 'node:vm';

const file = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(file(name), 'utf8');
execFileSync(process.execPath, [file('scripts/build.mjs').pathname, '--check']);

const cards = JSON.parse(read('cards.json'));
const drugs = JSON.parse(read('drugs.json'));
const additionalRegimens = JSON.parse(read('regimens.json'));
const staging = JSON.parse(read('staging.json'));
function checkSourceAddresses(value, location) {
  if (typeof value === 'string' && /^(?:[a-z][a-z\d+.-]*:\/\/|javascript:|vbscript:|data:)/i.test(value.trim())) {
    assertHttpsSource(value, location);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const path = location + '.' + key;
      if (key === 'url') assertHttpsSource(child, path);
      else if (key === 'reference' || (key === 'source' && Array.isArray(child))) {
        assertHttpsSource(child[1], path);
      } else if (key === 'references' || key === 'reviewSources') {
        child.forEach((reference, index) => assertHttpsSource(reference[1], path + '.' + index));
      } else checkSourceAddresses(child, path);
    }
  }
}

function assertHttpsSource(value, location) {
  assert.equal(typeof value, 'string', location);
  const url = new URL(value);
  assert.ok(url.protocol === 'https:' && !url.username && !url.password, location);
}

for (const name of ['cards.json', 'drugs.json', 'regimens.json', 'staging.json', 'markers.json']) {
  checkSourceAddresses(JSON.parse(read(name)), name);
}

const stagingIds = new Set(staging.entries.map(entry => entry.id));
assert.equal(stagingIds.size, staging.entries.length);
const stagedCards = new Set();
for (const entry of staging.entries) {
  for (const key of ['title', 'edition', 't', 'n', 'm', 'groups']) assert.ok(entry[key]?.trim(), entry.id + ' missing ' + key);
  assert.equal(new URL(entry.url).protocol, 'https:');
  assert.ok(entry.cards.length);
  entry.cards.forEach(id => stagedCards.add(id));
  (entry.related ?? []).forEach(id => assert.ok(stagingIds.has(id), entry.id + ' invalid related entry'));
}
for (const id of Object.keys(staging.other)) {
  assert.ok(!stagedCards.has(id), id + ' appears in both staging indexes');
  stagedCards.add(id);
}
assert.deepEqual([...stagedCards].sort(), cards.map(card => card.id));
const stages = ['I', 'II', 'III', 'IV'];
const ids = cards.map(c => c.id);
const contextualCards = ['c025', 'c029', 'c030', 'c031', 'c046', 'c050', 'c056', ...cards.filter(card => card.treatmentContexts).map(card => card.id)];
assert.deepEqual(ids, Array.from({length: cards.length}, (_, i) => 'c' + String(i + 1).padStart(3, '0')));
assert.equal(new Set(cards.map(c => c.number)).size, cards.length);
for (const card of cards) {
  for (const id of card.stageOverview?.links ?? []) {
    assert.ok(stagingIds.has(id), card.id + ' invalid staging link: ' + id);
  }
  for (const id of card.relatedCards ?? []) {
    assert.ok(id !== card.id && cards.find(related => related.id === id)?.relatedCards?.includes(card.id),
      card.id + ' missing reciprocal link for ' + id);
  }
  assert.ok(Array.isArray(card.icd10) && card.icd10.length, card.id + ' missing ICD-10 codes');
  assert.equal(new Set(card.icd10).size, card.icd10.length, card.id + ' duplicate ICD-10 code');
  for (const code of card.icd10) assert.match(code, /^(?:C\d{2}(?:\.\d)?|D45|D46(?:\.\d)?|D47\.[34])$/, card.id + ' invalid ICD-10 code');

  for (const field of ['title', 'group', 'origin', 'location', 'molecular', 'diagnostics', 'markers', ...(contextualCards.includes(card.id) ? [] : card.stages ?? (card.id === 'c014' ? stages.slice(0, 3) : stages))]) {
    assert.ok(typeof card[field] === 'string' && card[field].trim(), card.id + ' missing ' + field);
  }
}

const app = read('app.js');
new Script(app, {filename: 'app.js'});
const data = runInNewContext(app.replace(/\nstart\(\);\n$/, '\n') + `
  ({
    complicationLinks: THERAPY_COMPLICATIONS.map(topic => '#regimens/complications/' + topic.id),
    linkedProfiles: REGIMEN_INDEX.filter(row => row.protocol.drugIds).map(({protocol}) => ({
      title: protocol.regimen,
      ids: Array.from(DRUG_LINKS_BY_PROTOCOL.get(JSON.stringify(protocol)) ?? [], drug => drug.id).sort()
    })),
    drugNames: DRUG_INDEX.map(([name]) => name),
    recistBoundary: recistInterpretation(90, 90, 63, false, String),
    groups: [STAGE_PROTOCOLS, SURGERY_DETAILS, BREAST_TREATMENT, NEXT_TREATMENT, LUNG_TREATMENT,
      VERIFIED_TREATMENT_2026, AUDITED_10_REGIMENS, SECOND_PASS_REGIMENS, THIRD_PASS_REGIMENS,
      FOURTH_PASS_REGIMENS, FIFTH_PASS_REGIMENS, SIXTH_PASS_HEMATOLOGY, SEVENTH_PASS_REGIMENS,
      EIGHTH_PASS_REGIMENS, NINTH_PASS_REGIMENS, ADDITIONAL_REGIMENS, NON_TNM_CARD_INFO],
    nonTnm: Object.keys(NON_TNM_CARD_INFO),
    catalogSearch: DATA.map(card => ({
      id: card.id,
      title: findCards(card.title).some(match => match.id === card.id),
      code: findCards(card.id).some(match => match.id === card.id),
      global: globalSearch(card.id).includes('#card/' + card.id),
    })),
    regimenSearch: REGIMEN_INDEX.map(row => ({
      id: row.card.id,
      title: row.protocol.regimen,
      indexed: regimenResults(row.protocol.regimen, row.card.id, '', '').includes(row),
      contexts: row.contexts.map(context => {
        const [, id, stage, key] = context.href.split('/');
        return id === row.card.id && regimensFor(id, stage).some(protocol => regimenKey(protocol) === key);
      }),
    })),
    coverage: DATA.map(card => {
      const contexts = NON_TNM_CARD_INFO[card.id] ? ['I'] : CARD_STAGES[card.id] ?? STAGES;
      const algorithms = SURGICAL_ALGORITHMS.filter(item => item.cards.includes(card.id));
      return {
        id: card.id, title: card.title, stages: contexts.length,
        staging: stagingCardLink(card.id), searchable: stagingResults(card.id),
        protocols: contexts.filter(stage => regimensFor(card.id, stage).length).length,
        surgicalPlans: contexts.filter(stage => NON_TNM_CARD_INFO[card.id]
          ? STAGE_SURGERY[card.id]?.I?.procedure || CONTEXTUAL_SURGERY[card.id]
          : surgeryForStage(card, stage)?.procedure).length,
        takeaways: contexts.filter(stage => card.stageDetails?.[stage]?.takeaway ?? (STAGE_MNEMONICS[card.id] ?? REMAINING_MNEMONICS[card.id])?.[stage]).length,
        algorithms: algorithms.map(item => item.id),
        videos: algorithms.flatMap(item => [item.video, ...(item.openVideos ?? [])].filter(Boolean).map(video => video.url)),
      };
    }),
    surgeryVideos: SURGICAL_ALGORITHMS.flatMap(algorithm =>
      [algorithm.video, ...(algorithm.openVideos ?? [])].filter(Boolean)),
    cardMarkup: DATA.flatMap(c => {
      state.card = c.id;
      const stages = NON_TNM_CARD_INFO[c.id] ? ['I'] : CARD_STAGES[c.id] ?? STAGES;
      return stages.flatMap(stage => ['drugs', 'surgery'].map(tab => {
        state.stage = stage;
        state.treatmentTab = tab;
        return {id: c.id, stage, tab, count: NON_TNM_CARD_INFO[c.id] ? 0 : stages.length, html: card()};
      }));
    }),
    rows: DATA.map(c => (NON_TNM_CARD_INFO[c.id] ? ['I'] : CARD_STAGES[c.id] ?? STAGES).map(stage => ({
      id: c.id, stage, renderedLinks: regimensFor(c.id, stage).map(protocolDrugLinks), protocols: regimensFor(c.id, stage), drugNote: c.stageDetails?.[stage]?.drugNote ?? STAGE_DRUG_NOTES[c.id]?.[stage]
    })))
  })
`, {document:{addEventListener() {}, querySelectorAll() { return []; }}, window:{ONCO_CARDS:cards, ONCO_DRUGS:drugs, ONCO_REGIMENS:additionalRegimens, ONCO_STAGING:staging, addEventListener() {}}});
assert.match(data.recistBoundary, /Критерий PR/);
assert.deepEqual([...data.nonTnm].sort(), contextualCards);
for (const {id, title, code, global} of data.catalogSearch) {
  assert.ok(title && code && global, id + ' missing from search');
}
for (const row of data.regimenSearch) {
  assert.ok(row.indexed, row.id + ' missing indexed regimen: ' + row.title);
  assert.ok(row.contexts.length && row.contexts.every(Boolean), row.id + ' invalid regimen link: ' + row.title);
}
for (const row of data.coverage) {
  assert.ok(row.staging && row.searchable.includes(row.title.replaceAll('&', '&amp;')), row.id + ' missing staging entry');
  assert.equal(row.surgicalPlans, row.stages, row.id + ' missing surgical guidance');
  assert.equal(row.takeaways, row.stages, row.id + ' missing a dedicated takeaway');
  if (staging.other[row.id]) {
    assert.match(data.cardMarkup.find(view => view.id === row.id).html, /id="card-staging"/, row.id + ' missing staging target');
  }
}
for (const video of data.surgeryVideos) {
  assert.equal(new URL(video.url).protocol, 'https:', video.title);
  assert.ok(video.title.trim() && video.note.trim(), video.url);
}
for (const {id, stage, tab, count, html} of data.cardMarkup) {
  const label = [id, stage, tab].join(' / ');
  assert.equal((html.match(/data-stage=/g) ?? []).length, count, label + ' incorrect stage navigation');
  assert.equal((html.match(/data-treatment=/g) ?? []).length, 2, label + ' incomplete treatment navigation');
  assert.equal((html.match(/class="treatment-content print-only"/g) ?? []).length, 1, label + ' incorrect visible panel');
  assert.match(html, new RegExp('data-treatment="' + tab + '" aria-pressed="true"'), label);
  assert.doesNotMatch(html, />\s*(?:undefined|null)\s*</, label + ' missing content');
  assert.match(html, /Кратко для запоминания/, label + ' missing takeaway');
  for (const related of cards.find(card => card.id === id).relatedCards ?? []) {
    assert.ok(html.includes('href="#card/' + related + '"'), label + ' missing link to ' + related);
  }
}

for (const [id, groups] of Object.entries(additionalRegimens)) {
  for (const [context, regimens] of Object.entries(groups)) {
    assert.ok(data.nonTnm.includes(id) ? context === 'all' : data.rows.find(row => row[0].id === id)?.some(row => row.stage === context), id + ' invalid context');
    for (const protocol of regimens) {
      if (protocol.drugIds) {
        assert.ok(Array.isArray(protocol.drugIds) && protocol.drugIds.length, id + ' missing drug IDs');
        const links = data.linkedProfiles.find(row => row.title === protocol.regimen);
        assert.ok(links, id + ' regimen absent from the index: ' + protocol.regimen);
        assert.deepEqual([...links.ids], [...protocol.drugIds].sort(), id + ' incorrect drug links: ' + protocol.regimen);
      }
      assert.match(protocol.checkedOn, /^\d{4}-\d{2}-\d{2}$/, id + ' invalid review date format');
      const reviewDate = new Date(protocol.checkedOn + 'T00:00:00Z');
      assert.ok(!Number.isNaN(reviewDate.getTime()) && reviewDate.toISOString().slice(0, 10) === protocol.checkedOn,
        id + ' impossible review date');
      assert.ok(protocol.checkedOn <= new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Yekaterinburg'}).format(), id + ' future review date');
      for (const field of ['sourceVersion', 'safety', 'notes', 'regimen', 'cycle']) {
        assert.ok(typeof protocol[field] === 'string' && protocol[field].trim(), id + ' missing ' + field);
      }
      assert.ok(Array.isArray(protocol.drugs) && protocol.drugs.length > 0 &&
        protocol.drugs.every(drug => typeof drug === 'string' && drug.trim()), id + ' missing drug instructions');
      assert.equal(new URL(protocol.url).protocol, 'https:', id + ' invalid protocol URL');
      if (protocol.reference !== undefined) {
        assert.ok(Array.isArray(protocol.reference) && protocol.reference.length === 2 &&
          typeof protocol.reference[0] === 'string' && protocol.reference[0].trim(),
          id + ' invalid reference metadata');
        assert.equal(new URL(protocol.reference[1]).protocol, 'https:', id + ' invalid reference URL');
      }
    }
  }
}
for (const group of data.groups) {
  for (const id of Object.keys(group)) assert.ok(ids.includes(id), 'Unknown card in treatment data: ' + id);
}
for (const {id, stage, protocols, drugNote, renderedLinks} of data.rows.flat()) {
  protocols.forEach((protocol, index) => {
    for (const drugId of protocol.drugIds ?? []) {
      assert.ok(renderedLinks[index].includes('href="#regimens/drugs/' + drugId + '"'), id + ' ' + stage + ' missing link to ' + drugId);
    }
  });
  if (!protocols.length) {
    assert.ok(drugNote?.[0]?.trim(), id + ' missing drug treatment guidance at ' + stage);
    assert.equal(new URL(drugNote[1]).protocol, 'https:', id + ' missing drug guidance source');
  }
}
assert.equal(new Set(drugs.map(drug => drug.id)).size, drugs.length);
const profileNames = new Set(drugs.map(drug => drug.name));
assert.equal(profileNames.size, drugs.length);
for (const name of data.drugNames) {
  assert.ok(profileNames.has(name), name + ' missing drug card');
}
for (const drug of drugs) {
  assert.match(drug.id, /^[a-z0-9-]+$/);
  assert.ok(data.drugNames.includes(drug.name) || drug.related?.length, drug.id + ' missing clinical context');
  for (const [href, title] of drug.related ?? []) {
    const card = href.match(/^#card\/(c\d+)(?:\/[^\s]+)?$/);
    const topic = /^\.\/learning-library\.html#topic-[245]$/.test(href);
    assert.ok((topic || data.complicationLinks.includes(href) || card && cards.some(item => item.id === card[1])) && title.trim(),
      drug.id + ' invalid clinical context');
  }
  assert.equal(new URL(drug.url).protocol, 'https:', drug.id + ' missing secure source');
  for (const key of ['name', 'group', 'mechanism', 'indication', 'dose', 'duration', 'contra', 'limits',
    'adjust', 'interactions', 'safety', 'url', 'product', 'checkedOn']) {
    assert.ok(drug[key]?.trim(), drug.id + ' missing ' + key);
  }
}
const protocols = new Set();
let populated = 0;
for (const row of data.rows.flat()) {
  if (row.protocols.length) populated++;
  const seen = new Set();
  for (const protocol of row.protocols) {
    assert.ok(protocol.regimen && protocol.drugs.length && protocol.cycle && protocol.notes, row.id + ' incomplete regimen');
    assert.ok(protocol.drugs.every(drug => typeof drug === 'string' && drug.trim()), row.id + ' empty dose');
    assert.equal(new URL(protocol.url).protocol, 'https:', row.id + ' invalid source URL');
    assert.ok(!seen.has(protocol.regimen), row.id + ' duplicate regimen in ' + row.stage);
    seen.add(protocol.regimen);
    protocols.add(protocol.regimen);
  }
}
const source = id => data.rows.find(rows => rows[0].id === id);
assert.equal(source('c014').length, 3);
assert.ok(source('c038')[2].protocols.some(p => p.url.endsWith('/3674')));
assert.ok(!source('c038')[3].protocols.some(p => p.url.endsWith('/3674')));
assert.ok(source('c034')[1].protocols[0].url.endsWith('/82'));
assert.ok(source('c035')[3].protocols[0].regimen.includes('M0'));
console.log(`${cards.length} cards, ${data.rows.flat().length} available treatment views, ${populated} with protocols, ${protocols.size} distinct displayed regimen titles.`);
if (process.argv[2] === '--inventory') {
  for (const rows of data.rows) {
    const entries = data.nonTnm.includes(rows[0].id) ? [rows[0]] : rows;
    for (const row of entries) for (const protocol of row.protocols) {
      console.log([row.id, data.nonTnm.includes(row.id) ? 'Клиническая ситуация' : row.stage, protocol.regimen, protocol.url].join('\t'));
    }
  }
}

if (process.argv.includes('--coverage')) {
  console.log('id\tНозология\tПредставлений\tС дозовым протоколом\tС хирургической тактикой\tС отдельной памяткой\tХирургические алгоритмы\tСсылки на видео');
  for (const row of data.coverage) {
    console.log([row.id, row.title, row.stages, row.protocols, row.surgicalPlans, row.takeaways,
      row.algorithms.join(', '), row.videos.join(' | ')].join('\t'));
  }
}


if (process.argv.includes('--drug-gaps')) {
  console.log('id\tСтадия или ситуация\tЕсть пояснение\tПояснение\tИсточник');
  for (const row of data.rows.flat().filter(row => !row.protocols.length)) {
    const context = data.nonTnm.includes(row.id) ? 'Клинические ситуации' : row.stage;
    console.log([row.id, context, row.drugNote ? 'да' : 'нет', ...(row.drugNote ?? ['', ''])].join('\t'));
  }
}
