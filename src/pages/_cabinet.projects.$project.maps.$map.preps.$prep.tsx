import { createFileRoute } from '@tanstack/react-router'
import { ScreenStub } from '@/shared/ui/screen-stub'

export const Route = createFileRoute('/_cabinet/projects/$project/maps/$map/preps/$prep')({
  staticData: { section: 'files' },
  component: () => <ScreenStub title="Подготовка к встрече" />,
})
