// Тот же vitest.config.ts репо — окружение, setupFiles и проверки прогона; тесты — фикстуры, исход — в json.
import config from '../vitest.config.ts'

export default {
  ...config,
  test: {
    ...config.test,
    include: ['.gate-fixtures/tests/*.test.ts'],
    reporters: [...config.test.reporters, 'json'],
  },
}
