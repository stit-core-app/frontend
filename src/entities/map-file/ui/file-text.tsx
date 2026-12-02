import { keyed } from '@/shared/lib'
import { type Block, markdownBlocks, type Part, yamlLines } from '../lib/text'

const PART: Record<Part['kind'], string> = {
  top: 'px-0.5 -mx-0.5 rounded-tag bg-highlight font-semibold',
  key: 'font-semibold',
  quiet: 'text-secondary',
  plain: '',
}

// Файл как есть, строками с номерами; длинная строка переносится под своё начало, а не под номер.
function Code({ text }: { text: string }) {
  const lines = keyed(yamlLines(text), ({ parts }) => parts.map((part) => part.text).join(''))
  return (
    <div className="pt-3 pb-6 font-mono text-body">
      {lines.map(({ key, item: line }, at) => (
        <div key={key} className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-4 min-h-5 pr-6">
          <span aria-hidden="true" className="text-right text-secondary select-none">
            {at + 1}
          </span>
          <span
            style={{ paddingLeft: `${line.indent + 2}ch`, textIndent: `-${line.indent + 2}ch` }}
            className="whitespace-pre-wrap [overflow-wrap:anywhere]"
          >
            {keyed(line.parts, (part) => `${part.kind}:${part.text}`).map(({ key: part, item }) =>
              item.kind === 'plain' ? (
                item.text
              ) : (
                <span key={part} className={PART[item.kind]}>
                  {item.text}
                </span>
              ),
            )}
          </span>
        </div>
      ))}
    </div>
  )
}

// Заголовки текста — ниже заголовков листа и просмотра: первый уровень текста — h3.
const HEADING = [
  { tag: 'h3', look: 'text-title' },
  { tag: 'h4', look: 'mt-8 text-section' },
  { tag: 'h5', look: 'mt-6 pb-1 border-b border-sheet text-body-strong' },
] as const
const DEEP = { tag: 'h6', look: 'mt-5 text-body-strong' } as const

function Markdown({ text }: { text: string }) {
  return (
    <div className="flex flex-col px-6 pt-4 pb-8 [overflow-wrap:break-word]">
      {keyed(markdownBlocks(text), blockKey).map(({ key, item }) => (
        <MarkdownBlock key={key} block={item} />
      ))}
    </div>
  )
}

const blockKey = (block: Block) =>
  block.kind === 'heading' || block.kind === 'paragraph' ? block.text : block.kind

function MarkdownBlock({ block }: { block: Block }) {
  switch (block.kind) {
    case 'heading': {
      const { tag: Heading, look } = HEADING[block.level - 1] ?? DEEP
      return <Heading className={`m-0 ${look}`}>{block.text}</Heading>
    }
    case 'paragraph':
      return <p className="m-0 mt-3 max-w-reading-max">{block.text}</p>
    case 'list':
      return (
        <ul className="m-0 mt-3 pl-5">
          {keyed(block.items, (item) => item).map(({ key, item }) => (
            <li key={key} className="mt-1 max-w-reading-max">
              {item}
            </li>
          ))}
        </ul>
      )
    case 'table':
      return (
        <table className="mt-3 w-full border-collapse">
          <thead>
            <tr>
              {keyed(block.head, (cell) => cell).map(({ key, item }) => (
                <th
                  key={key}
                  className="py-2 pr-3 border-b border-sheet text-left align-top text-caption"
                >
                  {item}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {keyed(block.rows, (row) => row.join('|')).map(({ key, item }) => (
              <tr key={key}>
                {keyed(item, (cell) => cell).map((cell) => (
                  <td
                    key={cell.key}
                    className="py-2 pr-3 border-b border-sheet text-left align-top [overflow-wrap:anywhere]"
                  >
                    {cell.item}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )
  }
}

interface FileTextProps {
  text: string
  // markdown — текст для чтения (map.md), code — файл как есть.
  as: 'code' | 'markdown'
}

export function FileText({ text, as }: FileTextProps) {
  return as === 'markdown' ? <Markdown text={text} /> : <Code text={text} />
}
