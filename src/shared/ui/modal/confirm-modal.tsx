import type { ReactNode } from 'react'
import { Button } from '@/shared/ui/button'
import { Modal } from './modal'

interface ConfirmModalProps {
  open: boolean
  // Называет действие и объект: «Удалить карту».
  title: string
  // Что случится и как вернуть — отдельными абзацами <p>.
  children: ReactNode
  // Главная кнопка, справа: результат действия — «Удалить карту» — или безопасный выбор — «Остаться».
  confirm: string
  onConfirm: () => void
  // Вторая кнопка, слева: «Отмена» или «Уйти без правки».
  cancel: string
  onCancel: () => void
  // Esc — по умолчанию то же, что вторая кнопка.
  onClose?: (() => void) | undefined
  // Чья кнопка берёт фокус: по умолчанию вторая — Enter по привычке не сделает необратимого.
  focus?: 'confirm' | 'cancel'
}

// Подтверждение — для редкого действия, которое отменой не вернуть. Опасное — тушью, как любое главное: его защищают
// слово в заголовке и на кнопке и само подтверждение.
export function ConfirmModal({
  open,
  title,
  children,
  confirm,
  onConfirm,
  cancel,
  onCancel,
  onClose = onCancel,
  focus = 'cancel',
}: ConfirmModalProps) {
  const auto = (own: 'confirm' | 'cancel') => (focus === own ? { 'data-autofocus': '' } : {})
  return (
    <Modal
      open={open}
      title={title}
      width="confirm"
      describe
      onClose={onClose}
      footer={
        <>
          <Button onClick={onCancel} {...auto('cancel')}>
            {cancel}
          </Button>
          <Button variant="primary" onClick={onConfirm} {...auto('confirm')}>
            {confirm}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 [&_p]:m-0">{children}</div>
    </Modal>
  )
}
