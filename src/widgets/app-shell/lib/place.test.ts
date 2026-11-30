import { placeOf } from './place'

const last = { project: 'klinika', map: 'zapis' }

describe('placeOf', () => {
  it('открыта карта — к ней, даже если последней была другая', () => {
    const here = { project: 'stit-core', map: 'kak-rabotat' }
    expect(placeOf(here, last)).toEqual({ kind: 'map', ...here })
    expect(placeOf(here, null)).toEqual({ kind: 'map', ...here })
  })

  it('проекта в адресе нет — к последней карте, без неё — к списку проектов', () => {
    const here = { project: undefined, map: undefined }
    expect(placeOf(here, last)).toEqual({ kind: 'map', ...last })
    expect(placeOf(here, null)).toEqual({ kind: 'projects' })
  })

  it('открыт проект — к последней карте, если она из него, иначе к его картам', () => {
    expect(placeOf({ project: 'klinika', map: undefined }, last)).toEqual({ kind: 'map', ...last })
    expect(placeOf({ project: 'stit-core', map: undefined }, last)).toEqual({
      kind: 'project',
      project: 'stit-core',
    })
    expect(placeOf({ project: 'klinika', map: undefined }, null)).toEqual({
      kind: 'project',
      project: 'klinika',
    })
  })
})
