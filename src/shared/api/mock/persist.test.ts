import { db } from './db'
import { clearSnapshot, loadSnapshot, saveSnapshot } from './persist'
import { loadScenario } from './scenarios'

const KEY = 'app.mock.db.v1'

beforeEach(() => {
  localStorage.clear()
  loadScenario(db, 'empty')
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
      todos: db.todo.getAll(),
      projects: db.project.getAll(),
      maps: db.map.getAll(),
    }
    expect(before.maps).toHaveLength(4)

    saveSnapshot(db)
    loadScenario(db, 'empty')

    expect(loadSnapshot(db)).toBe(true)
    expect({
      users: db.user.getAll(),
      sessions: db.session.getAll(),
      todos: db.todo.getAll(),
      projects: db.project.getAll(),
      maps: db.map.getAll(),
    }).toEqual(before)
  })

  it('битый снимок — false, а не падение старта', () => {
    localStorage.setItem(KEY, '{не json')
    expect(loadSnapshot(db)).toBe(false)
  })

  it('снимок без проектов и карт — false: базу засеет сценарий, а не оставит без них', () => {
    localStorage.setItem(KEY, JSON.stringify({ users: [], sessions: [], todos: [] }))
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
