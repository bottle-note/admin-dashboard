/**
 * 시나리오 질문 하나를 고칠 때의 폼 모델과 정의(definition) 변환 규칙
 * - 질문 Dialog는 질문 하나만 고치고, 저장할 때 정의 전체를 다시 만들어 보낸다
 * - 새 단계·질문·분기에는 음수 임시 ID를 주고, 서버가 저장하면서 실제 ID를 발급한다
 * - 분기가 없으면 "다음 단계로"(규칙 없음)이고, 분기가 있으면 마지막에 "그 외"(ALWAYS)를 둔다
 */

import { z } from 'zod';

import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';
import type {
  AlcoholScenarioQuestion,
  AlcoholScenarioTransition,
  ScenarioChoice,
  ScenarioDefinition,
  ScenarioSource,
} from '@/types/api/alcohol-scenario.api';

import { orderedQuestions } from './scenario-outline';

export const NEXT = 'NEXT';
export const END = 'END';
export const NEW_STAGE = 'new';

export type KnownChoice = { value: string; label: string };

export const questionFormSchema = z
  .object({
    title: z.string().trim().min(1, '질문 문구를 입력하세요.').max(200, '200자 이내로 입력하세요.'),
    source: z.string().min(1, '묻는 것을 고르세요.'),
    stage: z.string().min(1),
    allowAny: z.boolean(),
    numeric: z.boolean(),
    choices: z.array(
      z.object({ id: z.string(), value: z.string(), label: z.string(), used: z.boolean() })
    ),
    min: z.string(),
    max: z.string(),
    rules: z.array(
      z.object({
        id: z.number(),
        operator: z.enum(['EQ', 'GTE', 'LTE']),
        value: z.string(),
        target: z.string(),
      })
    ),
    next: z.string(),
  })
  .superRefine((form, ctx) => {
    const used = form.choices.filter((c) => c.used);
    // 분기에 쓰인 보기를 끈 경우를 먼저 알려 준다. 보기를 모두 끈 경우보다 원인이 분명하다.
    if (
      form.rules.some((r) => r.operator === 'EQ' && r.value && !used.some((c) => c.id === r.value))
    )
      ctx.addIssue({
        code: 'custom',
        path: ['choices'],
        message: '분기에 쓰인 보기는 끌 수 없어요.',
      });
    else if (form.numeric) {
      const [min, max] = [Number(form.min), Number(form.max)];
      if (!form.min.trim() || !form.max.trim() || !Number.isFinite(min) || !Number.isFinite(max))
        ctx.addIssue({ code: 'custom', path: ['min'], message: '최소·최대를 숫자로 입력하세요.' });
      else if (min > max)
        ctx.addIssue({ code: 'custom', path: ['min'], message: '최대는 최소 이상이어야 해요.' });
    } else if (form.source && !used.length) {
      ctx.addIssue({ code: 'custom', path: ['choices'], message: '보기를 하나 이상 사용하세요.' });
    } else if (used.some((c) => !c.label.trim())) {
      ctx.addIssue({ code: 'custom', path: ['choices'], message: '보이는 문구를 입력하세요.' });
    }
    const seen = new Set<string>();
    form.rules.forEach((rule, index) => {
      if (!rule.value.trim() || !rule.target)
        ctx.addIssue({
          code: 'custom',
          path: ['rules', index],
          message: '분기의 조건과 다음 질문을 고르세요.',
        });
      else if (rule.operator !== 'EQ' && !Number.isFinite(Number(rule.value)))
        ctx.addIssue({ code: 'custom', path: ['rules', index], message: '숫자를 입력하세요.' });
      const key = `${rule.operator}:${rule.value}`;
      if (seen.has(key))
        ctx.addIssue({ code: 'custom', path: ['rules', index], message: '같은 조건이 있어요.' });
      seen.add(key);
    });
  });

export type QuestionForm = z.infer<typeof questionFormSchema>;

export function sourceOf(question: AlcoholScenarioQuestion) {
  return question.sourceKind === 'ATTRIBUTE'
    ? `attribute:${question.attributeId}`
    : question.sourceKind;
}

export function parseSource(source: string): { kind: ScenarioSource; attributeId: number | null } {
  if (source.startsWith('attribute:'))
    return { kind: 'ATTRIBUTE', attributeId: Number(source.split(':')[1]) };
  return { kind: source as ScenarioSource, attributeId: null };
}

export function isNumericSource(source: string, attributes: AlcoholAttribute[]) {
  const { kind, attributeId } = parseSource(source);
  if (kind === 'ABV') return true;
  const attribute = attributes.find((a) => a.id === attributeId);
  return attribute?.datatype === 'INT' || attribute?.datatype === 'DOUBLE';
}

