/**
 * 그룹 추가·수정·삭제 Dialog
 * - 속성 탭 왼쪽 그룹 패널에서 연다. 속성의 그룹은 속성 Sheet에서 바꾼다
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { z } from 'zod';

import { DeleteConfirmDialog } from '@/components/common/DeleteConfirmDialog';
import { FormField } from '@/components/common/FormField';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  useAttributeGroupCreate,
  useAttributeGroupDelete,
  useAttributeGroupUpdate,
} from '@/hooks/useAlcoholAttributes';
import { getErrorMessage } from '@/lib/api-error';
import type { AttributeGroup } from '@/types/api/alcohol-attribute.api';

const groupSchema = z.object({
  name: z.string().trim().min(1, '이름을 입력하세요.').max(100, '100자 이내로 입력하세요.'),
  description: z.string().trim().max(500, '500자 이내로 입력하세요.'),
  displayOrder: z.number({ message: '숫자를 입력하세요.' }).int().min(0, '0 이상으로 입력하세요.'),
});
type GroupForm = z.infer<typeof groupSchema>;

export function AttributeGroupDialog({
  group,
  nextOrder,
  onClose,
}: {
  group: AttributeGroup | null;
  nextOrder: number;
  onClose: () => void;
}) {
  const create = useAttributeGroupCreate();
  const update = useAttributeGroupUpdate();
  const remove = useAttributeGroupDelete();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<GroupForm>({
    resolver: zodResolver(groupSchema),
    defaultValues: {
      name: group?.name ?? '',
      description: group?.description ?? '',
      displayOrder: group?.displayOrder ?? nextOrder,
    },
  });
  const pending = create.isPending || update.isPending || remove.isPending;

  const submit = handleSubmit(async (values) => {
    const data = { ...values, description: values.description || null };
    setError('');
    try {
      if (group) await update.mutateAsync({ id: group.id, data });
      else await create.mutateAsync(data);
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause));
    }
  });

  const onDelete = async () => {
    if (!group) return;
    setError('');
    try {
      await remove.mutateAsync(group.id);
      setDeleting(false);
      onClose();
    } catch (cause) {
      setDeleting(false);
      setError(getErrorMessage(cause));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{group ? '그룹 수정' : '그룹 추가'}</DialogTitle>
        </DialogHeader>
        <form id="group-form" className="space-y-4" onSubmit={submit}>
          <FormField label="이름" required htmlFor="group-name" error={errors.name?.message}>
            <Input id="group-name" {...register('name')} maxLength={100} autoFocus />
          </FormField>
          <FormField label="설명" htmlFor="group-description" error={errors.description?.message}>
            <Input id="group-description" {...register('description')} maxLength={500} />
          </FormField>
          <FormField
            label="표시 순서"
            htmlFor="group-order"
            error={errors.displayOrder?.message}
            className="sm:max-w-[50%]"
          >
            <Input
              id="group-order"
              type="number"
              min={0}
              {...register('displayOrder', { valueAsNumber: true })}
            />
          </FormField>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
        <DialogFooter>
          {group && (
            <Button
              variant="outline"
              className="mr-auto text-destructive"
              disabled={pending}
              onClick={() => setDeleting(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              삭제
            </Button>
          )}
          <Button variant="outline" disabled={pending} onClick={onClose}>
            취소
          </Button>
          <Button type="submit" form="group-form" disabled={pending}>
            {create.isPending || update.isPending ? '저장 중...' : '저장'}
          </Button>
        </DialogFooter>
        <DeleteConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          onConfirm={() => void onDelete()}
          title="그룹 삭제"
          description="속성이 남아 있으면 삭제할 수 없어요. 먼저 속성의 그룹을 바꿔 주세요."
          isPending={remove.isPending}
          closeOnConfirm={false}
        />
      </DialogContent>
    </Dialog>
  );
}
