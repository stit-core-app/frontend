import { createContext, useContext } from 'react'

// Сколько пикселей окна карты справа закрывает панель, пока окно не ужалось: слоям окна видна часть левее неё.
export const WindowCover = createContext(0)

export const useWindowCover = () => useContext(WindowCover)
