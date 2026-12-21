/**
 * 시나리오 미리보기 (저장본 기준)
 * - 경로에 있는 질문마다 답을 고르면 추천 후보를 다시 찾는다. 앞 답을 바꾸면 서버가 뒤 답을 정리한다
 * - 후보가 0개가 되면 마지막으로 고른 질문을 짚고, 속성 질문이면 값 연결로 보낸다
 */

import { useState } from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAlcoholScenarioPreview } from '@/hooks/useAlcoholScenarios';
import { CATEGORY_GROUP_LABELS } from '@/types/api';
import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';
import type {
  AlcoholScenarioQuestion,
  ScenarioAnswer,
  ScenarioVersionDetail,
} from '@/types/api/alcohol-scenario.api';

import { orderedQuestions } from './scenario-outline';
import { relationsPath, UNGROUPED } from './attribute-value';

const ANY = '__any__';

export function ScenarioPreview({
  groupId,
  scenarioId,
  version,
  attributes,
}: {
  groupId: number;
  scenarioId: number;
  version: ScenarioVersionDetail;
  attributes: AlcoholAttribute[];
}) {
  const { definition } = version;
  const [input, setInput] = useState<{ answers: ScenarioAnswer[]; changedQuestionId?: number }>({
    answers: [],
  });
  const ready = definition.startQuestionId !== null && definition.questions.length > 0;
  const preview = useAlcoholScenarioPreview(
    groupId,
    scenarioId,
    version.version.id,
    { expectedLockVersion: version.version.lockVersion, ...input },
    ready
  );
  const ordered = orderedQuestions(definition);
  const numberOf = (id: number) => ordered.findIndex((q) => q.id === id) + 1;
  const result = preview.data?.pages[0]?.data;
  const answers = result?.answers ?? input.answers;
  const path = result?.path ?? (definition.startQuestionId ? [definition.startQuestionId] : []);
  const candidates = [
    ...new Map(
      (preview.data?.pages ?? [])
        .flatMap((p) => p.data.candidates.items)
        .map((c) => [c.alcoholId, c])
    ).values(),
  ];
  const total = result?.candidates.totalCount;

  const answer = (value: ScenarioAnswer) => {
    const index = answers.findIndex((a) => a.questionId === value.questionId);
    setInput({
      answers: index < 0 ? [...answers, value] : answers.map((a, i) => (i === index ? value : a)),
      changedQuestionId: index < 0 ? undefined : value.questionId,
    });
  };

  if (!ready)
    return (
      <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
        질문을 추가하면 미리볼 수 있어요.
      </p>
    );

  // 관계 탭은 그룹 속성 값만 조건으로 받으므로, 속성 질문에서 보기를 고른 답만 넘긴다.
  const relationConditions = answers.flatMap((a) => {
    const question = definition.questions.find((q) => q.id === a.questionId);
    const choice =
      a.kind === 'CHOICE' ? question?.inputConfig.choices?.find((c) => c.id === a.choiceId) : null;
    const attribute = attributes.find((item) => item.id === question?.attributeId);
    return question?.sourceKind === 'ATTRIBUTE' && attribute && choice
      ? [{ key: attribute.key, value: String(choice.value) }]
      : [];
  });
  const culprit = [...answers].reverse().find((a) => a.kind !== 'ANY');
  const culpritQuestion = definition.questions.find((q) => q.id === culprit?.questionId);
  const culpritAttribute = attributes.find((a) => a.id === culpritQuestion?.attributeId);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="rounded-lg border">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <h3 className="text-sm font-semibold">
            {total === undefined ? '후보' : `후보 ${total.toLocaleString()}개`}
          </h3>
          <Button
            variant="ghost"
            size="sm"
            disabled={!input.answers.length}
            onClick={() => setInput({ answers: [] })}
          >
            처음부터
          </Button>
        </div>
        {relationConditions.length > 0 && (
          <div className="border-b px-4 py-2 text-right">
            <Link
              className="text-xs font-medium underline underline-offset-4"
              to={relationsPath(groupId, relationConditions)}
            >
              이 답변으로 관계 보기
            </Link>
          </div>
        )}
        {preview.isError ? (
          <div role="alert" className="flex items-center gap-2 p-4 text-sm text-destructive">
            후보를 불러오지 못했습니다.
            <Button size="sm" variant="outline" onClick={() => void preview.refetch()}>
              다시 시도
            </Button>
          </div>
        ) : total === 0 && culpritQuestion ? (
          <div className="space-y-2 p-4 text-sm">
            <p>
              {numberOf(culpritQuestion.id)}. {culpritQuestion.title}에서 후보가 0개가 됐어요.
            </p>
            {culpritAttribute && (
              <Link
                className="font-medium underline underline-offset-4"
                to={`/attributes/values?groupId=${culpritAttribute.groupId ?? UNGROUPED}&attributeId=${culpritAttribute.id}`}
              >
                값 연결에서 {culpritAttribute.displayName} 채우기
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="whitespace-nowrap [&_td]:px-4 [&_th]:px-4">
              <TableHeader>
                <TableRow>
                  <TableHead>이름</TableHead>
                  <TableHead>종류</TableHead>
                  <TableHead className="text-right">도수</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {candidates.map((item) => (
                  <TableRow key={item.alcoholId}>
                    <TableCell className="font-medium">
                      {item.korName || item.engName || `#${item.alcoholId}`}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {CATEGORY_GROUP_LABELS[item.categoryGroup] ?? item.korCategory ?? '-'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {item.abv !== null ? `${item.abv}%` : (item.abvRaw ?? '-')}
                    </TableCell>
                  </TableRow>
                ))}
                {preview.isPending && (
                  <TableRow>
                    <TableCell colSpan={3} className="py-6 text-center text-muted-foreground">
                      후보를 찾는 중…
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
        {preview.hasNextPage && (
          <div className="border-t p-3">
            <Button
              variant="outline"
              className="w-full"
              disabled={preview.isFetchingNextPage}
              onClick={() => void preview.fetchNextPage()}
            >
              더 보기
            </Button>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-lg border p-4">
        <h3 className="text-sm font-semibold">답변</h3>
        {path.map((id) => {
          const question = definition.questions.find((q) => q.id === id);
          if (!question) return null;
          const current = answers.find((a) => a.questionId === id);
          const label = `${numberOf(id)}. ${question.title}`;
          return (
            <div key={id} className="space-y-1.5">
              <span className="text-sm">{label}</span>
              {question.inputKind === 'NUMBER_RANGE' ? (
                <RangeAnswer
                  key={JSON.stringify(current)}
                  label={label}
                  question={question}
                  current={current}
                  disabled={preview.isFetching}
                  onAnswer={answer}
                />
              ) : (
                <Select
                  value={
                    current?.kind === 'CHOICE'
                      ? current.choiceId
                      : current?.kind === 'ANY'
                        ? ANY
                        : ''
                  }
                  disabled={preview.isFetching}
                  onValueChange={(value) =>
                    answer(
                      value === ANY
                        ? { questionId: id, kind: 'ANY' }
                        : { questionId: id, kind: 'CHOICE', choiceId: value }
                    )
                  }
                >
                  <SelectTrigger aria-label={label}>
                    <SelectValue placeholder="답 고르기" />
                  </SelectTrigger>
                  <SelectContent>
                    {question.inputConfig.choices?.map((choice) => (
                      <SelectItem key={choice.id} value={choice.id}>
                        {choice.label}
                      </SelectItem>
                    ))}
                    {question.inputConfig.allowAny && <SelectItem value={ANY}>상관없음</SelectItem>}
                  </SelectContent>
                </Select>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}

function RangeAnswer({
  label,
  question,
  current,
  disabled,
  onAnswer,
}: {
  label: string;
  question: AlcoholScenarioQuestion;
  current?: ScenarioAnswer;
  disabled: boolean;
  onAnswer: (answer: ScenarioAnswer) => void;
}) {
  const config = question.inputConfig;
  const [min, setMin] = useState(
    String(current?.kind === 'NUMBER_RANGE' ? current.min : (config.min ?? ''))
  );
  const [max, setMax] = useState(
    String(current?.kind === 'NUMBER_RANGE' ? current.max : (config.max ?? ''))
  );
  const valid = min !== '' && max !== '' && Number(min) <= Number(max);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        aria-label={`${label} 최소`}
        className="w-24"
        inputMode="decimal"
        value={min}
        onChange={(e) => setMin(e.target.value)}
      />
      <span className="text-muted-foreground">~</span>
      <Input
        aria-label={`${label} 최대`}
        className="w-24"
        inputMode="decimal"
        value={max}
        onChange={(e) => setMax(e.target.value)}
      />
      {config.unit && <span className="text-sm text-muted-foreground">{config.unit}</span>}
      <Button
        size="sm"
        variant="outline"
        disabled={disabled || !valid}
        onClick={() =>
          onAnswer({
            questionId: question.id,
            kind: 'NUMBER_RANGE',
            min: Number(min),
            max: Number(max),
          })
        }
      >
        적용
      </Button>
      {config.allowAny && (
        <Button
          size="sm"
          variant={current?.kind === 'ANY' ? 'default' : 'ghost'}
          disabled={disabled}
          onClick={() => onAnswer({ questionId: question.id, kind: 'ANY' })}
        >
          상관없음
        </Button>
      )}
    </div>
  );
}
