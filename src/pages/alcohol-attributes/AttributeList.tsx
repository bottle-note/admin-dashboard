/**
 * 속성 탭
 * - 왼쪽 그룹 패널에서 그룹을 고르고 추가·수정한다. 오른쪽은 그 그룹의 속성 목록이다
 * - 검색어·그룹·분류·페이지를 URL로 관리한다
 * - 행 클릭이나 속성 추가로 목록 위 Sheet를 열고, 열린 속성을 URL의 attributeId로 남긴다
 */

import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Pencil, Plus, Search } from 'lucide-react';

import { Pagination } from '@/components/common/Pagination';
import { Badge } from '@/components/ui/badge';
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
import {
  useAttributeDefinitions,
  useAttributeEnums,
  useAttributeGroups,
} from '@/hooks/useAlcoholAttributes';
import { isNonComposingEnterKey } from '@/lib/keyboard';
import { cn } from '@/lib/utils';
import type { AttributeGroup, AttributeType } from '@/types/api/alcohol-attribute.api';

import { AttributeGroupDialog } from './AttributeGroupDialog';
import { AttributeSheet } from './AttributeSheet';
import { AttributeTabs } from './AttributeTabs';
import { UNGROUPED } from './attribute-value';

const ALL = 'all';

export function AttributeListPage() {
  const [params, setParams] = useSearchParams();
  const keyword = params.get('q') ?? '';
  const groupId = params.get('groupId') ?? '';
  const typeParam = params.get('type') ?? '';
  const enums = useAttributeEnums();
  const types = enums.data?.types ?? [];
  const type = types.some((item) => item.code === typeParam)
    ? (typeParam as AttributeType)
    : undefined;
  const page = Number(params.get('page')) || 0;
  const size = Number(params.get('size')) || 20;

  const groups = useAttributeGroups();
  // 목록 API는 미분류만 거를 수 없어서, 전체 정의를 받아 화면에서 거른다.
  const definitions = useAttributeDefinitions();
  const all = definitions.data ?? [];
  const sortedGroups = [...(groups.data ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const [editingGroup, setEditingGroup] = useState<AttributeGroup | 'new' | null>(null);

  const search = keyword.toLowerCase();
  const filtered = all.filter(
    (item) =>
      (!groupId || String(item.groupId ?? UNGROUPED) === groupId) &&
      (!type || item.type === type) &&
      (!search ||
        item.displayName.toLowerCase().includes(search) ||
        item.key.toLowerCase().includes(search))
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / size));
  const rows = filtered.slice(page * size, (page + 1) * size);

  const update = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(updates).forEach(([key, value]) =>
      value ? next.set(key, value) : next.delete(key)
    );
    if (next.get('page') === '0') next.delete('page');
    if (next.get('size') === '20') next.delete('size');
    setParams(next);
  };

  const groupName = (id: number | null) =>
    id == null ? '미분류' : (groups.data?.find((group) => group.id === id)?.name ?? '-');
  const countOf = (key: string) =>
    definitions.data && all.filter((item) => String(item.groupId ?? UNGROUPED) === key).length;
  const isFiltered = Boolean(keyword || groupId || type);
  const opened = params.get('attributeId');
  const openedId = opened === 'new' ? 'new' : Number(opened) || null;
  const nextOrder = sortedGroups.length
    ? Math.max(...sortedGroups.map((item) => item.displayOrder)) + 1
    : 0;

  const groupItems = [
    { key: '', name: '전체', count: definitions.data && all.length, group: null },
    ...sortedGroups.map((group) => ({
      key: String(group.id),
      name: group.name,
      count: countOf(String(group.id)),
      group,
    })),
    { key: UNGROUPED, name: '미분류', count: countOf(UNGROUPED), group: null },
  ];

  return (
    <AttributeTabs
      value="attributes"
      actions={
        <Button onClick={() => update({ attributeId: 'new' })}>
          <Plus className="mr-2 h-4 w-4" />
          속성 추가
        </Button>
      }
    >
      <div className="grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <section aria-labelledby="group-panel-title" className="rounded-lg border">
          <div className="flex items-center justify-between border-b py-2 pl-4 pr-2">
            <h2 id="group-panel-title" className="text-sm font-semibold">
              그룹
            </h2>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label="그룹 추가"
              onClick={() => setEditingGroup('new')}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <nav aria-label="그룹 목록" className="space-y-0.5 p-2">
            {groupItems.map((item) => {
              const active = item.key === groupId;
              return (
                <div
                  key={item.key || ALL}
                  className={cn('group relative rounded-md hover:bg-muted', active && 'bg-muted')}
                >
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => update({ groupId: item.key || undefined, page: undefined })}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-sm',
                      active && 'font-medium'
                    )}
                  >
                    <span className="truncate">{item.name}</span>
                    {/* 수정할 수 있는 행은 마우스를 올리면 개수 자리에 수정 버튼이 나온다 */}
                    <span
                      className={cn(
                        'shrink-0 text-xs tabular-nums text-muted-foreground',
                        item.group && 'group-focus-within:invisible group-hover:invisible'
                      )}
                    >
                      {item.count ?? ''}
                    </span>
                  </button>
                  {item.group && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="absolute right-0.5 top-1/2 h-7 w-7 -translate-y-1/2 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
                      aria-label={`${item.name} 수정`}
                      onClick={() => setEditingGroup(item.group)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
          </nav>
        </section>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row">
            <KeywordSearch
              key={keyword}
              initialValue={keyword}
              onSearch={(value) => update({ q: value, page: undefined })}
            />
            <Select
              value={type ?? ALL}
              onValueChange={(value) =>
                update({ type: value === ALL ? undefined : value, page: undefined })
              }
            >
              <SelectTrigger aria-label="분류" className="w-full sm:w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>전체 분류</SelectItem>
                {types.map((item) => (
                  <SelectItem key={item.code} value={item.code}>
                    {item.korName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <Table className="whitespace-nowrap [&_td]:px-4 [&_th]:px-4">
              <TableHeader>
                <TableRow>
                  <TableHead>이름</TableHead>
                  <TableHead>키</TableHead>
                  <TableHead>그룹</TableHead>
                  <TableHead>분류</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {definitions.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      로딩 중...
                    </TableCell>
                  </TableRow>
                ) : !rows.length ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      {isFiltered ? '검색 결과가 없습니다.' : '등록된 속성이 없습니다.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((item) => (
                    <TableRow
                      key={item.id}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => update({ attributeId: String(item.id) })}
                    >
                      <TableCell className="font-medium">{item.displayName}</TableCell>
                      <TableCell className="font-mono text-sm text-muted-foreground">
                        {item.key}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{groupName(item.groupId)}</Badge>
                      </TableCell>
                      <TableCell>
                        {types.find((option) => option.code === item.type)?.korName ?? item.type}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {rows.length > 0 && (
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalElements={filtered.length}
              pageSize={size}
              currentItemCount={rows.length}
              hasNext={page + 1 < totalPages}
              onPageChange={(next) => update({ page: String(next) })}
              onPageSizeChange={(next) => update({ size: String(next), page: undefined })}
            />
          )}
        </div>
      </div>

      {openedId && (
        <AttributeSheet
          key={openedId}
          attributeId={openedId}
          defaultGroupId={groupId && groupId !== UNGROUPED ? groupId : null}
          onClose={() => update({ attributeId: undefined })}
          onCreated={(id) => update({ attributeId: String(id) })}
        />
      )}
      {editingGroup && (
        <AttributeGroupDialog
          key={editingGroup === 'new' ? 'new' : editingGroup.id}
          group={editingGroup === 'new' ? null : editingGroup}
          nextOrder={nextOrder}
          onClose={() => setEditingGroup(null)}
        />
      )}
    </AttributeTabs>
  );
}

function KeywordSearch({
  initialValue,
  onSearch,
}: {
  initialValue: string;
  onSearch: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <>
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="속성 검색"
          placeholder="속성 이름 또는 키로 검색..."
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (isNonComposingEnterKey(event)) onSearch(value.trim());
          }}
          className="pl-9"
        />
      </div>
      <Button className="sm:order-last" onClick={() => onSearch(value.trim())}>
        검색
      </Button>
    </>
  );
}
