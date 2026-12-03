// Находки карт-примеров по «org/карта»: итог проверки карты утилитой слоя, прогоны смыслового аудита по лучам и находки
// обоих родов — открытые, ошибка проверки, правило с действием и находка аудита с ответом.
export interface SeedFinding {
  kind: 'audit' | 'check'
  code: string
  ref: string
  field?: string
  audit: string
  lens: string
  severity: 'ошибка' | 'предупреждение' | 'подсказка'
  title: string
  risk?: string
  suggestion?: string
  evidence?: string
  at: string
  state: 'открыта' | 'править' | 'принята' | 'ложная'
  decided?: { by: string; at: string; why?: string }
  closing: 'answer' | 'fix' | 'act'
}

export interface SeedFindings {
  check?: { checked_at: string; revision: number }
  audits: { audit: string; lens: string; at: string }[]
  findings: SeedFinding[]
}

const CHECKED = '2026-12-03T01:41:07Z'
const AUDITED = '2026-12-03T01:40:00+03:00'

export const FINDING_SEEDS: Readonly<Record<string, SeedFindings>> = {
  'clinic/zapis-k-vrachu': {
    check: { checked_at: CHECKED, revision: 12 },
    audits: [
      { audit: 'xpm-audit', lens: 'point-cut', at: AUDITED },
      { audit: 'xpm-audit', lens: 'barriers', at: AUDITED },
    ],
    findings: [
      {
        kind: 'check',
        code: 'XPM-E07',
        ref: 'xpm:point:zapis-k-vrachu/14',
        audit: 'xpm.py',
        lens: 'check',
        severity: 'ошибка',
        title: 'XPM-E07 точка 14: выход «результат» не уходит ни в одну точку',
        at: CHECKED,
        state: 'открыта',
        closing: 'fix',
      },
      {
        kind: 'check',
        code: 'XPM-W12',
        ref: 'xpm:point:zapis-k-vrachu/8',
        audit: 'xpm.py',
        lens: 'check',
        severity: 'предупреждение',
        title: 'XPM-W12 точка 8: у точки нет барьеров — проверьте, что их правда нет',
        at: CHECKED,
        state: 'открыта',
        closing: 'answer',
      },
      {
        kind: 'audit',
        code: 'XPM-A12',
        ref: 'xpm:point:zapis-k-vrachu/3',
        field: 'name',
        audit: 'xpm-audit',
        lens: 'point-cut',
        severity: 'предупреждение',
        title: 'Имя точки называет канал, а не шаг процесса',
        risk: 'Участники встречи спорят о телефоне, а не о том, что пациент делает',
        suggestion: 'Назовите шаг делом пациента, канал оставьте плашкой',
        evidence: 'Слова регистратуры на встрече: звонят, когда сайт не дал записаться',
        at: AUDITED,
        state: 'открыта',
        closing: 'answer',
      },
      {
        kind: 'check',
        code: 'CTX-L02',
        ref: 'xpm:lane:zapis-k-vrachu/patient',
        audit: 'xpm.py',
        lens: 'check',
        severity: 'подсказка',
        title: 'CTX-L02 дорожка patient: у связи с сегментом нет пояснения',
        at: CHECKED,
        state: 'открыта',
        closing: 'act',
      },
      {
        kind: 'audit',
        code: 'XPM-A05',
        ref: 'xpm:point:zapis-k-vrachu/7.1',
        audit: 'xpm-audit',
        lens: 'barriers',
        severity: 'подсказка',
        title: 'У ответа на напоминание нет барьера «не дозвонились»',
        risk: 'Неявка пациента не видна на карте',
        suggestion: 'Добавьте барьер или отметьте, что его нет',
        evidence: 'Карта, точка 7.1',
        at: AUDITED,
        state: 'принята',
        decided: {
          by: 'Аналитик',
          at: '2026-12-03T02:10:00+03:00',
          why: 'Напоминание — смс без ответа',
        },
        closing: 'answer',
      },
    ],
  },
}