/** 묻는 것에 따라 고를 수 있는 보기. 숫자 범위 질문은 보기가 없다 */
export function knownChoicesOf(
  source: string,
  attributes: AlcoholAttribute[],
  base: { categories: KnownChoice[]; tastingGroups: KnownChoice[] }
): KnownChoice[] {
  const { kind, attributeId } = parseSource(source);
  if (kind === 'CATEGORY') return base.categories;
  if (kind === 'TASTING_GROUP') return base.tastingGroups;
  const attribute = attributes.find((a) => a.id === attributeId);
  if (!attribute) return [];
  if (attribute.datatype === 'BOOLEAN')
    return [
      { value: 'true', label: '예' },
      { value: 'false', label: '아니오' },
    ];
  if (attribute.datatype !== 'STRING') return [];
  return (attribute.allowedValues ?? []).map((value) => ({ value, label: value }));
}

/** 알려진 보기 목록에 지금 질문의 보기(사용 중)를 겹친다. 목록 밖 예전 값도 사용 중으로 남긴다 */
export function choiceRows(
  known: KnownChoice[],
  current: ScenarioChoice[] | null | undefined,
  allUsed = false
) {
  const existing = current ?? [];
  const rows = known.map((item) => {
    const found = existing.find((c) => String(c.value) === item.value);
    return found
      ? { id: found.id, value: item.value, label: found.label, used: true }
      : { id: crypto.randomUUID(), value: item.value, label: item.label, used: allUsed };
  });
  const outside = existing
    .filter((c) => !known.some((item) => item.value === String(c.value)))
    .map((c) => ({ id: c.id, value: String(c.value), label: c.label, used: true }));
  return [...rows, ...outside];
}

export function toQuestionForm(
  definition: ScenarioDefinition,
  question: AlcoholScenarioQuestion | null,
  known: (source: string) => KnownChoice[]
): QuestionForm {
  if (!question)
    return {
      title: '',
      source: '',
      stage: NEW_STAGE,
      allowAny: true,
      numeric: false,
      choices: [],
      min: '',
      max: '',
      rules: [],
      next: NEXT,
    };
  const source = sourceOf(question);
  const rules = definition.transitions
    .filter((t) => t.fromQuestionId === question.id)
    .sort((a, b) => a.priority - b.priority);
  const always = rules.find((t) => t.predicate.operator === 'ALWAYS');
  return {
    title: question.title,
    source,
    stage: String(question.stageId),
    allowAny: question.inputConfig.allowAny,
    numeric: question.inputKind === 'NUMBER_RANGE',
    choices: choiceRows(known(source), question.inputConfig.choices),
    min: String(question.inputConfig.min ?? ''),
    max: String(question.inputConfig.max ?? ''),
    rules: rules
      .filter((t) => t.predicate.operator !== 'ALWAYS')
      .map((t) => ({
        id: t.id,
        operator: t.predicate.operator as 'EQ' | 'GTE' | 'LTE',
        value: String(t.predicate.value ?? ''),
        target: targetValue(t),
      })),
    next: always ? targetValue(always) : NEXT,
  };
}

const targetValue = (t: AlcoholScenarioTransition) =>
  t.targetKind === 'END' ? END : String(t.targetQuestionId);

function allocator(definition: ScenarioDefinition) {
  let next =
    Math.min(
      0,
      ...definition.stages.map((s) => s.id),
      ...definition.questions.map((q) => q.id),
      ...definition.transitions.map((t) => t.id)
    ) - 1;
  return () => next--;
}

const positionOf = (definition: ScenarioDefinition, stageId: number) =>
  definition.stages.find((s) => s.id === stageId)?.position ?? 0;

/** 질문이 있는 단계 중 바로 뒤 단계의 첫 질문. 없으면 null(끝) */
function nextStageFirst(definition: ScenarioDefinition, stageId: number) {
  const position = positionOf(definition, stageId);
  return (
    orderedQuestions(definition).find((q) => positionOf(definition, q.stageId) > position) ?? null
  );
}

function dropEmptyStages(definition: ScenarioDefinition): ScenarioDefinition {
  return {
    ...definition,
    stages: definition.stages.filter((s) => definition.questions.some((q) => q.stageId === s.id)),
  };
}

/** 고른 단계보다 뒤 단계에 있는 질문(다음 질문 후보) */
export function laterQuestions(definition: ScenarioDefinition, stage: string, selfId?: number) {
  if (stage === NEW_STAGE) return [];
  const position = positionOf(definition, Number(stage));
  return orderedQuestions(definition).filter(
    (q) => q.id !== selfId && positionOf(definition, q.stageId) > position
  );
}

