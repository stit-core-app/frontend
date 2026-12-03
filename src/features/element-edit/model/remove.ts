import { useEffect, useEffectEvent } from 'react'
import type { ChangeDraft } from '@/entities/change'
import type { ElementKind, MapElement, XpmLink } from '@/entities/xpm-map'
import { type TextKey, t } from '@/shared/i18n'
import { showToast } from '@/shared/ui/toast'
import { cutDraft, removeDraft } from '../lib/fields'
import { type MapEdit, useMapEdit } from './map-edit'

// Строки уведомлений об удалении — у каждого экрана свои: панель элемента и холст.
const WORDS = {
  element: {
    removed: 'karta.element.element-removed.toast',
    undo: 'karta.element.element-removed-undo.action',
    late: 'karta.element.undo-unavailable.toast',
  },
  holst: {
    removed: 'karta.holst.element-removed.toast',
    undo: 'karta.holst.element-removed-undo.action',
    late: 'karta.holst.undo-unavailable.toast',
  },
} as const satisfies Record<string, Record<string, TextKey>>

// Удаление выбранного узла — «Удалить» у знака и в «Ещё», Delete. Узел уходит с карты вместе с линиями, выбор уходит с
// него раньше ответа сервера; удаление живёт уведомлением с «Отменить» до закрытия. Удалять нечего или карту только
// читают — null.
export function useRemoveNode(
  element: MapElement | null,
  leave: () => void,
  screen: keyof typeof WORDS = 'element',
) {
  const edit = useMapEdit()
  if (!edit?.editable || !element || !('node' in element)) return null
  const { kind, node } = element
  return removal(edit, removeDraft(edit.map, kind, node.id), kind, WORDS[screen], leave)
}

// Снять выбранную линию — «Удалить» в «Ещё» панели линии и Delete: остальные линии карты остаются, как были.
export function useRemoveLink(
  element: MapElement | null,
  links: readonly XpmLink[] | undefined,
  leave: () => void,
) {
  const edit = useMapEdit()
  if (!edit?.editable || element?.kind !== 'link' || !links) return null
  return removal(edit, cutDraft(edit.map, links, element.link), 'link', WORDS.element, leave)
}

function removal(
  edit: MapEdit,
  draft: ChangeDraft,
  kind: ElementKind,
  words: (typeof WORDS)[keyof typeof WORDS],
  leave: () => void,
) {
  return async () => {
    leave()
    const result = await edit.record(draft)
    if (!result) return
    const undo = async () => {
      const failure = await edit.undo(result.n)
      if (failure === 'undo-unavailable' || failure === 'changed') showToast(t(words.late))
    }
    showToast(t(words.removed, { kind }), { label: t(words.undo), run: () => void undo() })
  }
}

// Клавиши, которые поле ввода оставляет себе.
const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (FIELDS.has(target.tagName) || target.isContentEditable)

// Delete удаляет выбранный знак или линию без окна; в поле ввода клавиша у поля.
export function useRemoveKey(remove: (() => Promise<void>) | null) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const bare = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
    if (event.key !== 'Delete' || !bare || !remove || typing(event.target)) return
    event.preventDefault()
    void remove()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [])
}
