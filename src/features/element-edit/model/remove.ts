import { useEffect, useEffectEvent } from 'react'
import type { MapElement } from '@/entities/xpm-map'
import { t } from '@/shared/i18n'
import { showToast } from '@/shared/ui/toast'
import { removeDraft } from '../lib/fields'
import { useMapEdit } from './map-edit'

// Удаление выбранного узла — «Удалить» в «Ещё» и Delete. Узел уходит с карты вместе с линиями, панель уходит с него
// раньше ответа сервера; удаление живёт уведомлением с «Отменить» до закрытия. Удалять нечего или карту только
// читают — null.
export function useRemoveNode(element: MapElement | null, leave: () => void) {
  const edit = useMapEdit()
  if (!edit?.editable || !element || !('node' in element)) return null
  const { kind, node } = element
  return async () => {
    leave()
    const result = await edit.record(removeDraft(edit.map, kind, node.id))
    if (!result) return
    const undo = async () => {
      const failure = await edit.undo(result.n)
      if (failure === 'undo-unavailable' || failure === 'changed') {
        showToast(t('karta.element.undo-unavailable.toast'))
      }
    }
    showToast(t('karta.element.element-removed.toast', { kind }), {
      label: t('karta.element.element-removed-undo.action'),
      run: () => void undo(),
    })
  }
}

// Клавиши, которые поле ввода оставляет себе.
const FIELDS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (FIELDS.has(target.tagName) || target.isContentEditable)

// Delete удаляет выбранный знак без окна; в поле ввода клавиша у поля.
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
