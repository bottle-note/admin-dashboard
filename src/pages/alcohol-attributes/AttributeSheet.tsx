/**
 * 속성 상세·등록 Sheet
 * - 속성 탭 목록 위에서 열고, 열린 속성은 URL의 attributeId(등록은 new)로 남긴다
 * - 등록하면 만든 속성으로 바꿔 열고, 삭제하면 닫는다
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2, X } from 'lucide-react';

import { DeleteConfirmDialog } from '@/components/common/DeleteConfirmDialog';
import { FormField } from '@/components/common/FormField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import {
  useAlcoholAttributeBatchDelete,
  useAlcoholAttributeCreate,
  useAlcoholAttributeUpdate,
  useAttributeDefinitions,
  useAttributedAlcohols,
  useAttributeEnums,
  useAttributeGroups,
} from '@/hooks/useAlcoholAttributes';
import { useToast } from '@/hooks/useToast';
import { isNonComposingEnterKey } from '@/lib/keyboard';
import { CharacterRuleBuilder } from './variants/a/CharacterRuleBuilder';
import { relationsPath, UNGROUPED } from './attribute-value';
import {
  attributeDefaultValues,
  attributeFormSchema,
  toAttributeCreateRequest,
  toAttributeFormValues,
  toAttributeUpdateRequest,
  type AttributeFormValues,
} from './attribute.schema';

const NO_GROUP = 'none';
const DATATYPE_LABELS = {
  STRING: '텍스트',
  INT: '정수',
  DOUBLE: '소수',
  BOOLEAN: '예/아니오',
} as const;

export function AttributeSheet({
  attributeId,
  defaultGroupId,
  onClose,
  onCreated,
}: {
  /** 등록이면 'new' */
  attributeId: number | 'new';
  /** 등록할 때 미리 고를 그룹 */
  defaultGroupId?: string | null;
  onClose: () => void;
  onCreated: (id: number) => void;
}) {
  const { showToast } = useToast();
  const isNew = attributeId === 'new';

  const definitions = useAttributeDefinitions();
  const groups = useAttributeGroups();
  const enums = useAttributeEnums();
  const attribute = isNew ? undefined : definitions.data?.find((item) => item.id === attributeId);
  const linked = useAttributedAlcohols(
    { key: attribute?.key, page: 0, size: 1 },
    Boolean(attribute)
  );

  const create = useAlcoholAttributeCreate();
  const update = useAlcoholAttributeUpdate();
  const remove = useAlcoholAttributeBatchDelete();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const form = useForm<AttributeFormValues>({
    resolver: zodResolver(attributeFormSchema),
    defaultValues: attributeDefaultValues(defaultGroupId ?? null),
  });
  const { errors } = form.formState;
  const type = useWatch({ control: form.control, name: 'type' });
  const typeDescription = enums.data?.types.find((item) => item.code === type)?.description;
  const datatype = useWatch({ control: form.control, name: 'datatype' });
  const allowedValues = useWatch({ control: form.control, name: 'allowedValues' });
  const pattern = useWatch({ control: form.control, name: 'pattern' });

  useEffect(() => {
    if (attribute) form.reset(toAttributeFormValues(attribute));
  }, [attribute, form]);

  const onSubmit = async (values: AttributeFormValues) => {
    if (isNew) {
      const created = await create.mutateAsync(toAttributeCreateRequest(values));
      showToast({ type: 'success', message: '속성을 등록했습니다.' });
      onCreated(created.id);
    } else {
      await update.mutateAsync({ id: attributeId, data: toAttributeUpdateRequest(values) });
      showToast({ type: 'success', message: '변경을 저장했습니다.' });
    }
  };

  const onDelete = async () => {
    if (isNew) return;
    await remove.mutateAsync([attributeId]);
    showToast({ type: 'success', message: '속성을 삭제했습니다.' });
    setIsDeleteOpen(false);
    onClose();
  };

  const isSaving = create.isPending || update.isPending;
  const missing = !isNew && !definitions.isPending && !attribute;

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        aria-describedby={undefined}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-xl"
      >
        <SheetHeader className="border-b px-6 py-4">
          <SheetTitle>{isNew ? '속성 등록' : (attribute?.displayName ?? '속성')}</SheetTitle>
        </SheetHeader>

        {!isNew && !attribute ? (
          <p className="py-8 text-center text-muted-foreground">
            {missing ? '속성을 찾을 수 없습니다.' : '로딩 중...'}
          </p>
        ) : (
          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <section className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="이름"
                  required
                  htmlFor="displayName"
                  error={errors.displayName?.message}
                >
                  <Input
                    id="displayName"
                    {...form.register('displayName')}
                    placeholder="예: 추천 종류"
                  />
                </FormField>
                <FormField label="그룹" htmlFor="groupId">
                  <Controller
                    control={form.control}
                    name="groupId"
                    render={({ field }) => (
                      <Select
                        value={field.value || NO_GROUP}
                        onValueChange={(value) => field.onChange(value === NO_GROUP ? '' : value)}
                      >
                        <SelectTrigger id="groupId" aria-label="그룹">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_GROUP}>미분류</SelectItem>
                          {groups.data?.map((group) => (
                            <SelectItem key={group.id} value={String(group.id)}>
                              {group.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </FormField>
              </div>
              {isNew ? (
                <FormField label="키" required htmlFor="key" error={errors.key?.message}>
                  <Input
                    id="key"
                    {...form.register('key')}
                    placeholder="예: bn_kind"
                    className="font-mono"
                  />
                </FormField>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="text-sm font-medium">키</span>
                    <span className="text-xs text-muted-foreground">
                      등록 후에는 바꿀 수 없어요
                    </span>
                  </div>
                  <p className="font-mono text-sm">{attribute!.key}</p>
                </div>
              )}
              <FormField label="분류" required htmlFor="type" className="sm:max-w-[50%]">
                <Controller
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="type" aria-label="분류">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {enums.data?.types.map((item) => (
                          <SelectItem key={item.code} value={item.code}>
                            {item.korName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {typeDescription && (
                  <p className="text-xs text-muted-foreground">{typeDescription}</p>
                )}
              </FormField>
              <FormField label="설명" htmlFor="description" error={errors.description?.message}>
                <Textarea id="description" rows={3} {...form.register('description')} />
              </FormField>
            </section>

            <Separator />

            <section className="space-y-6">
              <h3 className="text-sm font-semibold">값 설정</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="값 형식" required htmlFor="datatype">
                  <Controller
                    control={form.control}
                    name="datatype"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="datatype" aria-label="값 형식">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(DATATYPE_LABELS).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </FormField>
                <FormField label="단위" htmlFor="unit" error={errors.unit?.message}>
                  <Input id="unit" {...form.register('unit')} placeholder="예: 원, 점" />
                </FormField>
              </div>

              {datatype === 'STRING' && (
                <ValueListInput
                  values={allowedValues}
                  error={errors.allowedValues?.message}
                  onChange={(values) =>
                    form.setValue('allowedValues', values, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                />
              )}

              {datatype === 'STRING' && allowedValues.length === 0 && (
                <CharacterRuleBuilder
                  key={attribute?.id ?? 'new'}
                  pattern={pattern}
                  onChange={(pattern) => form.setValue('pattern', pattern, { shouldDirty: true })}
                  onError={(message) => form.setValue('patternError', message)}
                />
              )}

              <div className="space-y-3">
                <span className="text-sm font-medium">복수 선택</span>
                <Controller
                  control={form.control}
                  name="allowMultipleValues"
                  render={({ field }) => (
                    <RadioGroup
                      aria-label="복수 선택"
                      value={field.value ? 'multiple' : 'single'}
                      onValueChange={(value) => field.onChange(value === 'multiple')}
                      className="flex gap-6"
                    >
                      <div className="flex items-center gap-2">
                        <RadioGroupItem id="multi-single" value="single" />
                        <Label htmlFor="multi-single">하나만</Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <RadioGroupItem id="multi-multiple" value="multiple" />
                        <Label htmlFor="multi-multiple">여러 개</Label>
                      </div>
                    </RadioGroup>
                  )}
                />
              </div>
            </section>

            {attribute && (
              <>
                <Separator />
                <section className="flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm text-muted-foreground">연결된 항목</span>
                    <span className="text-lg font-semibold tabular-nums">
                      {linked.data?.meta.totalElements ?? '-'}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      to={`/attributes/values?${new URLSearchParams({
                        groupId: String(attribute.groupId ?? UNGROUPED),
                        attributeId: String(attribute.id),
                        state: 'linked',
                      })}`}
                    >
                      값 연결에서 보기
                    </Link>
                  </Button>
                  {attribute.groupId !== null && (
                    <Button asChild variant="outline" size="sm">
                      <Link to={relationsPath(attribute.groupId)}>관계에서 보기</Link>
                    </Button>
                  )}
                </section>
              </>
            )}
          </div>
        )}

        <SheetFooter className="border-t px-6 py-4">
          {!isNew && attribute && (
            <Button
              variant="outline"
              className="mr-auto text-destructive"
              onClick={() => setIsDeleteOpen(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              삭제
            </Button>
          )}
          <Button
            onClick={form.handleSubmit((values) => onSubmit(values).catch(() => undefined))}
            disabled={isSaving || (!isNew && !attribute)}
          >
            {isSaving ? '저장 중...' : isNew ? '등록' : '저장'}
          </Button>
        </SheetFooter>

        <DeleteConfirmDialog
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          onConfirm={() => void onDelete().catch(() => undefined)}
          title="속성 삭제"
          description="이 속성과 연결된 값이 모두 삭제됩니다. 되돌릴 수 없습니다."
          isPending={remove.isPending}
        />
      </SheetContent>
    </Sheet>
  );
}

function ValueListInput({
  values,
  error,
  onChange,
}: {
  values: string[];
  error?: string;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState('');
  const add = () => {
    const value = draft.trim();
    if (!value) return;
    if (value.length > 255) return setMessage('값은 255자 이내로 입력하세요.');
    if (values.includes(value)) return setMessage('이미 있는 값이에요.');
    onChange([...values, value]);
    setDraft('');
    setMessage('');
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-sm font-medium">값 목록</span>
        <span className="text-xs text-muted-foreground">정해 두면 이 값만 쓸 수 있어요</span>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-2 rounded-md border px-2 py-1.5">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-muted px-2 text-sm"
          >
            {value}
            <button
              type="button"
              aria-label={`${value} 삭제`}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onChange(values.filter((item) => item !== value))}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
        <input
          aria-label="값 추가"
          value={draft}
          placeholder="값 입력 후 Enter"
          className="h-7 min-w-[140px] flex-1 bg-transparent px-1 text-sm outline-none"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (isNonComposingEnterKey(event)) {
              event.preventDefault();
              add();
            }
          }}
        />
      </div>
      {(message || error) && <p className="text-sm text-destructive">{message || error}</p>}
    </div>
  );
}
