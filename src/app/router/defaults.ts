import { PendingScreen } from '@/widgets/app-shell'

// Настройки роутера кабинета, общие с renderApp тестов: без них тесты видели бы не тот кабинет.
export const routerDefaults = {
  defaultPendingComponent: PendingScreen,
}
