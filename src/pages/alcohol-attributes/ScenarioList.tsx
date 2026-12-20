import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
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
import { useAttributeGroups } from '@/hooks/useAlcoholAttributes';
import { useAlcoholScenarioDetail, useScenarioLists } from '@/hooks/useAlcoholScenarios';
import type { AlcoholScenario } from '@/types/api/alcohol-scenario.api';
import { ScenarioCreateDialog } from './ScenarioCreateDialog';

function editorPath(scenario: AlcoholScenario, versionId?: number) {
  const params = new URLSearchParams({ groupId: String(scenario.groupId) });
  if (versionId) params.set('versionId', String(versionId));
  return `/attributes/scenarios/${scenario.id}?${params}`;
}

export function ScenarioListPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [creating, setCreating] = useState(false);
  const groups = useAttributeGroups();
  const options = [...(groups.data ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const selected = options.find((group) => String(group.id) === params.get('groupId'));
  const visible = selected ? [selected] : options;
  const lists = useScenarioLists(visible);
  const rows = lists.flatMap(({ group, query }) =>
    [...(query.data ?? [])].sort((a, b) => a.slot - b.slot).map((scenario) => ({ group, scenario }))
  );
  const loading = groups.isPending || lists.some(({ query }) => query.isPending);
  const listUrl = location.pathname + location.search;
  const failed = groups.isError || lists.some(({ query }) => query.isError);
  const selectedList = selected && lists[0]?.query;
  const canPreselect = selectedList?.isSuccess && selectedList.data.length < 3;
  return (
    <div className="space-y-6">
      <PageHeader
        title="시나리오"
        actions={
          <Button onClick={() => setCreating(true)} disabled={!options.length || groups.isError}>
            <Plus className="mr-2 h-4 w-4" />
            시나리오 만들기
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={selected ? String(selected.id) : 'all'}
          disabled={!options.length}
          onValueChange={(value) => setParams(value === 'all' ? {} : { groupId: value })}
        >
          <SelectTrigger aria-label="그룹 필터" className="w-full sm:w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">전체 그룹</SelectItem>
            {options.map((group) => (
              <SelectItem value={String(group.id)} key={group.id}>
                {group.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!loading && !failed && (
          <span className="text-sm text-muted-foreground">총 {rows.length}개</span>
        )}
        {!loading && (groups.isFetching || lists.some(({ query }) => query.isFetching)) && (
          <span className="text-sm text-muted-foreground" role="status">
            새로고침 중…
          </span>
        )}
      </div>
      {groups.isError && <LoadError name="그룹" retry={groups.refetch} />}
      {lists.map(
        ({ group, query }) =>
          query.isError && (
            <LoadError key={group.id} name={group.name + ' 시나리오'} retry={query.refetch} />
          )
      )}
      <div className="overflow-hidden rounded-lg border">
        <Table className="whitespace-nowrap [&_td]:px-4 [&_td]:py-3 [&_th]:px-4">
          <TableHeader>
            <TableRow>
              {['그룹', '이름', '코드', '앱 적용 버전', '작업 중 초안'].map((title) => (
                <TableHead key={title}>{title}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ group, scenario }) => {
              const to = editorPath(scenario);
              return (
                <TableRow
                  key={scenario.id}
                  className="cursor-pointer"
                  onClick={() => navigate(to, { state: { listUrl } })}
                >
                  <TableCell>{group.name}</TableCell>
                  <TableCell>
                    <Link
                      className="font-medium hover:underline"
                      to={to}
                      state={{ listUrl }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {scenario.title}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {scenario.code ? (
                      <span className="font-mono text-xs">{scenario.code}</span>
                    ) : (
                      <span className="text-muted-foreground">미지정</span>
                    )}
                  </TableCell>
                  <VersionCells scenario={scenario} />
                </TableRow>
              );
            })}
            {(loading || (!rows.length && !failed)) && (
              <TableRow>
                <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                  {loading
                    ? '시나리오를 불러오는 중…'
                    : options.length
                      ? '등록된 시나리오가 없습니다.'
                      : '등록된 그룹이 없습니다.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {creating && (
        <ScenarioCreateDialog
          groups={options}
          initialGroupId={canPreselect ? selected?.id : undefined}
          onClose={() => setCreating(false)}
          onCreated={({ scenario, versions }) =>
            navigate(editorPath(scenario, versions.find((v) => v.status === 'DRAFT')?.id), {
              state: { listUrl },
            })
          }
        />
      )}
    </div>
  );
}

function LoadError({ name, retry }: { name: string; retry: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
      {name} 조회에 실패했습니다.
      <Button
        size="sm"
        variant="outline"
        onClick={(e) => {
          e.stopPropagation();
          retry();
        }}
      >
        다시 시도
      </Button>
    </div>
  );
}

function VersionCells({ scenario }: { scenario: AlcoholScenario }) {
  const detail = useAlcoholScenarioDetail(scenario.groupId, scenario.id);
  if (detail.isError)
    return (
      <TableCell colSpan={2}>
        <LoadError name="버전" retry={detail.refetch} />
      </TableCell>
    );
  if (!detail.data)
    return (
      <TableCell colSpan={2} className="text-muted-foreground">
        확인 중…
      </TableCell>
    );
  const { versions, scenario: current } = detail.data;
  const active = versions.find((v) => v.id === current.activeVersionId);
  const draft = versions.find((v) => v.status === 'DRAFT');
  return (
    <>
      <TableCell>
        {active ? (
          <span>
            v{active.versionNo}
            {!current.enabled && ' · 노출 꺼짐'}
          </span>
        ) : (
          '—'
        )}
      </TableCell>
      <TableCell>{draft ? `v${draft.versionNo}` : '—'}</TableCell>
    </>
  );
}
