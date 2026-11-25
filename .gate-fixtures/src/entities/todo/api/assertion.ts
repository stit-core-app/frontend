import { apiClient } from '@/shared/api'
import type { Todo } from '../model/schema'

export async function unvalidated(): Promise<Todo[]> {
  return (await apiClient.get('/v1/todos')) as Todo[]
}
