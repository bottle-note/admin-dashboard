/**
 * 시나리오 질문 목록에 쓰는 표시 규칙
 */

import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';
import type {
  AlcoholScenarioQuestion,
  AlcoholScenarioTransition,
  ScenarioDefinition,
} from '@/types/api/alcohol-scenario.api';

const BASE_SOURCES = { CATEGORY: '위스키 종류', TASTING_GROUP: '향 그룹', ABV: '도수' } as const;

/** 단계 → branchOrder 순으로 정렬한 질문과 화면 번호 */
export function orderedQuestions(definition: ScenarioDefinition) {
  const stageOrder = new Map(definition.stages.map((stage) => [stage.id, stage.position]));
  return [...definition.questions].sort(
    (a, b) =>
      (stageOrder.get(a.stageId) ?? 0) - (stageOrder.get(b.stageId) ?? 0) ||
      a.branchOrder - b.branchOrder
  );
}

export function sourceLabel(question: AlcoholScenarioQuestion, attributes: AlcoholAttribute[]) {
  if (question.sourceKind === 'ATTRIBUTE')
    return attributes.find((item) => item.id === question.attributeId)?.displayName ?? '속성';
  return BASE_SOURCES[question.sourceKind];
}

export function ruleSummary(
  question: AlcoholScenarioQuestion,
  transitions: AlcoholScenarioTransition[],
  numberOf: (questionId: number) => number | undefined
) {
  const rules = transitions
    .filter((t) => t.fromQuestionId === question.id)
    .sort((a, b) => a.priority - b.priority);
  if (!rules.length) return '다음 단계로';
  return rules
    .map((rule) => {
      const target =
        rule.targetKind === 'END' ? '끝' : String(numberOf(rule.targetQuestionId ?? -1) ?? '?');
      const { operator, value } = rule.predicate;
      const condition =
        operator === 'ALWAYS'
          ? rules.length > 1
            ? '그 외'
            : ''
          : operator === 'EQ'
            ? (question.inputConfig.choices?.find((c) => c.id === value)?.label ?? String(value))
            : `${value} ${operator === 'GTE' ? '이상' : '이하'}`;
      return `${condition ? `${condition} ` : ''}→ ${target}`;
    })
    .join(' · ');
}
