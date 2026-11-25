// Законно: сущность берёт соседа через его @x-файл.
import type { User } from '@/entities/user/@x/todo'

export type Owner = Pick<User, 'id'>
