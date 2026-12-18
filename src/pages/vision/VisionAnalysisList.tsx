/**
 * 라벨 사진 분석 기록 목록 (ROOT_ADMIN 전용)
 * - 검색어·결과 필터·페이지·펼친 항목은 URL 쿼리로 관리한다
 * - 항목을 누르면 페이지를 옮기지 않고 아래로 상세가 펼쳐진다
 */

import { Link } from 'react-router';
import { ScanSearch } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useVisionAnalysisList, useVisionPrefetch } from '@/hooks/useVision';
import type { VisionAnalysisListItem, VisionOutcome } from '@/types/api';
import {
  VISION_OUTCOMES,
  VISION_OUTCOME_MAP,
  formatDateTime,
  formatElapsed,
  useListParams,
} from './vision-display';
import { VisionExpandableItem, VisionOutcomeBadge } from './vision-shared';
import { VisionAnalysisPanel } from './VisionAnalysisPanel';
import { VisionSearchBar } from './VisionSearchBar';

function matchSummary(item: VisionAnalysisListItem) {
  if (item.alcohol) return item.alcohol.korName;
  const [first, ...rest] = item.candidates;
  if (first) return rest.length > 0 ? `${first.korName} 외 ${rest.length}개` : first.korName;
  return null;
}

export function VisionAnalysisListPage() {
  const params = useListParams();
  const prefetch = useVisionPrefetch();
  const { keyword, outcome, page, size, openId } = params;
  const { data, isLoading } = useVisionAnalysisList({
    keyword: keyword || undefined,
    outcome,
    page,
    size,
  });
  const isFiltered = Boolean(keyword || outcome);

  return (
    <div className="space-y-6">
      <PageHeader
        title="분석 기록"
        description="라벨 사진을 분석한 결과를 최근 순으로 조회합니다."
        actions={
          <Button asChild>
            <Link to="/vision/analyze">사진 분석</Link>
          </Button>
        }
      />

      <VisionSearchBar keyword={keyword} onSearch={params.setKeyword}>
        <Select
          value={outcome ?? 'ALL'}
          onValueChange={(value) =>
            params.setOutcome(value === 'ALL' ? undefined : (value as VisionOutcome))
          }
        >
          <SelectTrigger className="h-10 flex-1 sm:w-[150px] sm:flex-none" aria-label="결과 필터">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">결과 전체</SelectItem>
            {VISION_OUTCOMES.map((value) => (
              <SelectItem key={value} value={value}>
                {VISION_OUTCOME_MAP[value].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </VisionSearchBar>

      {isLoading ? (
        <p className="rounded-lg border py-8 text-center text-muted-foreground">로딩 중...</p>
      ) : !data || data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border py-8">
          <ScanSearch className="h-8 w-8 text-muted-foreground/50" aria-hidden />
          <span className="text-muted-foreground">
            {isFiltered ? '검색 결과가 없습니다.' : '분석 기록이 없습니다.'}
          </span>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-lg border">
          {data.items.map((item) => (
            <VisionExpandableItem
              key={item.id}
              id={item.id}
              open={openId === item.id}
              onToggle={() => params.toggleOpen(item.id)}
              onPrefetch={() => void prefetch.analysis(item.id)}
              summary={
                <span className="grid gap-x-4 gap-y-1 xl:grid-cols-[48px_88px_minmax(0,1.4fr)_minmax(0,1fr)_64px_150px] xl:items-center">
                  <span className="flex items-center gap-2 xl:contents">
                    <span className="font-mono text-xs text-muted-foreground">#{item.id}</span>
                    <span>
                      <VisionOutcomeBadge outcome={item.outcome} />
                    </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium [overflow-wrap:anywhere]">
                      {item.label?.englishName || '이름을 읽지 못함'}
                    </span>
                    {item.label?.koreanName && (
                      <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        {item.label.koreanName}
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 text-sm [overflow-wrap:anywhere]">
                    {matchSummary(item) ?? <span className="text-muted-foreground">-</span>}
                  </span>
                  <span className="flex gap-3 text-xs text-muted-foreground xl:contents">
                    <span className="font-mono xl:text-right">{formatElapsed(item.elapsedMs)}</span>
                    <span>{formatDateTime(item.createAt)}</span>
                  </span>
                </span>
              }
            >
              <VisionAnalysisPanel analysisId={item.id} onDeleted={params.closeOpen} />
            </VisionExpandableItem>
          ))}
        </ul>
      )}

      {data && data.items.length > 0 && (
        <Pagination
          currentPage={data.meta.page}
          totalPages={data.meta.totalPages}
          totalElements={data.meta.totalElements}
          pageSize={size}
          currentItemCount={data.items.length}
          hasNext={data.meta.hasNext}
          onPageChange={params.setPage}
          onPageSizeChange={params.setSize}
        />
      )}
    </div>
  );
}
