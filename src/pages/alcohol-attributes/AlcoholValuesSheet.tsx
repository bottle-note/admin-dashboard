/**
 * 항목 한 개의 그룹 값 설정 Sheet
 * - 값 연결 목록 위에서 열고, 고른 그룹의 속성만 빈 값까지 모두 보여준다
 * - 저장 한 번에 추가·수정·해제를 반영하고, 그 전에 변경 내역을 확인받는다
 */

import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ExternalLink } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAdminAlcoholDetail } from '@/hooks/useAdminAlcohols';
import {
  useAlcoholAttributeValuesSave,
  useAttributeDefinitions,
  useAttributeGroups,
  useAttributeSummary,
} from '@/hooks/useAlcoholAttributes';
import type { AlcoholAttribute, AttributeMapping } from '@/types/api/alcohol-attribute.api';

import { AttributeValueField } from './AttributeValueField';
import {
  buildChanges,
  fieldName,
  formErrors,
  isMultiple,
  toFormValues,
  type AttributeValueForm,
  UNGROUPED,
} from './attribute-value';

export function AlcoholValuesSheet({
  alcoholId: id,
  groupKey,
  onClose,
}: {
  alcoholId: number;
  /** 그룹 ID 문자열. 그룹이 없는 속성은 UNGROUPED */
  groupKey?: string;
  onClose: () => void;
}) {
  const alcohol = useAdminAlcoholDetail(id);
  const definitions = useAttributeDefinitions();
  const groups = useAttributeGroups();
  const summary = useAttributeSummary([id]);

  const ungrouped = groupKey === UNGROUPED;
  const found = ungrouped
    ? undefined
    : (groups.data?.find((item) => String(item.id) === groupKey) ??
      [...(groups.data ?? [])].sort((a, b) => a.displayOrder - b.displayOrder)[0]);
  const group = ungrouped
    ? { key: UNGROUPED, id: null, name: '미분류' }
    : found && { key: String(found.id), id: found.id, name: found.name };
  const ready = alcohol.data && definitions.data && groups.data && summary.data;
  const attributes = (definitions.data ?? []).filter(
    (item) => group !== undefined && item.groupId === group.id
  );
  const attributeIds = new Set(attributes.map((item) => item.id));
  const mappings = (summary.data ?? []).flatMap((item) =>
    item.mappings.filter(
      (mapping) => mapping.alcoholId === id && attributeIds.has(mapping.attributeId)
    )
  );

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        aria-describedby={undefined}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl"
      >
        <AlcoholValuesForm
          // 저장 뒤 다시 조회한 값으로 폼을 새로 만든다.
          key={ready ? `${group?.key}-${summary.dataUpdatedAt}` : 'loading'}
          alcoholId={id}
          title={alcohol.data?.korName ?? '값 설정'}
          groupName={group?.name}
          attributes={attributes}
          mappings={mappings}
          ready={Boolean(ready)}
        />
      </SheetContent>
    </Sheet>
  );
}

function AlcoholValuesForm({
  alcoholId,
  title,
  groupName,
  attributes,
  mappings,
  ready,
}: {
  alcoholId: number;
  title: string;
  groupName?: string;
  attributes: AlcoholAttribute[];
  mappings: AttributeMapping[];
  ready: boolean;
}) {
  const linkedIds = new Set(mappings.map((item) => item.attributeId));
  const [emptyOnly, setEmptyOnly] = useState(false);
  const [pending, setPending] = useState<ReturnType<typeof buildChanges> | null>(null);
  const save = useAlcoholAttributeValuesSave();

  const schema = z.record(z.string(), z.array(z.string())).superRefine((values, context) => {
    Object.entries(formErrors(attributes, mappings, values)).forEach(([path, message]) =>
      context.addIssue({ code: 'custom', path: [path], message })
    );
  });
  const {
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<AttributeValueForm>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(attributes, mappings),
  });

  const visible = emptyOnly ? attributes.filter((item) => !linkedIds.has(item.id)) : attributes;

  return (
    <>
      <SheetHeader className="border-b px-6 py-4 pr-12">
        <div className="flex min-w-0 items-center gap-2">
          <SheetTitle className="truncate">{title}</SheetTitle>
          {groupName && (
            <Badge variant="outline" className="shrink-0">
              {groupName}
            </Badge>
          )}
        </div>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        {!ready || !attributes.length ? (
          <p className="py-8 text-center text-muted-foreground">
            {ready ? '이 그룹에 속성이 없습니다.' : '로딩 중...'}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <span className="text-sm text-muted-foreground">
                {attributes.length}개 중 {linkedIds.size}개 설정
              </span>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="empty-only"
                  checked={emptyOnly}
                  onCheckedChange={(checked) => setEmptyOnly(checked === true)}
                />
                <Label htmlFor="empty-only" className="font-normal">
                  빈 값만 보기
                </Label>
              </div>
            </div>
            <div className="divide-y rounded-lg border px-4">
              {visible.length ? (
                visible.map((attribute) => {
                  const name = fieldName(attribute.id);
                  const message = errors[name]?.message;
                  return (
                    <div key={attribute.id} className="grid gap-2 py-4 sm:grid-cols-[180px_1fr]">
                      <div className="flex items-center gap-2 pt-1.5 text-sm font-medium sm:items-start">
                        {attribute.displayName}
                        {isMultiple(attribute) && <Badge variant="outline">여러 개</Badge>}
                      </div>
                      <div className="space-y-1">
                        <Controller
                          control={control}
                          name={name}
                          render={({ field }) => (
                            <AttributeValueField
                              attribute={attribute}
                              value={field.value ?? []}
                              onChange={field.onChange}
                              disabled={save.isPending}
                            />
                          )}
                        />
                        {message && (
                          <p role="alert" className="text-sm text-destructive">
                            {message}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">빈 값이 없습니다.</p>
              )}
            </div>
          </div>
        )}
      </div>

      <SheetFooter className="border-t px-6 py-4">
        <Button variant="outline" className="mr-auto" asChild>
          <a href={`/whisky/${alcoholId}`} target="_blank" rel="noreferrer">
            <ExternalLink className="mr-2 h-4 w-4" />
            위스키 상세
          </a>
        </Button>
        <Button
          disabled={!ready || !isDirty || save.isPending}
          onClick={handleSubmit((values) => {
            const result = buildChanges(alcoholId, attributes, mappings, values);
            if (result.changes.length) setPending(result);
          })}
        >
          {save.isPending ? '저장 중...' : '저장'}
        </Button>
      </SheetFooter>

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>변경한 값을 저장할까요?</AlertDialogTitle>
          </AlertDialogHeader>
          <div className="max-h-[50vh] overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>속성</TableHead>
                  <TableHead>이전</TableHead>
                  <TableHead>이후</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pending?.changes.map((change) => (
                  <TableRow key={change.attribute.id}>
                    <TableCell className="font-medium">{change.attribute.displayName}</TableCell>
                    <TableCell className="text-muted-foreground">{change.before}</TableCell>
                    <TableCell>{change.after}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={save.isPending}>취소</AlertDialogCancel>
            <Button
              disabled={save.isPending}
              onClick={() => {
                if (!pending) return;
                save.mutate(pending, { onSettled: () => setPending(null) });
              }}
            >
              {save.isPending ? '저장 중...' : '저장'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
