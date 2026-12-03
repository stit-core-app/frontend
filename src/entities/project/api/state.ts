import { apiClient } from '@/shared/api'

// Архив проекта — только на этом устройстве: бэкенд меняет состояние проекта, кабинет перечитывает списки.
export async function changeProjectState(id: string, state: 'active' | 'archived'): Promise<void> {
  await apiClient.post(`/projects/${encodeURIComponent(id)}/state`, { body: { state } })
}
