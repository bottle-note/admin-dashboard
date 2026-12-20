/**
 * 그룹 탭
 * - 그룹마다 이름·설명·순서·속성 수를 보여준다
 * - 추가·수정·삭제는 목록 위 Dialog에서 한다. 속성의 그룹은 속성 Sheet에서 바꾼다
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useAttributeDefinitions,
  useAttributeGroupCreate,
  useAttributeGroupDelete,
  useAttributeGroups,
  useAttributeGroupUpdate,
} from '@/hooks/useAlcoholAttributes';
import { getErrorMessage } from '@/lib/api-error';
import type { AttributeGroup } from '@/types/api/alcohol-attribute.api';

import { AttributeTabs } from './AttributeTabs';

const groupSchema = z.object({
  name: z.string().trim().min(1, '이름을 입력하세요.').max(100, '100자 이내로 입력하세요.'),
  description: z.string().trim().max(500, '500자 이내로 입력하세요.'),
  displayOrder: z.number({ message: '숫자를 입력하세요.' }).int().min(0, '0 이상으로 입력하세요.'),
});
type GroupForm = z.infer<typeof groupSchema>;

export function AttributeGroupListPage() {
  const groups = useAttributeGroups();
  const definitions = useAttributeDefinitions();
  // null: 닫힘, 'new': 추가, 그룹: 수정
  const [editing, setEditing] = useState<AttributeGroup | 'new' | null>(null);

  const sorted = [...(groups.data ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const countOf = (id: number) => definitions.data?.filter((item) => item.groupId === id).length;
  const nextOrder = sorted.length ? Math.max(...sorted.map((item) => item.displayOrder)) + 1 : 0;

  return (
    <AttributeTabs
      value="groups"
      actions={
        <Button onClick={() => setEditing('new')}>
          <Plus className="mr-2 h-4 w-4" />
          그룹 추가
        </Button>
      }
    >
      <div className="overflow-x-auto rounded-lg border">
        <Table className="whitespace-nowrap [&_td]:px-4 [&_th]:px-4">
          <TableHeader>
            <TableRow>
              <TableHead>이름</TableHead>
              <TableHead>설명</TableHead>
              <TableHead className="text-right">순서</TableHead>
              <TableHead className="text-right">속성 수</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  로딩 중...
                </TableCell>
              </TableRow>
            ) : !sorted.length ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  등록된 그룹이 없습니다.
                </TableCell>
              </TableRow>
            ) : (
              sorted.map((group) => (
                <TableRow
                  key={group.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => setEditing(group)}
                >
                  <TableCell className="font-medium">{group.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {group.description || '-'}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{group.displayOrder}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {countOf(group.id) ?? '-'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {editing && (
        <GroupDialog
          key={editing === 'new' ? 'new' : editing.id}
          group={editing === 'new' ? null : editing}
          nextOrder={nextOrder}
          onClose={() => setEditing(null)}
        />
      )}
    </AttributeTabs>
  );
}

function GroupDialog({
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
