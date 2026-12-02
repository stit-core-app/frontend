import { type KeyboardEvent, type MouseEvent, useRef, useState } from 'react'
import { t } from '@/shared/i18n'
import { cn } from '@/shared/lib'
import { Icon } from '@/shared/ui/icon'
import { FOLDER_LABEL } from '../lib/describe'
import type { MapFile, MapFileGroup } from '../model/schema'

type FolderId = MapFileGroup['id']

// Выбранное место: папка и открытый в ней файл; файла нет — открыты сведения папки.
export interface FilePlace {
  folder: FolderId
  file: string | null
}

type Row =
  | { kind: 'folder'; id: string; folder: FolderId; size: number; pos: number; count: number }
  | { kind: 'file'; id: string; folder: FolderId; size: number; pos: number; file: MapFile }

const rowId = (folder: FolderId, file: string | null) => (file ? `${folder}/${file}` : folder)

// Расшифровки встреч аналитик отдаёт агенту в его сессии: раздела «Транскрипты» в «Файлах» нет.
const HIDDEN = new Set(['transcripts.yaml'])

// Видны строки, у которых раскрыта папка; в дереве — только файлы, что лежат на диске.
function rowsOf(groups: readonly MapFileGroup[], open: ReadonlySet<FolderId>): Row[] {
  return groups.flatMap((group, at): Row[] => {
    const files = group.files.filter(({ name, exists }) => exists && !HIDDEN.has(name))
    const folder: Row = {
      kind: 'folder',
      id: group.id,
      folder: group.id,
      size: groups.length,
      pos: at + 1,
      count: files.length,
    }
    if (!open.has(group.id)) return [folder]
    return [
      folder,
      ...files.map(
        (file, index): Row => ({
          kind: 'file',
          id: rowId(group.id, file.name),
          folder: group.id,
          size: files.length,
          pos: index + 1,
          file,
        }),
      ),
    ]
  })
}

const FOLDER = (
  <path d="M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2" />
)
const FILE = (
  <>
    <path d="M14 3v4a1 1 0 0 0 1 1h4" />
    <path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z" />
  </>
)

const ROW =
  'relative flex items-start gap-1.5 min-h-8 pr-2 rounded-control cursor-pointer select-none outline-none focus-visible:outline-solid focus-visible:outline-focus focus-visible:outline-[length:calc(var(--border-width-focus)+var(--border-width-default))] focus-visible:outline-offset-[calc(0px-var(--border-width-focus)-var(--border-width-default))]'

interface FileTreeProps {
  groups: readonly MapFileGroup[]
  place: FilePlace
  onPlace: (place: FilePlace) => void
}

