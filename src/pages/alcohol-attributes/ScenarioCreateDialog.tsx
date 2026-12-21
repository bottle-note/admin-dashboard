import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { FormField } from '@/components/common/FormField';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAlcoholScenarioCreate, useScenarioLists } from '@/hooks/useAlcoholScenarios';
import type { AttributeGroup } from '@/types/api/alcohol-attribute.api';
import type { ScenarioDetail } from '@/types/api/alcohol-scenario.api';
import { scenarioCreateSchema } from './scenario.schema';

interface Props {
  groups: AttributeGroup[];
  initialGroupId?: number;
  onClose: () => void;
  onCreated: (detail: ScenarioDetail) => void;
}

export function ScenarioCreateDialog({ groups, initialGroupId, onClose, onCreated }: Props) {
  const lists = useScenarioLists(groups);
  const options = lists.map(({ group, query }) => {
    const items = query.data;
    const slot =
      items && !query.isError && !query.isFetching
        ? [1, 2, 3].find((n) => !items.some((item) => item.slot === n))
        : undefined;
    const usage = query.isError ? '조회 실패' : items ? `${items.length} / 3` : '조회 중…';
    return { group, slot, usage, query };
  });
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof scenarioCreateSchema>>({
    resolver: zodResolver(scenarioCreateSchema),
    defaultValues: { groupId: initialGroupId ? String(initialGroupId) : '', title: '', code: '' },
  });
  const groupId = Number(useWatch({ control, name: 'groupId' }));
  const selected = options.find(({ group }) => group.id === groupId);
  const create = useAlcoholScenarioCreate(groupId);
  const submit = handleSubmit(({ title, code }) => {
    if (!selected?.slot || create.isPending) return;
    create.mutate(
      { title, slot: selected.slot, ...(code ? { code } : {}) },
      { onSuccess: onCreated }
    );
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !create.isPending) onClose();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>시나리오 만들기</DialogTitle>
          <DialogDescription>그룹마다 시나리오를 최대 3개까지 만들 수 있어요.</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={submit}>
          <FormField label="그룹" htmlFor="scenario-group" required error={errors.groupId?.message}>
            <Controller
              control={control}
              name="groupId"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    field.onChange(value);
                    create.reset();
                  }}
                  disabled={create.isPending}
                >
                  <SelectTrigger id="scenario-group" ref={field.ref}>
                    <SelectValue placeholder="그룹 선택" />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map(({ group, slot, usage }) => (
                      <SelectItem key={group.id} value={String(group.id)} disabled={!slot}>
                        {group.name} · {usage}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {options
              .filter(({ query }) => query.isError)
              .map(({ group, query }) => (
                <div
                  key={group.id}
                  className="flex items-center gap-2 text-sm text-destructive"
                  role="alert"
                >
                  {group.name} 사용 현황을 불러오지 못했습니다.
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={query.isFetching}
                    onClick={() => void query.refetch()}
                  >
                    다시 시도
                  </Button>
                </div>
              ))}
            {options.every(({ query }) => query.isSuccess && query.data.length >= 3) && (
              <p className="text-sm text-muted-foreground">
                모든 그룹에 시나리오가 3개씩 등록되어 있어요.
              </p>
            )}
          </FormField>
          <FormField label="이름" htmlFor="scenario-title" required error={errors.title?.message}>
            <Input
              id="scenario-title"
              placeholder="시나리오 이름"
              disabled={create.isPending}
              {...register('title', { onChange: () => create.reset() })}
            />
          </FormField>
          <FormField label="코드 (선택)" htmlFor="scenario-code" error={errors.code?.message}>
            <Input
              id="scenario-code"
              className="font-mono"
              placeholder="예: bartender-note"
              disabled={create.isPending}
              {...register('code', { onChange: () => create.reset() })}
            />
            <p className="text-xs text-muted-foreground">코드는 한 번 지정하면 변경할 수 없어요.</p>
          </FormField>
          {create.error && (
            <p role="alert" className="text-sm text-destructive">
              {create.error.message}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>
              취소
            </Button>
            <Button type="submit" disabled={!selected?.slot || create.isPending}>
              {create.isPending ? '만드는 중…' : '만들기'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
