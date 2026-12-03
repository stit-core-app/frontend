import { create } from 'zustand'

// «Только карта»: шапка и разделы спрятаны, лист с картой — во всё окно. Включает кнопка островка, движение ведёт
// оболочка: «in» — лист раскрывается, «on» — раскрыт, «out» — складывается, «off» — обычная раскладка. С обновлением
// страницы признак пропадает.
export type OnlyMapStep = 'off' | 'in' | 'on' | 'out'

const useOnlyMapState = create<{ step: OnlyMapStep }>()(() => ({ step: 'off' }))

// Нажали посреди движения — оно идёт обратно с того же места.
export const setOnlyMap = (on: boolean) =>
  useOnlyMapState.setState(({ step }) => {
    if (on) return { step: step === 'on' ? 'on' : 'in' }
    return { step: step === 'off' ? 'off' : 'out' }
  })

// Движение дошло до конца: лист раскрыт или раскладка снова обычная.
export const settleOnlyMap = () =>
  useOnlyMapState.setState(({ step }) => {
    if (step === 'in') return { step: 'on' }
    if (step === 'out') return { step: 'off' }
    return { step }
  })

export const useOnlyMapStep = () => useOnlyMapState((state) => state.step)

// Шаг меняется: слушатель зовётся сразу, до новой отрисовки, — раскладка на экране ещё прежняя.
export const subscribeOnlyMap = (listener: () => void) => useOnlyMapState.subscribe(listener)

// Включено ли: и пока лист раскрывается.
export const useOnlyMap = () =>
  useOnlyMapState((state) => state.step === 'in' || state.step === 'on')
