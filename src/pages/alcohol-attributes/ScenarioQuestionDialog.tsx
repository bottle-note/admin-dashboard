/**
 * 시나리오 질문 하나를 만들거나 고치는 Dialog
 * - 저장하면 바뀐 정의 전체를 바로 초안에 저장한다
 * - 보기는 묻는 것(속성 값 목록·위스키 종류·향 그룹)에서 채우고, 사용 여부와 보이는 문구만 고친다
 * - 분기는 필요할 때만 추가한다. 다음 질문은 뒤 단계 질문과 끝만 고를 수 있다
 */

import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, X } from 'lucide-react';

import { FormField } from '@/components/common/FormField';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';
import type { AlcoholScenarioQuestion, ScenarioDefinition } from '@/types/api/alcohol-scenario.api';

import { orderedQuestions } from './scenario-outline';
import {
  applyQuestion,
  choiceRows,
  END,
  isNumericSource,
  laterQuestions,
  NEW_STAGE,
  NEXT,
  questionFormSchema,
  removeQuestion,
  toQuestionForm,
  type KnownChoice,
  type QuestionForm,
} from './scenario-question';

const BASE_SOURCES = [
  { value: 'CATEGORY', label: '위스키 종류' },
  { value: 'TASTING_GROUP', label: '향 그룹' },
  { value: 'ABV', label: '도수' },
];