export function applyQuestion(
  definition: ScenarioDefinition,
  form: QuestionForm,
  questionId: number | null,
  attributes: AlcoholAttribute[]
): ScenarioDefinition {
  const alloc = allocator(definition);
  const stages = [...definition.stages];
  let stageId = Number(form.stage);
  if (form.stage === NEW_STAGE) {
    stageId = alloc();
    stages.push({ id: stageId, position: Math.max(0, ...stages.map((s) => s.position)) + 1 });
  }
  const id = questionId ?? alloc();
  const previous = definition.questions.find((q) => q.id === id);
  const { kind, attributeId } = parseSource(form.source);
  const attribute = attributes.find((a) => a.id === attributeId);
  const branchOrder =
    previous && previous.stageId === stageId
      ? previous.branchOrder
      : Math.max(
          0,
          ...definition.questions.filter((q) => q.stageId === stageId).map((q) => q.branchOrder)
        ) + 1;
  const question: AlcoholScenarioQuestion = {
    id,
    stageId,
    branchOrder,
    title: form.title.trim(),
    sourceKind: kind,
    attributeId,
    inputKind: form.numeric ? 'NUMBER_RANGE' : 'SINGLE_CHOICE',
    inputConfig: form.numeric
      ? {
          allowAny: form.allowAny,
          min: Number(form.min),
          max: Number(form.max),
          step: previous?.inputConfig.step ?? 1,
          unit: attribute?.unit ?? (kind === 'ABV' ? '%' : null),
        }
      : {
          allowAny: form.allowAny,
          choices: form.choices
            .filter((c) => c.used)
            .map((c) => ({
              id: c.id,
              label: c.label.trim(),
              value: attribute?.datatype === 'BOOLEAN' ? c.value === 'true' : c.value,
            })),
        },
  };
  const questions = previous
    ? definition.questions.map((q) => (q.id === id ? question : q))
    : [...definition.questions, question];
  let next: ScenarioDefinition = dropEmptyStages({ ...definition, stages, questions });

  const target = (value: string) => {
    if (value === END) return { targetKind: 'END' as const, targetQuestionId: null };
    if (value === NEXT) {
      const first = nextStageFirst(next, stageId);
      return first
        ? { targetKind: 'QUESTION' as const, targetQuestionId: first.id }
        : { targetKind: 'END' as const, targetQuestionId: null };
    }
    return { targetKind: 'QUESTION' as const, targetQuestionId: Number(value) };
  };
  const own: AlcoholScenarioTransition[] = form.rules.map((rule, index) => ({
    id: rule.id > 0 ? rule.id : alloc(),
    fromQuestionId: id,
    priority: index + 1,
    predicate: {
      operator: rule.operator,
      value: rule.operator === 'EQ' ? rule.value : Number(rule.value),
    },
    ...target(rule.target),
  }));
  if (own.length || form.next !== NEXT) {
    const always = definition.transitions.find(
      (t) => t.fromQuestionId === id && t.predicate.operator === 'ALWAYS'
    );
    own.push({
      id: always?.id ?? alloc(),
      fromQuestionId: id,
      priority: own.length + 1,
      predicate: { operator: 'ALWAYS' },
      ...target(form.next),
    });
  }
  next = {
    ...next,
    transitions: [...definition.transitions.filter((t) => t.fromQuestionId !== id), ...own],
    startQuestionId: definition.startQuestionId ?? id,
  };
  return next;
}

export function removeQuestion(definition: ScenarioDefinition, id: number): ScenarioDefinition {
  const remaining = dropEmptyStages({
    ...definition,
    questions: definition.questions.filter((q) => q.id !== id),
  });
  const transitions = definition.transitions
    .filter((t) => t.fromQuestionId !== id)
    .flatMap((t) => {
      if (t.targetQuestionId !== id) return [t];
      // 지운 질문으로 가던 "그 외"는 바로 뒤 단계 첫 질문(없으면 끝)으로 잇고, 조건 분기는 지운다.
      if (t.predicate.operator !== 'ALWAYS') return [];
      const from = remaining.questions.find((q) => q.id === t.fromQuestionId);
      const first = from ? nextStageFirst(remaining, from.stageId) : null;
      return [
        first
          ? { ...t, targetKind: 'QUESTION' as const, targetQuestionId: first.id }
          : { ...t, targetKind: 'END' as const, targetQuestionId: null },
      ];
    });
  return {
    ...remaining,
    transitions,
    startQuestionId:
      definition.startQuestionId === id
        ? (orderedQuestions(remaining)[0]?.id ?? null)
        : definition.startQuestionId,
  };
}
