/**
 * 시나리오 질문 목록
 * - 단계 순, 단계 안에서는 branchOrder 순으로 질문을 한 줄씩 보여준다
 * - 질문 번호는 화면 표시용 순번이다(저장 ID와 다르다)
 * - 분기는 "답 → 다음 질문 번호"로 요약하고, 분기가 없으면 "다음 단계로"라고 적는다
 */

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';
import type { ScenarioDefinition } from '@/types/api/alcohol-scenario.api';

import { orderedQuestions, ruleSummary, sourceLabel } from './scenario-outline';

export function ScenarioOutline({
  definition,
  attributes,
}: {
  definition: ScenarioDefinition;
  attributes: AlcoholAttribute[];
}) {
  const questions = orderedQuestions(definition);
  // 단계 position은 띄엄띄엄일 수 있어서 화면에는 순서대로 1단계, 2단계…로 적는다.
  const stageNumber = new Map(
    [...definition.stages]
      .sort((a, b) => a.position - b.position)
      .map((stage, index) => [stage.id, index + 1])
  );
  const numberOf = (id: number) => {
    const index = questions.findIndex((q) => q.id === id);
    return index < 0 ? undefined : index + 1;
  };

  if (!questions.length)
    return (
      <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
        아직 질문이 없어요.
      </p>
    );

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table className="whitespace-nowrap [&_td]:px-4 [&_th]:px-4">
        <TableHeader>
          <TableRow>
            <TableHead className="w-20">단계</TableHead>
            <TableHead>질문</TableHead>
            <TableHead>묻는 것</TableHead>
            <TableHead>다음</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {questions.map((question, index) => {
            const firstInStage = questions[index - 1]?.stageId !== question.stageId;
            return (
              <TableRow key={question.id}>
                <TableCell className="text-muted-foreground">
                  {firstInStage ? `${stageNumber.get(question.stageId)}단계` : ''}
                </TableCell>
                <TableCell>
                  <span className="mr-2 tabular-nums text-muted-foreground">{index + 1}</span>
                  <span className="font-medium">{question.title}</span>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {sourceLabel(question, attributes)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {ruleSummary(question, definition.transitions, numberOf)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