// Дерево файлов карты (WAI-ARIA tree): одна остановка Tab; вверх и вниз — по видимым строкам, Home и End — к краям;
// вправо — раскрыть папку, у раскрытой — к первому файлу; влево — свернуть, у файла — к его папке; Enter и пробел —
// открыть строку в просмотре, фокус остаётся в дереве. Второе нажатие на открытый файл снимает выбор.
export function FileTree({ groups, place, onPlace }: FileTreeProps) {
  const [open, setOpen] = useState<ReadonlySet<FolderId>>(() => new Set(groups.map(({ id }) => id)))
  const [stop, setStop] = useState<string | null>(null)
  const nodes = useRef(new Map<string, HTMLElement>())
  const rows = rowsOf(groups, open)
  const selected = rowId(place.folder, place.file)
  // Остановка Tab — там, куда ушли с клавиатуры, иначе на выбранном; его не видно — на его папке.
  const tabStop =
    rows.find(({ id }) => id === stop) ??
    rows.find(({ id }) => id === selected) ??
    rows.find(({ id }) => id === place.folder)

  const toggle = (folder: FolderId, on: boolean) =>
    setOpen((was) => {
      const next = new Set(was)
      if (on) next.add(folder)
      else next.delete(folder)
      return next
    })
  const focus = (row: Row | undefined) => {
    if (!row) return
    setStop(row.id)
    nodes.current.get(row.id)?.focus()
  }
  const choose = (row: Row) => {
    setStop(row.id)
    if (row.kind === 'file') {
      onPlace({ folder: row.folder, file: row.id === selected ? null : row.file.name })
      return
    }
    if (row.id === selected && row.count > 0) toggle(row.folder, !open.has(row.folder))
    else {
      toggle(row.folder, true)
      onPlace({ folder: row.folder, file: null })
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>, row: Row) => {
    const at = rows.indexOf(row)
    const parent = rows.find(({ id }) => id === row.folder)
    const expanded = row.kind === 'folder' && open.has(row.folder)
    const moves: Record<string, () => void> = {
      ArrowDown: () => focus(rows[at + 1]),
      ArrowUp: () => focus(rows[at - 1]),
      Home: () => focus(rows[0]),
      End: () => focus(rows.at(-1)),
      ArrowRight: () => {
        if (row.kind === 'file' || row.count === 0) return
        if (expanded) focus(rows[at + 1])
        else toggle(row.folder, true)
      },
      ArrowLeft: () => {
        if (expanded) toggle(row.folder, false)
        else if (row.kind === 'file') focus(parent)
      },
      Enter: () => choose(row),
      ' ': () => choose(row),
    }
    const move = moves[event.key]
    if (!move || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    move()
  }

  // Стрелка у папки только сворачивает и раскрывает её: выбор остаётся где был.
  const onClick = (event: MouseEvent, row: Row) => {
    const twist = event.target instanceof Element && event.target.closest('[data-twist]')
    if (twist && row.kind === 'folder') toggle(row.folder, !open.has(row.folder))
    else choose(row)
  }

  return (
    <div
      role="tree"
      aria-label={t('fajly.provodnik-karty.tree.aria')}
      className="flex flex-col gap-1"
    >
      {rows.map((row) => {
        const isSelected = row.id === selected
        const onPath = row.kind === 'folder' && place.folder === row.folder
        const expanded = row.kind === 'folder' && row.count > 0 ? open.has(row.folder) : undefined
        const label = row.kind === 'folder' ? t(FOLDER_LABEL[row.folder]) : row.file.name
        return (
          <div
            key={row.id}
            ref={(node) => {
              if (node) nodes.current.set(row.id, node)
              else nodes.current.delete(row.id)
            }}
            role="treeitem"
            aria-level={row.kind === 'folder' ? 1 : 2}
            aria-setsize={row.size}
            aria-posinset={row.pos}
            aria-selected={isSelected}
            aria-expanded={expanded}
            tabIndex={row.id === tabStop?.id ? 0 : -1}
            onClick={(event) => onClick(event, row)}
            onKeyDown={(event) => onKeyDown(event, row)}
            className={cn(
              ROW,
              row.kind === 'folder' ? 'pl-1' : 'pl-5',
              isSelected
                ? 'bg-selected hover:bg-selected-hover before:absolute before:left-0 before:top-1 before:bottom-1 before:w-0.5 before:bg-emphasis'
                : 'hover:bg-sheet-hover active:bg-sheet-active',
            )}
          >
            {expanded === undefined ? (
              <span aria-hidden="true" className="flex-none w-6" />
            ) : (
              <span
                aria-hidden="true"
                data-twist=""
                data-tip={t('fajly.provodnik-karty.folder-toggle.tooltip', {
                  state: expanded ? 'open' : 'closed',
                })}
                className="flex flex-none items-center justify-center size-6 mt-1 rounded-tag text-icon-subtle hover:bg-sheet-active"
              >
                <Icon
                  size="sm"
                  className={cn(
                    'transition-transform duration-150 ease-standard motion-reduce:transition-none',
                    expanded && 'rotate-90',
                  )}
                >
                  <path d="M9 6l6 6l-6 6" />
                </Icon>
              </span>
            )}
            <Icon size="sm" className="mt-2 text-icon-subtle">
              {row.kind === 'folder' ? FOLDER : FILE}
            </Icon>
            <span
              className={cn(
                'min-w-0 py-1.5 [overflow-wrap:anywhere]',
                (isSelected || onPath) && 'font-semibold',
              )}
            >
              {label}
            </span>
          </div>
        )
      })}
    </div>
  )
}
