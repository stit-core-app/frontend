import { t } from '@/shared/i18n'
import { Icon } from '@/shared/ui/icon'
import { IconButton } from '@/shared/ui/icon-button'
import { FIELD_X, FIELD_Y } from '../lib/zoom'
import { useStartHint } from '../model/start-hint'
import './start-hint.css'

// Просвет между подсказкой и верхом карты, px экрана: первый вид оставляет над картой её высоту и его.
export const HINT_GAP = 12

// Подсказка у начала карты — плашка на листе над левым верхним углом карты. Угол карты при любом масштабе стоит в
// FIELD_X, FIELD_Y листа, поэтому она едет с картой, а размер у неё — интерфейса. Не окно: знаков не закрывает, фокус
// и Esc не забирает; закрывает её только крестик.
export function StartHint() {
  const close = useStartHint((state) => state.close)
  const key = t('karta.karta-processa.start-hint-key.hint')
  // Клавиша — часть строки до тире: она ярче остального.
  const cut = key.indexOf(' — ')
  return (
    <div role="note" className="xpm-start-hint" style={{ left: FIELD_X, top: FIELD_Y - HINT_GAP }}>
      <p>{t('karta.karta-processa.start-hint-point.hint')}</p>
      <p>{t('karta.karta-processa.start-hint-line.hint')}</p>
      <p>
        {cut > 0 ? (
          <>
            <kbd>{key.slice(0, cut)}</kbd>
            {key.slice(cut)}
          </>
        ) : (
          key
        )}
      </p>
      <span className="xpm-start-hint-close">
        <IconButton
          size="sm"
          label={t('karta.karta-processa.start-hint-close.tooltip')}
          onClick={close}
        >
          <Icon size="sm">
            <path d="M18 6l-12 12M6 6l12 12" />
          </Icon>
        </IconButton>
      </span>
    </div>
  )
}
