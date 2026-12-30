import { transaction } from './storage.mjs'
import { create, act, visible, restoreOrders } from './engine.mjs'

export class MockSimulationProvider {
  list() {
    return transaction((db, done) => {
      const q = db.getAll()
      q.onsuccess = () =>
        done(
          q.result
            .sort((a, b) => b.updated - a.updated)
            .map((s) => ({
              id: s.id,
              name: s.p.name,
              day: s.day,
              mode: s.mode,
              score: s.result?.score,
              updated: s.updated,
            })),
        )
    })
  }
  start(options) {
    const s = create({ ...options, id: crypto.randomUUID() })
    s.updated = Date.now()
    s.revision = 1
    s.actions = []
    return transaction((db, done) => {
      db.add(s)
      done({ ...visible(s), revision: 1 })
    })
  }
  get(id) {
    return this.save(id)
  }
  send(id, revision, command) {
    return this.save(id, revision, command)
  }
  save(id, revision, command) {
    return transaction((db, done, fail) => {
      const q = db.get(id)
      q.onsuccess = () => {
        try {
          const s = q.result
          if (!s) throw Error('Нет сохранения')
          restoreOrders(s)
          if (command) {
            if (s.revision !== revision)
              throw Error(
                'Случай изменён в другой вкладке. Откройте его заново из меню.',
              )
            s.actions.push(structuredClone(command))
            act(s, command)
            s.updated = Date.now()
            s.revision++
            db.put(s)
          }
          done({ ...visible(s), revision: s.revision })
        } catch (err) {
          fail(err)
        }
      }
    })
  }
}
export class RemoteSimulationProvider {
  constructor(base = '/api/v1') {
    this.base = base
  }
  async request(path, payload) {
    const r = await fetch(
      this.base + '/cases' + path,
      payload
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        : {},
    )
    if (!r.ok) throw Error('Сервис недоступен • ' + r.status)
    return r.json()
  }
  list() {
    return this.request('')
  }
  start(options) {
    return this.request('', options)
  }
  get(id) {
    return this.request('/' + encodeURIComponent(id))
  }
  send(id, revision, command) {
    return this.request('/' + encodeURIComponent(id) + '/actions', {
      revision,
      command,
    })
  }
}
