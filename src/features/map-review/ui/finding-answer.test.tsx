import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { Finding } from '@/entities/finding'
import { expectNoA11yViolations } from '@/shared/lib/testing'
import type { AnswerResult } from '../api/findings'
import { FindingAnswer } from './finding-answer'

const OPEN: Finding = {
  kind: 'audit',
  code: 'XPM-A12',
  ref: 'xpm:point:clinic/3',
  field: 'name',
  audit: 'xpm-audit',
  lens: 'point-cut',
  severity: 'предупреждение',
  title: 'Точка названа каналом',
  at: '2026-12-03T01:40:00+03:00',
  state: 'открыта',
  closing: 'answer',
}

function setup(finding: Finding = OPEN, result: AnswerResult = null) {
  const user = userEvent.setup()
  const onAnswer = vi.fn<(state: Finding['state'], why: string) => Promise<AnswerResult>>(() =>
    Promise.resolve(result),
  )
  const view = render(<FindingAnswer finding={finding} onAnswer={onAnswer} />)
  return { user, onAnswer, ...view }
}

const reply = () => screen.getByRole('button', { name: 'Ответить' })
const why = () => screen.getByRole('textbox', { name: 'Почему' })

describe('FindingAnswer', () => {
  it('три ответа и «Почему»; без выбора ответ не уходит', async () => {
    const { user, onAnswer, container } = setup()
    expect(screen.getByRole('heading', { name: 'Ответ на находку', level: 3 })).toBeVisible()
    expect(screen.getByRole('group', { name: 'Ответ' })).toBeVisible()
    expect(screen.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual([
      'править',
      'принята',
      'ложная',
    ])
    await expectNoA11yViolations(container)

    await user.click(reply())

    expect(screen.getByRole('alert')).toHaveTextContent('Выберите ответ')
    expect(screen.getByRole('radio', { name: 'Нужна правка' })).toHaveFocus()
    expect(onAnswer).not.toHaveBeenCalled()
    await user.click(screen.getByRole('radio', { name: 'Нужна правка' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('«Нужна правка» — без причины', async () => {
    const { user, onAnswer } = setup()

    await user.click(screen.getByRole('radio', { name: 'Нужна правка' }))
    await user.click(reply())

    expect(onAnswer).toHaveBeenCalledWith('править', '')
  })

  it('«Так задумано» и «Находка ложная» — только с причиной', async () => {
    const { user, onAnswer } = setup()

    await user.click(screen.getByRole('radio', { name: 'Так задумано' }))
    await user.click(reply())

    expect(why()).toHaveFocus()
    expect(why()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Напишите почему: без этого ответ не записать')).toBeVisible()
    expect(onAnswer).not.toHaveBeenCalled()

    await user.type(why(), '  ')
    expect(why()).not.toHaveAttribute('aria-invalid', 'true')
    await user.click(screen.getByRole('radio', { name: 'Находка ложная' }))
    await user.click(reply())
    expect(onAnswer).not.toHaveBeenCalled()

    await user.type(why(), 'Так назвал владелец ')
    await user.click(reply())
    expect(onAnswer).toHaveBeenCalledWith('ложная', 'Так назвал владелец')
  })

  it('ответ записан: выбор и причина только читаются, «Отменить» на месте «Ответить» снимает ответ', async () => {
    const { user, onAnswer } = setup({
      ...OPEN,
      state: 'принята',
      decided: { by: 'Аналитик', at: 'вчера', why: 'Так назвал владелец' },
    })

    expect(screen.getByRole('radio', { name: 'Так задумано' })).toBeChecked()
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled()
    expect(why()).toHaveValue('Так назвал владелец')
    expect(why()).toHaveAttribute('readonly')
    expect(screen.getByRole('status')).toHaveTextContent('Аналитик, вчера')
    expect(screen.queryByRole('button', { name: 'Ответить' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Отменить' }))

    expect(onAnswer).toHaveBeenCalledWith('открыта', '')
  })

  it('ответ записали в другом окне — после «Отменить» в черновике его выбор и причина', async () => {
    const { user, onAnswer, rerender } = setup()
    const decided: Finding = {
      ...OPEN,
      state: 'ложная',
      decided: { by: 'Аналитик', at: 'вчера', why: 'Правило не для этой карты' },
    }
    rerender(<FindingAnswer finding={decided} onAnswer={onAnswer} />)

    await user.click(screen.getByRole('button', { name: 'Отменить' }))
    expect(onAnswer).toHaveBeenCalledWith('открыта', '')
    rerender(<FindingAnswer finding={OPEN} onAnswer={onAnswer} />)

    await waitFor(() => expect(screen.getByRole('radio', { name: 'Находка ложная' })).toBeChecked())
    expect(why()).toHaveValue('Правило не для этой карты')
  })

  it('пока ответ пишется, кнопка ждёт', async () => {
    const user = userEvent.setup()
    const { promise, resolve } = Promise.withResolvers<AnswerResult>()
    const onAnswer = vi.fn(() => promise)
    render(<FindingAnswer finding={OPEN} onAnswer={onAnswer} />)

    await user.click(screen.getByRole('radio', { name: 'Нужна правка' }))
    await user.click(reply())

    expect(reply()).toHaveAttribute('aria-disabled', 'true')
    resolve(null)
    await waitFor(() => expect(reply()).not.toHaveAttribute('aria-disabled'))
  })

  it('ответ не записан — причина словами сервера и «Повторить»', async () => {
    const { user, onAnswer } = setup(OPEN, { detail: 'Нет подписи.' })

    await user.click(screen.getByRole('radio', { name: 'Нужна правка' }))
    await user.click(reply())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Ошибка')
    expect(alert).toHaveTextContent('Нет подписи.')
    onAnswer.mockResolvedValueOnce(null)
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(onAnswer).toHaveBeenNthCalledWith(2, 'править', '')
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('не снялся ответ — «Повторить» снимает его снова; причины от сервера нет — только слово', async () => {
    const { user, onAnswer } = setup(
      { ...OPEN, state: 'править', decided: { by: 'Аналитик', at: 'вчера' } },
      { detail: undefined },
    )

    await user.click(screen.getByRole('button', { name: 'Отменить' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/^ОшибкаПовторить$/)

    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(onAnswer).toHaveBeenNthCalledWith(2, 'открыта', '')
  })
})

// Находка в списке меняется после записи ответа, как в кеше запросов.
function Live() {
  const [finding, setFinding] = useState(OPEN)
  return (
    <FindingAnswer
      finding={finding}
      onAnswer={(state, why) => {
        const { decided: _decided, ...rest } = finding
        setFinding(
          state === 'открыта'
            ? { ...rest, state }
            : { ...rest, state, decided: { by: 'Я', at: 'сейчас', ...(why && { why }) } },
        )
        return Promise.resolve(null)
      }}
    />
  )
}

describe('FindingAnswer в списке', () => {
  it('ответ записан — только читается; «Отменить» возвращает его в черновик целым', async () => {
    const user = userEvent.setup()
    render(<Live />)

    await user.click(screen.getByRole('radio', { name: 'Так задумано' }))
    await user.type(why(), 'Так назвал владелец')
    await user.click(reply())

    expect(await screen.findByRole('button', { name: 'Отменить' })).toBeVisible()
    expect(screen.getByRole('radio', { name: 'Так задумано' })).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Я, сейчас')

    await user.click(screen.getByRole('button', { name: 'Отменить' }))

    expect(await screen.findByRole('button', { name: 'Ответить' })).toBeVisible()
    expect(screen.getByRole('radio', { name: 'Так задумано' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Так задумано' })).toBeEnabled()
    expect(why()).toHaveValue('Так назвал владелец')
    expect(why()).not.toHaveAttribute('readonly')
    expect(screen.getByRole('status')).toHaveTextContent('')
  })
})
