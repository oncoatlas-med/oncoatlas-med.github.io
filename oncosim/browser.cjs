const { chromium } = require('playwright')
const assert = require('node:assert/strict')
async function run() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: ['--disable-gpu'],
  })
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 850 },
    })
    page.setDefaultTimeout(12000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text())
    })
    const click = (id) =>
      page
        .locator('[data-go="' + id + '"]')
        .first()
        .click()
    const submit = () =>
      page.locator('dialog form button.primary').last().click()
    const fit = async () =>
      assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    const shot = async (name) => {
      if (process.env.SHOTS)
        await page.screenshot({ path: '/tmp/' + name + '.png' })
    }
    await page.goto(process.env.SIM_URL || 'http://127.0.0.1:8077/oncosim/')
    await page.waitForSelector('[data-go=new]')
    await shot('home')
    await click('new')
    await submit()
    await click('ask')
    await click('question:0')
    await page.waitForSelector('.mine')
    await fit()
    await shot('visit')
    await click('exam')
    await click('bio')
    await click('order:core')
    await page.waitForSelector('[data-go=next]')
    await page.reload()
    await page.locator('[data-go^="open:"]').first().click()
    await click('next')
    await page.waitForSelector('text=Получены тканевые фрагменты', {
      state: 'attached',
    })
    for (const key of ['hist', 'ihc']) {
      await click('bio')
      await click('order:' + key)
      await click('next')
    }
    await click('dx')
    await submit()
    await click('plan')
    await click('add:0')
    await page.selectOption('select[name=label]', 'Препараты')
    await page.fill('#search', 'летрозол')
    await page.fill('[name=dose]', '1 мг')
    await submit()
    await click('add:1')
    await submit()
    await click('up:1')
    await click('run')
    await click('next')
    await click('next')
    await click('next')
    await click('next')
    await click('read')
    await click('score:NE')
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 })
      await fit()
      if (width === 390) await shot('mobile')
      if (width < 940) {
        await click('tab:0')
        await fit()
        await click('tab:2')
        await fit()
        await click('tab:1')
      }
    }
    await click('finish')
    await click('done')
    await page.waitForSelector('.review')
    await page.reload()
    await click('history')
    await page.locator('dialog [data-go^="open:"]').click()
    await page.waitForSelector('.review')
    await click('menu')
    await click('stats')
    await page.waitForSelector('dialog[open]')
    await click('close')
    await click('new')
    await page.selectOption('[name=mode]', 'Экзаменационный')
    await submit()
    await page.waitForSelector('.desk')
    assert.equal(await page.getByText('Подсказка преподавателя').count(), 0)
    await page.evaluate(async () => {
      const { MockSimulationProvider } = await import('./api.mjs')
      const api = new MockSimulationProvider()
      const id = (await api.list())[0].id
      const before = await api.get(id)
      if (
        before.seed !== undefined ||
        before.p ||
        before.queue ||
        before.advice
      )
        throw Error('leak')
      await api.send(id, before.revision, { action: 'ask', key: 0 })
      let rejected = false
      try {
        await api.send(id, before.revision, { action: 'ask', key: 1 })
      } catch {
        rejected = true
      }
      if (!rejected || (await api.get(id)).asked.length !== 1)
        throw Error('stale write')
    })
    assert.deepEqual(errors, [])
    console.log('UI, persistence, history and widths passed')
  } finally {
    await browser.close()
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
