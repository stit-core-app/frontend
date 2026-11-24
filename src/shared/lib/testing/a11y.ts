import axe from 'axe-core'

// axe по разметке компонента. Контраст выключен: в happy-dom нет раскладки и вычисленных стилей, правило
// color-contrast там не считает контраст (а на <select> с вариантами в happy-dom 16 уходит в бесконечный
// цикл) — контраст судит браузерный набор e2e.
export async function expectNoA11yViolations(container: Element): Promise<void> {
  const { violations } = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  })
  const report = violations.map(
    (v) => `${v.id}: ${v.help}\n  ${v.nodes.map((n) => n.html).join('\n  ')}`,
  )
  expect(report, 'нарушения доступности (axe)').toEqual([])
}
