import { createFileRoute } from '@tanstack/react-router'
import { ScreenStub } from '@/shared/ui/screen-stub'

export const Route = createFileRoute('/_cabinet/learning')({
  staticData: { section: 'help' },
  component: () => <ScreenStub title="База знаний" />,
})