export function ScenarioQuestionDialog({
  definition,
  question,
  attributes,
  known,
  saving,
  error,
  onSave,
  onClose,
}: {
  definition: ScenarioDefinition;
  /** null이면 새 질문 */
  question: AlcoholScenarioQuestion | null;
  /** 이 시나리오 그룹의 속성 */
  attributes: AlcoholAttribute[];
  known: (source: string) => KnownChoice[];
  saving: boolean;
  error?: string;
  onSave: (definition: ScenarioDefinition) => void;
  onClose: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [targetError, setTargetError] = useState('');
  const ordered = orderedQuestions(definition);
  const numberOf = (id: number) => ordered.findIndex((q) => q.id === id) + 1;
  const stages = [...definition.stages].sort((a, b) => a.position - b.position);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<QuestionForm>({
    resolver: zodResolver(questionFormSchema),
    defaultValues: toQuestionForm(definition, question, known),
  });
  const rules = useFieldArray({ control, name: 'rules', keyName: 'key' });
  const [source, stage, numeric, choices] = useWatch({
    control,
    name: ['source', 'stage', 'numeric', 'choices'],
  });
  const later = laterQuestions(definition, stage, question?.id);
  const usedChoices = choices.filter((c) => c.used);
  const knownLabel = (value: string) =>
    known(source).find((item) => item.value === value)?.label ?? value;

  const changeSource = (next: string) => {
    const nextNumeric = isNumericSource(next, attributes);
    setValue('source', next, { shouldDirty: true });
    setValue('numeric', nextNumeric);
    setValue('choices', choiceRows(known(next), null, true));
    setValue('min', nextNumeric ? '0' : '');
    setValue('max', next === 'ABV' ? '100' : '');
    setValue('rules', []);
  };

  const submit = handleSubmit((form) => {
    const allowed = new Set([END, ...later.map((q) => String(q.id))]);
    if (form.rules.some((r) => !allowed.has(r.target)) || ![...allowed, NEXT].includes(form.next)) {
      setTargetError('다음 질문은 뒤 단계 질문이나 끝으로 다시 고르세요.');
      return;
    }
    setTargetError('');
    onSave(applyQuestion(definition, form, question?.id ?? null, attributes));
  });

  const firstRuleError = Array.isArray(errors.rules)
    ? errors.rules.find(Boolean)?.message
    : undefined;
  const message =
    errors.choices?.message ??
    errors.choices?.root?.message ??
    errors.min?.message ??
    firstRuleError ??
    targetError ??
    '';

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[85vh] overflow-y-auto sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle>{question ? `질문 ${numberOf(question.id)}` : '새 질문'}</DialogTitle>
        </DialogHeader>
        <form id="scenario-question" className="min-w-0 space-y-4" onSubmit={(e) => void submit(e)}>
          <FormField label="질문 문구" htmlFor="question-title" error={errors.title?.message}>
            <Input id="question-title" maxLength={200} {...register('title')} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="묻는 것" htmlFor="question-source" error={errors.source?.message}>
              <Select value={source} onValueChange={changeSource}>
                <SelectTrigger id="question-source" aria-label="묻는 것">
                  <SelectValue placeholder="고르세요" />
                </SelectTrigger>
                <SelectContent>
                  {attributes.map((attribute) => (
                    <SelectItem key={attribute.id} value={`attribute:${attribute.id}`}>
                      {attribute.displayName}
                    </SelectItem>
                  ))}
                  {BASE_SOURCES.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="단계" htmlFor="question-stage">
              <Controller
                control={control}
                name="stage"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="question-stage" aria-label="단계">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {stages.map((item, index) => (
                        <SelectItem key={item.id} value={String(item.id)}>
                          {index + 1}단계
                        </SelectItem>
                      ))}
                      <SelectItem value={NEW_STAGE}>새 단계</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>
          </div>

          {source &&
            (numeric ? (
              <div className="grid grid-cols-2 gap-4">
                <FormField label="최소" htmlFor="question-min">
                  <Input id="question-min" inputMode="decimal" {...register('min')} />
                </FormField>
                <FormField label="최대" htmlFor="question-max">
                  <Input id="question-max" inputMode="decimal" {...register('max')} />
                </FormField>
              </div>
            ) : (
              <div className="space-y-2">
                <span className="text-sm font-medium">보기</span>
                <div className="divide-y rounded-md border">
                  {choices.map((choice, index) => (
                    <div key={choice.id} className="flex items-center gap-3 px-3 py-2">
                      <Controller
                        control={control}
                        name={`choices.${index}.used`}
                        render={({ field }) => (
                          <Checkbox
                            aria-label={`${knownLabel(choice.value)} 사용`}
                            checked={field.value}
                            onCheckedChange={(checked) => field.onChange(checked === true)}
                          />
                        )}
                      />
                      <Input
                        aria-label={`${knownLabel(choice.value)} 문구`}
                        className="h-8"
                        disabled={!choice.used}
                        {...register(`choices.${index}.label`)}
                      />
                    </div>
                  ))}
                  {!choices.length && (
                    <p className="px-3 py-3 text-sm text-muted-foreground">
                      고를 수 있는 값이 없어요.
                    </p>
                  )}
                </div>
              </div>
            ))}
          {source && (
            <div className="flex items-center gap-2">
              <Controller
                control={control}
                name="allowAny"
                render={({ field }) => (
                  <Checkbox
                    id="question-any"
                    checked={field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                )}
              />
              <Label htmlFor="question-any" className="font-normal">
                '상관없음' 보기 넣기
              </Label>
            </div>
          )}

          <div className="space-y-2">
            <span className="text-sm font-medium">{rules.fields.length ? '분기' : '다음'}</span>
            {rules.fields.map((field, index) => (
              <div
                key={field.key}
                className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.5fr)_2.25rem] items-center gap-2"
              >
                {numeric ? (
                  <div className="flex min-w-0 gap-2">
                    <Controller
                      control={control}
                      name={`rules.${index}.operator`}
                      render={({ field: op }) => (
                        <Select value={op.value} onValueChange={op.onChange}>
                          <SelectTrigger aria-label={`분기 ${index + 1} 기준`} className="w-24">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="GTE">이상</SelectItem>
                            <SelectItem value="LTE">이하</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <Input
                      aria-label={`분기 ${index + 1} 값`}
                      {...register(`rules.${index}.value`)}
                    />
                  </div>
                ) : (
                  <Controller
                    control={control}
                    name={`rules.${index}.value`}
                    render={({ field: value }) => (
                      <Select value={value.value} onValueChange={value.onChange}>
                        <SelectTrigger aria-label={`분기 ${index + 1} 조건`}>
                          <SelectValue placeholder="답 고르기" />
                        </SelectTrigger>
                        <SelectContent>
                          {usedChoices.map((choice) => (
                            <SelectItem key={choice.id} value={choice.id}>
                              {choice.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                )}
                <span className="text-muted-foreground">→</span>
                <Controller
                  control={control}
                  name={`rules.${index}.target`}
                  render={({ field: target }) => (
                    <TargetSelect
                      label={`분기 ${index + 1} 다음`}
                      value={target.value}
                      onChange={target.onChange}
                      later={later}
                      numberOf={numberOf}
                    />
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`분기 ${index + 1} 삭제`}
                  onClick={() => rules.remove(index)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.5fr)_2.25rem] items-center gap-2">
              <span className="whitespace-nowrap text-sm text-muted-foreground">
                {rules.fields.length ? '그 외' : ''}
              </span>
              <span className="text-muted-foreground">{rules.fields.length ? '→' : ''}</span>
              <Controller
                control={control}
                name="next"
                render={({ field }) => (
                  <TargetSelect
                    label="다음 질문"
                    value={field.value}
                    onChange={field.onChange}
                    later={later}
                    numberOf={numberOf}
                    withNext
                  />
                )}
              />
              <span />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!source || (!numeric && !usedChoices.length)}
              onClick={() =>
                rules.append({
                  id: 0,
                  operator: getValues('numeric') ? 'GTE' : 'EQ',
                  value: '',
                  target: '',
                })
              }
            >
              <Plus className="mr-1 h-4 w-4" />
              분기 추가
            </Button>
          </div>

          {(message || error) && (
            <p role="alert" className="text-sm text-destructive">
              {message || error}
            </p>
          )}
        </form>
        <DialogFooter>
          {question && (
            <Button
              variant="outline"
              className="mr-auto text-destructive"
              disabled={saving}
              onClick={() => setDeleting(true)}
            >
              질문 삭제
            </Button>
          )}
          <Button variant="outline" disabled={saving} onClick={onClose}>
            취소
          </Button>
          <Button type="submit" form="scenario-question" disabled={saving}>
            {saving ? '저장 중…' : '저장'}
          </Button>
        </DialogFooter>

        <AlertDialog open={deleting} onOpenChange={setDeleting}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>질문을 삭제할까요?</AlertDialogTitle>
              <AlertDialogDescription>
                이 질문으로 가던 분기도 함께 지워져요.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>취소</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (question) onSave(removeQuestion(definition, question.id));
                  setDeleting(false);
                }}
              >
                삭제
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}

function TargetSelect({
  label,
  value,
  onChange,
  later,
  numberOf,
  withNext = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  later: AlcoholScenarioQuestion[];
  numberOf: (id: number) => number;
  withNext?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="[&>span]:truncate">
        <SelectValue placeholder="다음 질문 고르기" />
      </SelectTrigger>
      <SelectContent>
        {withNext && <SelectItem value={NEXT}>다음 단계로</SelectItem>}
        {later.map((q) => (
          <SelectItem key={q.id} value={String(q.id)}>
            {numberOf(q.id)}. {q.title}
          </SelectItem>
        ))}
        <SelectItem value={END}>끝</SelectItem>
      </SelectContent>
    </Select>
  );
}
