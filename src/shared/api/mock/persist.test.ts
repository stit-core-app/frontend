import { db } from './db'
import { clearSnapshot, loadSnapshot, saveSnapshot } from './persist'
import { loadScenario } from './scenarios'

const KEY = 'app.mock.db.v4'

// Перезагрузка страницы: база в памяти пуста.
function reload() {
  db.user.deleteMany({ where: {} })
  db.session.deleteMany({ where: {} })
  db.project.deleteMany({ where: {} })
  db.map.deleteMany({ where: {} })
}

beforeEach(() => {
  localStorage.clear()
  reload()
})

describe('снимок mock-базы', () => {
  it('без снимка loadSnapshot отвечает false и базу не трогает', () => {
    expect(loadSnapshot(db)).toBe(false)
    expect(db.user.count()).toBe(0)
  })

  it('сохранённая база поднимается после перезагрузки целиком', () => {
    loadScenario(db, 'authenticated')
    const before = {
      users: db.user.getAll(),
      sessions: db.session.getAll(),
      projects: db.project.getAll(),
      maps: db.map.getAll(),
    }
    expect(before.maps).toHaveLength(4)

    saveSnapshot(db)
    reload()

    expect(loadSnapshot(db)).toBe(true)
    expect({
      users: db.user.getAll(),
      sessions: db.session.getAll(),
      projects: db.project.getAll(),
      maps: db.map.getAll(),
    }).toEqual(before)
  })

  it('битый снимок — false, а не падение старта', () => {
    localStorage.setItem(KEY, '{не json')
    expect(loadSnapshot(db)).toBe(false)
  })

  it('снимок без проектов и карт — false: базу засеет сценарий, а не оставит без них', () => {
    localStorage.setItem(KEY, JSON.stringify({ users: [], sessions: [] }))
    expect(loadSnapshot(db)).toBe(false)
  })

  it('clearSnapshot убирает снимок; переполненное хранилище saveSnapshot не роняет', () => {
    saveSnapshot(db)
    expect(localStorage.getItem(KEY)).not.toBeNull()

    clearSnapshot()
    expect(localStorage.getItem(KEY)).toBeNull()

    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })
    expect(() => saveSnapshot(db)).not.toThrow()
    full.mockRestore()
  })
})
