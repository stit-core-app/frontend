// Реэкспорт вверх по слоям Steiger импортом не считает: правило реэкспорта ловит каждую форму.

export type { Credentials } from '@/features/auth'
export * from '@/features/auth'
export { LoginForm } from '@/features/auth'
export { LoginForm as Relative } from '../../../features/auth'
