/**
 * 선택 항목에 값 설정
 * - 선택한 항목 모두에 속성 하나의 같은 값을 연결한다
 * - 복수 선택 속성이면 값을 여러 개 넣을 수 있고, 항목 × 값 쌍은 한 번에 500개까지다
 */

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { useAttributeBulkLink } from '@/hooks/useAlcoholAttributes';
import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';

import { AttributeValueField } from './AttributeValueField';
import { attributeValueError, uniqueValues } from './attribute-value';

const MAX_PAIRS = 500;

interface AttributeValueBulkDialogProps {
  attribute: AlcoholAttribute;
  targets: { id: number; name: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}

export function AttributeValueBulkDialog({
  attribute,
  targets,
  open,
  onOpenChange,
  onDone,
}: AttributeValueBulkDialogProps) {
  const link = useAttributeBulkLink();
  const schema = z.object({
    values: z.array(z.string()).superRefine((raw, context) => {
      const values = uniqueValues(attribute, raw);
      const message = values.length
        ? (values.map((value) => attributeValueError(attribute, value)).find(Boolean) ??
          (values.length * targets.length > MAX_PAIRS
            ? `한 번에 ${MAX_PAIRS}개까지 연결할 수 있어요.`
            : undefined))
        : '값을 입력하세요.';
      if (message) context.addIssue({ code: 'custom', message });
    }),
  });
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { values: [] },
  });

  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const submit = handleSubmit(({ values }) => {
    const items = uniqueValues(attribute, values).flatMap((value) =>
      targets.map((target) => ({ alcoholId: target.id, attributeId: attribute.id, value }))
    );
    link.mutate(items, {
      onSuccess: () => {
        reset();
        onDone();
      },
    });
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>선택 항목에 값 설정</DialogTitle>
          <DialogDescription>
            선택한 {targets.length}개의 {attribute.displayName}에 같은 값을 넣어요. 저장하면 게시된
            시나리오 추천에 바로 반영돼요.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label>{attribute.displayName}</Label>
          <Controller
            control={control}
            name="values"
            render={({ field }) => (
              <AttributeValueField
                attribute={attribute}
                value={field.value}
                onChange={field.onChange}
                disabled={link.isPending}
              />
            )}
          />
          {errors.values?.message && (
            <p role="alert" className="text-sm text-destructive">
              {errors.values.message}
            </p>
          )}
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">
            대상 {targets.length}개 보기
          </summary>
          <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-muted-foreground">
            {targets.map((target) => (
              <li key={target.id}>{target.name}</li>
            ))}
          </ul>
        </details>
        <DialogFooter>
          <Button variant="outline" disabled={link.isPending} onClick={() => close(false)}>
            취소
          </Button>
          <Button disabled={link.isPending} onClick={submit}>
            {link.isPending ? '연결 중...' : `${targets.length}개 연결`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
