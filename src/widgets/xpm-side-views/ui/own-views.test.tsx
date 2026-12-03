import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { XpmMap } from '@/entities/xpm-map'
import { SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import type { SideView } from '../config/views'
import { MapSideViews } from './map-side-views'
import { type SideViewMark, sideViewTools } from './side-view-tools'

const MAP: XpmMap = {
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [{ id: 'p', name: 'Пациент', kind: 'актор' }],
  nodes: [],
}

function Screen({ marks }: { marks?: Partial<Record<SideView, SideViewMark>> }) {
  const [view, setView] = useState<SideView | null>(null)
  return (
    <SidePanelProvider>
      <div role="toolbar" aria-label="Инструменты карты">
        {sideViewTools(view, setView, marks).map((tool) => (
          <button
            key={tool.key}
            type="button"
            aria-label={tool.label}
            aria-expanded={tool.expanded}
            aria-controls={tool.controls}
            data-count={tool.count}
            onClick={tool.onClick}
          >
            <svg aria-hidden="true">{tool.icon}</svg>
          </button>
        ))}
      </div>
      {view && (
        <MapSideViews
          view={view}
          map={MAP}
          views={{
            comments: { body: <p>Ветки карты</p>, count: 3 },
            findings: { body: <p>Что ждёт ответа</p> },
          }}
          onClose={() => setView(null)}
        />
      )}
      <SidePanelSlot />
    </SidePanelProvider>
  )
}

const toolbar = () => within(screen.getByRole('toolbar', { name: 'Инструменты карты' }))

describe('виды со своими данными: комментарии и «Что разобрать»', () => {
  it('без чисел страницы их иконок на островке нет', () => {
    render(<Screen />)
    expect(
      toolbar()
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Описание карты', 'Легенда', 'Поиск по карте'])
  })

  it('иконки первыми в «Сведениях», с числом; вид — тело страницы и число в шапке', async () => {
    const user = userEvent.setup()
    render(
      <Screen
        marks={{
          comments: { label: 'Открытые комментарии: 3', count: 3 },
          findings: { label: 'Что разобрать', count: 0 },
        }}
      />,
    )
    const names = toolbar()
      .getAllByRole('button')
      .map((button) => button.getAttribute('aria-label'))
    expect(names).toEqual([
      'Открытые комментарии: 3',
      'Что разобрать',
      'Описание карты',
      'Легенда',
      'Поиск по карте',
    ])
    expect(toolbar().getByRole('button', { name: 'Открытые комментарии: 3' })).toHaveAttribute(
      'data-count',
      '3',
    )

    await user.click(toolbar().getByRole('button', { name: 'Открытые комментарии: 3' }))
    const comments = within(screen.getByRole('complementary', { name: 'Комментарии карты' }))
    expect(comments.getByRole('heading', { level: 2, name: 'Комментарии карты' })).toBeVisible()
    expect(comments.getByText('Ветки карты')).toBeVisible()
    expect(comments.getByText('3')).toBeVisible()

    await user.click(toolbar().getByRole('button', { name: 'Что разобрать' }))
    const findings = within(screen.getByRole('complementary', { name: 'Что разобрать' }))
    expect(findings.getByText('Что ждёт ответа')).toBeVisible()
  })
})
