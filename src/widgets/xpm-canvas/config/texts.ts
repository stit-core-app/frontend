import { type MessageValues, message } from '@/shared/lib'

// Строки холста из реестра текстов кабинета (screens/web/texts.md стратегии) — по их ключам.
const TEXTS = {
  'karta.holst.tools.aria': 'Инструменты карты',
  'karta.dvizhenie-po-karte.zoom-out.tooltip': 'Отдалить',
  'karta.dvizhenie-po-karte.zoom-out-limit.tooltip': 'Это самый мелкий масштаб — {scale} %',
  'karta.dvizhenie-po-karte.zoom-in.tooltip': 'Приблизить',
  'karta.dvizhenie-po-karte.zoom-in-limit.tooltip': 'Это самый крупный масштаб — {scale} %',
  'karta.dvizhenie-po-karte.scale.status': '{scale} %',
  'karta.dvizhenie-po-karte.whole-map.action': 'Вся карта',
  'karta.pravka-karty.mode-cancel.action': 'Отмена',
} as const

export type TextKey = keyof typeof TEXTS

export const say = (key: TextKey, values?: MessageValues) => message(TEXTS[key], values)
