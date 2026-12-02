import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { MapFile, MapFileGroup } from '../model/schema'
import { type FilePlace, FileTree } from './file-tree'

const file = (name: string, exists = true): MapFile => ({
  name,
  path: `docs/xpm/a/${name}`,
  role: 'map',
  writer: 'app',
  exists,
  size: exists ? 10 : null,
  modified_at: exists ? '2026-12-02T10:42:00Z' : null,
  state: exists ? 'written' : 'missing',
})

const GROUPS: MapFileGroup[] = [
  { id: 'map', files: [file('map.yaml'), file('map.md'), file('map.marks.yaml', false)] },
  { id: 'prep', files: [file('transcripts.yaml')] },
]

function Tree({ start, onPlace }: { start: FilePlace; onPlace?: (place: FilePlace) => void }) {
  const [place, setPlace] = useState(start)
  return (
    <FileTree
      groups={GROUPS}
      place={place}
      onPlace={(next) => {
        setPlace(next)
        onPlace?.(next)
      }}
    />
  )
}

const tree = () => screen.getByRole('tree', { name: 'Файлы карты' })
const item = (name: string) => within(tree()).getByRole('treeitem', { name })
const names = () =>
  within(tree())
    .getAllByRole('treeitem')
    .map((row) => row.textContent)

describe('FileTree', () => {
  it('папки и файлы, что лежат на диске; выбранный файл и его папка выделены', async () => {
    const { container } = render(<Tree start={{ folder: 'map', file: 'map.yaml' }} />)

    // Расшифровки лежат на диске, но раздела для них в «Файлах» нет.
    expect(names()).toEqual(['Карта', 'map.yaml', 'map.md', 'Подготовка к встрече'])
    expect(item('map.yaml')).toHaveAttribute('aria-selected', 'true')
    expect(item('map.yaml')).toHaveAttribute('tabindex', '0')
    expect(item('map.md')).toHaveAttribute('aria-selected', 'false')
    expect(item('map.md')).toHaveAttribute('tabindex', '-1')
    expect(item('Карта')).toHaveAttribute('aria-expanded', 'true')
    expect(item('Карта')).toHaveAttribute('aria-level', '1')
    expect(item('map.md')).toHaveAttribute('aria-level', '2')
    expect(item('map.md')).toHaveAttribute('aria-setsize', '2')
    expect(item('map.md')).toHaveAttribute('aria-posinset', '2')
    // Пустую папку не раскрыть: ей нечего показать.
    expect(item('Подготовка к встрече')).not.toHaveAttribute('aria-expanded')
    await expectNoA11yViolations(container)
  })

  it('нажатие на файл открывает его, второе нажатие снимает выбор — открыты сведения папки', async () => {
    const onPlace = vi.fn()
    const user = userEvent.setup()
    render(<Tree start={{ folder: 'map', file: 'map.yaml' }} onPlace={onPlace} />)

    await user.click(item('map.md'))
    expect(onPlace).toHaveBeenLastCalledWith({ folder: 'map', file: 'map.md' })
    await user.click(item('map.md'))
    expect(onPlace).toHaveBeenLastCalledWith({ folder: 'map', file: null })
    expect(item('Карта')).toHaveAttribute('aria-selected', 'true')
  })

  it('папка: нажатие открывает её сведения, нажатие по открытой — сворачивает и раскрывает', async () => {
    const onPlace = vi.fn()
    const user = userEvent.setup()
    render(<Tree start={{ folder: 'prep', file: null }} onPlace={onPlace} />)

    await user.click(item('Карта'))
    expect(onPlace).toHaveBeenLastCalledWith({ folder: 'map', file: null })
    await user.click(item('Карта'))
    expect(names()).toEqual(['Карта', 'Подготовка к встрече'])
    expect(item('Карта')).toHaveAttribute('aria-expanded', 'false')
    await user.click(item('Карта'))
    expect(names()).toEqual(['Карта', 'map.yaml', 'map.md', 'Подготовка к встрече'])
    expect(onPlace).toHaveBeenCalledTimes(1)
  })

  it('стрелка у папки сворачивает её, а выбор остаётся где был', async () => {
    const onPlace = vi.fn()
    const user = userEvent.setup()
    render(<Tree start={{ folder: 'map', file: 'map.md' }} onPlace={onPlace} />)
    // Стрелка скрыта от чтеца: папку с клавиатуры раскрывают стрелками. Ищем её по подсказке.
    const twist = (tip: string) =>
      within(item('Карта')).getByText((_, node) => node?.getAttribute('data-tip') === tip)

    await user.click(twist('Свернуть'))
    expect(names()).toEqual(['Карта', 'Подготовка к встрече'])
    expect(twist('Раскрыть')).toBeInTheDocument()
    expect(onPlace).not.toHaveBeenCalled()
  })

  it('клавиши: вверх, вниз, Home, End, вправо и влево по дереву, Enter и пробел открывают строку', async () => {
    const onPlace = vi.fn()
    const user = userEvent.setup()
    render(<Tree start={{ folder: 'map', file: 'map.yaml' }} onPlace={onPlace} />)

    await user.tab()
    expect(item('map.yaml')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(item('map.md')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(item('Подготовка к встрече')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(item('Подготовка к встрече')).toHaveFocus()
    await user.keyboard('{Home}')
    expect(item('Карта')).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(item('Карта')).toHaveFocus()
    await user.keyboard('{End}')
    expect(item('Подготовка к встрече')).toHaveFocus()
    // Пустая папка не раскрывается.
    await user.keyboard('{ArrowRight}')
    expect(names()).toHaveLength(4)

    await user.keyboard('{Home}{ArrowLeft}')
    expect(names()).toEqual(['Карта', 'Подготовка к встрече'])
    await user.keyboard('{ArrowLeft}')
    expect(item('Карта')).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(names()).toHaveLength(4)
    await user.keyboard('{ArrowRight}')
    expect(item('map.yaml')).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(item('map.yaml')).toHaveFocus()
    await user.keyboard('{ArrowDown}{ArrowLeft}')
    expect(item('Карта')).toHaveFocus()

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onPlace).toHaveBeenLastCalledWith({ folder: 'map', file: 'map.md' })
    expect(item('map.md')).toHaveFocus()
    await user.keyboard(' ')
    expect(onPlace).toHaveBeenLastCalledWith({ folder: 'map', file: null })
  })

  it('с модификатором и чужие клавиши дерево не трогает', async () => {
    const onPlace = vi.fn()
    const user = userEvent.setup()
    render(<Tree start={{ folder: 'map', file: 'map.yaml' }} onPlace={onPlace} />)

    await user.tab()
    await user.keyboard('{Control>}{ArrowDown}{/Control}{Alt>}{Enter}{/Alt}{Meta>}{End}{/Meta}a')
    expect(item('map.yaml')).toHaveFocus()
    expect(onPlace).not.toHaveBeenCalled()
  })

  it('выбранного файла нет в дереве — остановка Tab на его папке', () => {
    render(<Tree start={{ folder: 'map', file: 'map.marks.yaml' }} />)
    expect(item('Карта')).toHaveAttribute('tabindex', '0')
  })
})
