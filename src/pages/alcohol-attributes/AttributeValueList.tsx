/**
 * 값 연결 (속성 기준)
 * - 왼쪽에서 그룹과 속성을 고르고, 오른쪽에서 그 속성의 값이 빈 항목을 찾아 한 번에 채운다
 * - 그룹·속성·검색어·연결 상태·값·페이지를 URL로 관리한다
 * - 행 클릭으로 목록 위에 그 항목의 그룹 값 설정 Sheet를 연다(URL의 alcoholId)
 */

import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Search } from 'lucide-react';

import { ChipButton } from '@/components/common/ChipButton';
import { Pagination } from '@/components/common/Pagination';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
  useAttributeGroups,
  useAttributeValueCounts,
  useCompoundAlcoholSearch,
} from '@/hooks/useAlcoholAttributes';
import { isNonComposingEnterKey } from '@/lib/keyboard';
import { cn } from '@/lib/utils';
import type { AlcoholAttribute, AttributeSearchCondition } from '@/types/api/alcohol-attribute.api';

import { AlcoholValuesSheet } from './AlcoholValuesSheet';
import { AttributeTabs } from './AttributeTabs';
import { AttributeValueBulkDialog } from './AttributeValueBulkDialog';
import { formatAttributeValue, isMultiple, relationsPath, UNGROUPED } from './attribute-value';

const MAX_SELECTION = 500;
const ALL_VALUES = '__all__';
const COLUMNS = 6;

type LinkState = 'empty' | 'linked' | 'all';
const LINK_STATES: { value: LinkState; label: string }[] = [
  { value: 'empty', label: '값 없음' },
  { value: 'linked', label: '값 있음' },
  { value: 'all', label: '전체' },
];

/** 값 분포와 값 필터에 쓸 수 있는 정해진 값. 자유 입력 속성은 없다. */
function knownValues(attribute: AlcoholAttribute | null) {
  if (!attribute) return [];
  if (attribute.datatype === 'BOOLEAN') return ['true', 'false'];
  return attribute.datatype === 'STRING' ? (attribute.allowedValues ?? []) : [];
}

function searchConditions(
  attribute: AlcoholAttribute,
  state: LinkState,
  value: string
): AttributeSearchCondition[] {
  if (state === 'all') return [];
  if (state === 'empty') return [{ key: attribute.key, operator: 'NOT_EXISTS' }];
  return value
    ? [{ key: attribute.key, operator: 'EQ', value }]
    : [{ key: attribute.key, operator: 'EXISTS' }];
}

