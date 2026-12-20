/**
 * 시나리오 질문 목록
 * - 단계 순, 단계 안에서는 branchOrder 순으로 질문을 한 줄씩 보여준다
 * - 질문 번호는 화면 표시용 순번이다(저장 ID와 다르다)
 * - 분기는 "답 → 다음 질문 번호"로 요약하고, 분기가 없으면 "다음 단계로"라고 적는다
 * - 고칠 수 있는 버전이면 줄을 눌러 질문을 열고, 아래에서 질문을 추가한다
 */

import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';
import type { AlcoholScenarioQuestion, ScenarioDefinition } from '@/types/api/alcohol-scenario.api';
import { cn } from '@/lib/utils';

import { orderedQuestions, ruleSummary, sourceLabel } from './scenario-outline';

export function ScenarioOutline({
  definition,
  attributes,
  onSelect,
  onAdd,
}: {
  definition: ScenarioDefinition;
  attributes: AlcoholAttribute[];
  /** 없으면 읽기 전용 */
  onSelect?: (question: AlcoholScenarioQuestion) => void;
  onAdd?: () => void;
}) {
  const addButton = onAdd && (
    <Button variant="outline" size="sm" onClick={onAdd}>
      <Plus className="mr-1 h-4 w-4" />
      질문 추가
    </Button>
  );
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
      <div className="space-y-3 rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
        <p>아직 질문이 없어요.</p>
        {addButton}
      </div>
    );

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-lg border">
        {/* 질문 문구와 분기 요약이 길어서, 이 표만 줄바꿈해 패널 폭 안에 맞춘다 */}
        <Table className="[&_td]:px-4 [&_td]:align-top [&_th]:px-4">
          <TableHeader>
            <TableRow>
              <TableHead className="w-20 whitespace-nowrap">단계</TableHead>
              <TableHead>질문</TableHead>
              <TableHead className="w-[32%]">다음</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {questions.map((question, index) => {
              const firstInStage = questions[index - 1]?.stageId !== question.stageId;
              return (
                <TableRow
                  key={question.id}
                  className={cn(onSelect && 'cursor-pointer hover:bg-muted/50')}
                  onClick={onSelect && (() => onSelect(question))}
                >
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {firstInStage ? `${stageNumber.get(question.stageId)}단계` : ''}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <span className="tabular-nums text-muted-foreground">{index + 1}</span>
                      <div className="min-w-0">
                        <p className="break-keep font-medium">{question.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {sourceLabel(question, attributes)}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="break-keep text-muted-foreground">
                    {ruleSummary(question, definition.transitions, numberOf)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {addButton}
    </div>
  );
}
