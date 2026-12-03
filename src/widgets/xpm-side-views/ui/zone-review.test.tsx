import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { type XpmMap, XpmMapSchema, zoneAt } from '@/entities/xpm-map'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import { SidePanelProvider, SidePanelSlot } from '@/shared/ui/side-panel'
import { ZonePanel } from './zone-review'

const MAP = XpmMapSchema.parse({
  xpm: 4,
  map: { name: 'Запись к врачу', modality: 'как есть', status: 'draft' },
  lanes: [
    { id: 'p', name: 'Пациент', kind: 'актор' },
    { id: 'r', name: 'Регистратура', kind: 'агент' },
  ],
  nodes: [
    { id: '1', type: 'point', lane: 'p', name: 'Запись' },
    { id: 'Т1', type: 'trigger', lane: 'r', name: 'Есть слот?' },
    { id: '2', type: 'point', lane: 'r', name: 'Приём' },
  ],
  zones: [
    {
      id: 'z1',
      kind: 'серая зона',
      from: '1',
      to: '2',
      lanes: ['r', 'p'],
      note: 'кто звонит пациенту',
    },
    { id: 'z2', kind: 'белое пятно', from: 'Т1', to: 'Т1' },
  ],
})

function setup(address: string, map: XpmMap = MAP) {
  const zone = zoneAt(map, address)
  if (!zone) throw new Error(`зоны ${address} нет`)
  const onOpen = vi.fn()
  const onClose = vi.fn()
  const view = render(
    <SidePanelProvider>
      <main>
        <SidePanelSlot />
      </main>
      <ZonePanel map={map} zone={zone} onOpen={onOpen} onClose={onClose} />
    </SidePanelProvider>,
  )
  const panel = () => within(screen.getByRole('complementary', { name: 'Что разобрать' }))
  return { ...view, onOpen, onClose, panel, user: userEvent.setup() }
}

describe('разбор зоны', () => {
  it('серая зона: вид и участок в шапке разбора, что это, что неясно, дорожки сверху вниз, как закрыть', async () => {
    const { container, panel } = setup('zone-z1')

    expect(panel().getByRole('heading', { level: 2, name: 'Что разобрать' })).toBeVisible()
    expect(
      panel().getByRole('heading', { level: 3, name: 'Серая зона, от «Запись» до «Приём»' }),
    ).toBeVisible()
    expect(
      panel().getByText('Серая зона — понимание мутное. Пока она есть, карта не закончена'),
    ).toBeVisible()
    expect(
      panel()
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Что неясно', 'Дорожки', 'Как закрыть'])
    expect(panel().getByText('кто звонит пациенту')).toBeVisible()
    expect(
      panel()
        .getAllByRole('button', { name: /^(Пациент|Регистратура)$/ })
        .map((button) => button.textContent),
    ).toEqual(['Пациент', 'Регистратура'])
    expect(
      panel().getByText('Выясните это на встрече, допишите карту и уберите зону'),
    ).toBeVisible()
    await expectNoA11yViolations(container)
  })

  it('белое пятно у одного узла: «у триггера «…»», без «Что неясно» и «Дорожек»', () => {
    const { panel } = setup('zone-z2')

    expect(
      panel().getByRole('heading', { level: 3, name: 'Белое пятно, у триггера «Есть слот?»' }),
    ).toBeVisible()
    expect(
      panel().getByText('Белое пятно — понимания нет. Пока оно есть, карта не закончена'),
    ).toBeVisible()
    expect(
      panel()
        .getAllByRole('term')
        .map((term) => term.textContent),
    ).toEqual(['Как закрыть'])
  })

  it('над разбором — место зоны и «К следующей зоне»: после последней — первая; дорожка открывает свою панель', async () => {
    const { panel, onOpen, user } = setup('zone-z2')

    expect(panel().getByRole('status')).toHaveTextContent('Зона 2 из 2')
    await user.click(panel().getByRole('button', { name: 'К следующей зоне' }))
    expect(onOpen).toHaveBeenLastCalledWith('zone-z1')
  })

  it('дорожка зоны открывает панель дорожки', async () => {
    const { panel, onOpen, user } = setup('zone-z1')

    await user.click(panel().getByRole('button', { name: 'Регистратура' }))
    expect(onOpen).toHaveBeenLastCalledWith('lane-r')
  })

  it('зона на карте одна — «К следующей зоне» недоступна, причина — в подсказке', () => {
    const { panel } = setup('zone-z1', { ...MAP, zones: MAP.zones?.slice(0, 1) })

    const next = panel().getByRole('button', { name: 'К следующей зоне' })
    expect(next).toBeDisabled()
    expect(next).toHaveAttribute('data-tip', 'Серых зон и белых пятен на карте нет')
    expect(panel().getByRole('status')).toHaveTextContent('Зона 1 из 1')
  })

  it('Esc по шагам: первый прячет панель, второй снимает выбор', async () => {
    const { onClose, user } = setup('zone-z1')

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
  })
})