export function AttributeValueListPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const keyword = params.get('q') ?? '';
  const state = (LINK_STATES.find((item) => item.value === params.get('state'))?.value ??
    'empty') as LinkState;
  const value = state === 'linked' ? (params.get('value') ?? '') : '';
  const page = Number(params.get('page')) || 0;
  const openedAlcohol = Number(params.get('alcoholId')) || null;
  const size = Number(params.get('size')) || 20;

  const groups = useAttributeGroups();
  const definitions = useAttributeDefinitions();
  const allAttributes = definitions.data ?? [];
  const groupOptions = [
    ...[...(groups.data ?? [])]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((item) => ({ key: String(item.id), name: item.name })),
    ...(allAttributes.some((item) => item.groupId === null)
      ? [{ key: UNGROUPED, name: '미분류' }]
      : []),
  ];
  const group =
    groupOptions.find((item) => item.key === params.get('groupId')) ?? groupOptions[0] ?? null;
  const attributes = allAttributes.filter(
    (item) => group && String(item.groupId ?? UNGROUPED) === group.key
  );
  const attribute =
    attributes.find((item) => String(item.id) === params.get('attributeId')) ??
    attributes[0] ??
    null;
  const values = knownValues(attribute);
  const counts = useAttributeValueCounts(attribute, values);

  const { data, isLoading } = useCompoundAlcoholSearch(
    {
      keyword: keyword || undefined,
      conditions: attribute ? searchConditions(attribute, state, value) : [],
      linkedOnly: false,
      page,
      size,
    },
    Boolean(attribute)
  );

  // 속성이나 필터가 바뀌면 선택을 푼다. 페이지만 넘길 때는 유지한다.
  const scope = JSON.stringify([group?.key, attribute?.id, keyword, state, value]);
  const [selection, setSelection] = useState({ scope, items: new Map<number, string>() });
  const selected = selection.scope === scope ? selection.items : new Map<number, string>();
  const select = (next: Map<number, string>) => setSelection({ scope, items: next });
  const [bulkOpen, setBulkOpen] = useState(false);

  const update = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    Object.entries(updates).forEach(([key, item]) =>
      item ? next.set(key, item) : next.delete(key)
    );
    if (next.get('page') === '0') next.delete('page');
    if (next.get('size') === '20') next.delete('size');
    setParams(next);
  };
  const filter = (updates: Record<string, string | undefined>) =>
    update({ ...updates, page: undefined });

  const rows = data?.items ?? [];
  const full = selected.size >= MAX_SELECTION;
  const pageAllSelected = rows.length > 0 && rows.every((row) => selected.has(row.alcoholId));
  const toggle = (id: number, name: string, checked: boolean) => {
    const next = new Map(selected);
    if (checked && !full) next.set(id, name);
    else next.delete(id);
    select(next);
  };
  const togglePage = (checked: boolean) => {
    const next = new Map(selected);
    rows.forEach((row) => {
      if (!checked) next.delete(row.alcoholId);
      else if (next.size < MAX_SELECTION) next.set(row.alcoholId, row.korName);
    });
    select(next);
  };

  const label = (raw: string) => (attribute ? formatAttributeValue(attribute, raw) : raw);
  const loading = groups.isLoading || definitions.isLoading;

  return (
    <AttributeTabs value="values">
      <div className="grid items-start gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="space-y-2 rounded-lg border p-3">
          <Select
            value={group?.key}
            onValueChange={(key) =>
              filter({ groupId: key, attributeId: undefined, state: undefined, value: undefined })
            }
          >
            <SelectTrigger aria-label="속성 그룹">
              <SelectValue placeholder="그룹 선택" />
            </SelectTrigger>
            <SelectContent>
              {groupOptions.map((item) => (
                <SelectItem key={item.key} value={item.key}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <nav aria-label="속성 목록" className="space-y-0.5">
            {attributes.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={item.id === attribute?.id ? 'true' : undefined}
                onClick={() =>
                  filter({ attributeId: String(item.id), state: undefined, value: undefined })
                }
                className={cn(
                  'flex w-full items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted',
                  item.id === attribute?.id && 'bg-muted font-medium'
                )}
              >
                <span className="truncate">{item.displayName}</span>
                {isMultiple(item) && (
                  <Badge variant="outline" className="shrink-0 px-1 text-[10px] font-normal">
                    여러 개
                  </Badge>
                )}
              </button>
            ))}
            {!loading && !attributes.length && (
              <p className="px-2 py-4 text-sm text-muted-foreground">이 그룹에 속성이 없습니다.</p>
            )}
          </nav>
        </div>

        <div className="min-w-0 space-y-4 rounded-lg border p-4">
          {!attribute ? (
            <p className="py-8 text-center text-muted-foreground">
              {loading ? '로딩 중...' : '속성을 선택하세요.'}
            </p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-baseline gap-2">
                  <h2 className="truncate text-lg font-semibold">{attribute.displayName}</h2>
                  {counts.linked !== undefined && (
                    <span className="shrink-0 text-sm text-muted-foreground">
                      {counts.linked.toLocaleString()}개 연결
                    </span>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate(`/attributes?attributeId=${attribute.id}`)}
                >
                  속성 상세
                </Button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <KeywordSearch
                  key={keyword}
                  initialValue={keyword}
                  onSearch={(next) => filter({ q: next || undefined })}
                />
                <Select
                  value={state}
                  onValueChange={(next) =>
                    filter({ state: next === 'empty' ? undefined : next, value: undefined })
                  }
                >
                  <SelectTrigger aria-label="연결 상태" className="w-full sm:w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LINK_STATES.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={value || ALL_VALUES}
                  disabled={state !== 'linked' || !values.length}
                  onValueChange={(next) =>
                    filter({ value: next === ALL_VALUES ? undefined : next })
                  }
                >
                  <SelectTrigger aria-label="값" className="w-full sm:w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUES}>전체 값</SelectItem>
                    {values.map((item) => (
                      <SelectItem key={item} value={item}>
                        {label(item)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {values.map((item) => (
                  <ChipButton
                    key={item}
                    aria-pressed={state === 'linked' && value === item}
                    count={counts.byValue.get(item)?.toLocaleString()}
                    className={cn(
                      'h-7 px-3 text-xs',
                      state === 'linked' && value === item && 'border-primary bg-primary/10'
                    )}
                    onClick={() => filter({ state: 'linked', value: item })}
                  >
                    {label(item)}
                  </ChipButton>
                ))}
                <ChipButton
                  aria-pressed={state === 'empty'}
                  count={counts.empty?.toLocaleString()}
                  className={cn(
                    'h-7 px-3 text-xs',
                    state === 'empty' && 'border-primary bg-primary/10'
                  )}
                  onClick={() => filter({ state: undefined, value: undefined })}
                >
                  값 없음
                </ChipButton>
                {group && group.key !== UNGROUPED && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-7 px-2 text-xs"
                    onClick={() =>
                      navigate(
                        relationsPath(
                          Number(group.key),
                          state === 'linked' && value ? [{ key: attribute.key, value }] : []
                        )
                      )
                    }
                  >
                    관계에서 보기
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2">
                <span className="text-sm tabular-nums">
                  {selected.size} / {MAX_SELECTION} 선택
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!selected.size}
                    onClick={() => select(new Map())}
                  >
                    선택 해제
                  </Button>
                  <Button size="sm" disabled={!selected.size} onClick={() => setBulkOpen(true)}>
                    선택 항목에 값 설정
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <Table className="whitespace-nowrap [&_td]:px-4 [&_th]:px-4">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          aria-label="현재 페이지 전체 선택"
                          checked={pageAllSelected}
                          disabled={!rows.length || (full && !pageAllSelected)}
                          onCheckedChange={(checked) => togglePage(checked === true)}
                        />
                      </TableHead>
                      <TableHead className="w-20">ID</TableHead>
                      <TableHead>이름</TableHead>
                      <TableHead>영문명</TableHead>
                      <TableHead>카테고리</TableHead>
                      <TableHead>{attribute.displayName}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      <TableRow>
                        <TableCell
                          colSpan={COLUMNS}
                          className="py-8 text-center text-muted-foreground"
                        >
                          로딩 중...
                        </TableCell>
                      </TableRow>
                    ) : !rows.length ? (
                      <TableRow>
                        <TableCell
                          colSpan={COLUMNS}
                          className="py-8 text-center text-muted-foreground"
                        >
                          검색 결과가 없습니다.
                        </TableCell>
                      </TableRow>
                    ) : (
                      rows.map((row) => {
                        const current = row.attributes
                          .filter((item) => item.attribute.id === attribute.id)
                          .map((item) => label(item.value));
                        const checked = selected.has(row.alcoholId);
                        return (
                          <TableRow
                            key={row.alcoholId}
                            className="cursor-pointer hover:bg-muted/50"
                            onClick={() => update({ alcoholId: String(row.alcoholId) })}
                          >
                            <TableCell onClick={(event) => event.stopPropagation()}>
                              <Checkbox
                                aria-label={`${row.korName} 선택`}
                                checked={checked}
                                disabled={!checked && full}
                                onCheckedChange={(next) =>
                                  toggle(row.alcoholId, row.korName, next === true)
                                }
                              />
                            </TableCell>
                            <TableCell className="font-mono text-sm text-muted-foreground">
                              {row.alcoholId}
                            </TableCell>
                            <TableCell className="font-medium">{row.korName}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {row.engName ?? '-'}
                            </TableCell>
                            <TableCell>{row.korCategory ?? '-'}</TableCell>
                            <TableCell className={cn(!current.length && 'text-muted-foreground')}>
                              {current.length ? current.join(', ') : '-'}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {data && rows.length > 0 && (
                <Pagination
                  currentPage={data.meta.page}
                  totalPages={data.meta.totalPages}
                  totalElements={data.meta.totalElements}
                  pageSize={size}
                  currentItemCount={rows.length}
                  hasNext={data.meta.hasNext}
                  onPageChange={(next) => update({ page: String(next) })}
                  onPageSizeChange={(next) => update({ size: String(next), page: undefined })}
                />
              )}

              <AttributeValueBulkDialog
                attribute={attribute}
                targets={[...selected].map(([id, name]) => ({ id, name }))}
                open={bulkOpen}
                onOpenChange={setBulkOpen}
                onDone={() => {
                  setBulkOpen(false);
                  select(new Map());
                }}
              />
            </>
          )}
        </div>
      </div>

      {openedAlcohol && (
        <AlcoholValuesSheet
          key={openedAlcohol}
          alcoholId={openedAlcohol}
          groupKey={group?.key}
          onClose={() => update({ alcoholId: undefined })}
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
    <div className="flex flex-1 gap-2">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="이름 검색"
          placeholder="이름으로 검색..."
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (isNonComposingEnterKey(event)) onSearch(value.trim());
          }}
          className="pl-9"
        />
      </div>
      <Button onClick={() => onSearch(value.trim())}>검색</Button>
    </div>
  );
}
