/**
 * 시나리오 탭
 * - 왼쪽은 그룹별 시나리오 이름 목록, 오른쪽은 고른 시나리오의 상세다
 * - 고른 시나리오·버전은 URL의 scenarioId·versionId로 남긴다. 없으면 첫 시나리오를 연다
 * - 그룹 옆 ＋로 그 그룹에 시나리오를 만들고, 만든 시나리오를 바로 연다
 */

import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { useAttributeGroups } from '@/hooks/useAlcoholAttributes';
import { useScenarioLists } from '@/hooks/useAlcoholScenarios';
import { cn } from '@/lib/utils';
import type { AttributeGroup } from '@/types/api/alcohol-attribute.api';

import { AttributeTabs } from './AttributeTabs';
import { ScenarioCreateDialog } from './ScenarioCreateDialog';
import { ScenarioPanel } from './ScenarioPanel';

const MAX_PER_GROUP = 3;

export function ScenarioListPage() {
  const [params, setParams] = useSearchParams();
  const [creatingIn, setCreatingIn] = useState<AttributeGroup | null>(null);
  const groups = useAttributeGroups();
  const options = [...(groups.data ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const lists = useScenarioLists(options);
  const rows = lists.flatMap(({ group, query }) =>
    [...(query.data ?? [])].sort((a, b) => a.slot - b.slot).map((scenario) => ({ group, scenario }))
  );
  const selected =
    rows.find(({ scenario }) => String(scenario.id) === params.get('scenarioId')) ?? rows[0];

  const open = (scenarioId: number, versionId?: number) =>
    setParams(
      versionId
        ? { scenarioId: String(scenarioId), versionId: String(versionId) }
        : { scenarioId: String(scenarioId) }
    );

  return (
    <AttributeTabs value="scenarios">
      <div className="grid items-start gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <section aria-labelledby="scenario-panel-title" className="rounded-lg border">
          <h2 id="scenario-panel-title" className="border-b px-4 py-2.5 text-sm font-semibold">
            시나리오
          </h2>
          {groups.isError && (
            <LoadError name="그룹" retry={() => void groups.refetch()} className="p-4" />
          )}
          <nav aria-label="시나리오 목록" className="pb-2">
            {lists.map(({ group, query }) => {
              const count = query.data?.length ?? 0;
              const full = count >= MAX_PER_GROUP;
              return (
                <div key={group.id}>
                  <div className="flex items-center justify-between pb-0.5 pl-4 pr-2 pt-3 text-xs text-muted-foreground">
                    <span className="truncate">{group.name}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      aria-label={`${group.name}에 시나리오 만들기`}
                      title={full ? `한 그룹에 ${MAX_PER_GROUP}개까지 만들 수 있어요` : undefined}
                      disabled={!query.data || query.isError || full}
                      onClick={() => setCreatingIn(group)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  {query.isError ? (
                    <LoadError
                      name="시나리오"
                      retry={() => void query.refetch()}
                      className="px-4 py-1"
                    />
                  ) : query.data && !count ? (
                    <p className="px-4 py-1 text-xs text-muted-foreground">없음</p>
                  ) : (
                    [...(query.data ?? [])]
                      .sort((a, b) => a.slot - b.slot)
                      .map((scenario) => {
                        const active = selected?.scenario.id === scenario.id;
                        return (
                          <button
                            key={scenario.id}
                            type="button"
                            aria-current={active ? 'true' : undefined}
                            onClick={() => open(scenario.id)}
                            className={cn(
                              'mx-1.5 block w-[calc(100%-0.75rem)] truncate rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-muted',
                              active && 'bg-muted font-medium'
                            )}
                          >
                            {scenario.title}
                          </button>
                        );
                      })
                  )}
                </div>
              );
            })}
          </nav>
        </section>

        <div className="min-w-0">
          {selected ? (
            <ScenarioPanel
              key={selected.scenario.id}
              group={selected.group}
              scenarioId={selected.scenario.id}
              versionId={Number(params.get('versionId')) || undefined}
              onVersionChange={(versionId) => open(selected.scenario.id, versionId)}
            />
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              {groups.isPending || lists.some(({ query }) => query.isPending)
                ? '시나리오를 불러오는 중…'
                : '등록된 시나리오가 없습니다.'}
            </p>
          )}
        </div>
      </div>

      {creatingIn && (
        <ScenarioCreateDialog
          groups={options}
          initialGroupId={creatingIn.id}
          onClose={() => setCreatingIn(null)}
          onCreated={({ scenario }) => {
            setCreatingIn(null);
            open(scenario.id);
          }}
        />
      )}
    </AttributeTabs>
  );
}

function LoadError({
  name,
  retry,
  className,
}: {
  name: string;
  retry: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn('flex items-center gap-2 text-xs text-destructive', className)}>
      {name} 조회에 실패했습니다.
      <Button size="sm" variant="outline" className="h-6 px-2 text-xs" onClick={retry}>
        다시 시도
      </Button>
    </div>
  );
}
