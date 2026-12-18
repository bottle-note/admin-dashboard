/**
 * 라벨 사진 분석에서 남긴 주류 등록 요청 목록 (ROOT_ADMIN 전용)
 * - 검색어·페이지·펼친 항목은 URL 쿼리로 관리한다
 * - 항목을 누르면 페이지를 옮기지 않고 아래로 상세가 펼쳐진다
 */

import { Inbox } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Pagination } from '@/components/common/Pagination';
import { useVisionRegistrationList, useVisionPrefetch } from '@/hooks/useVision';
import { formatDateTime, useListParams } from './vision-display';
import { VisionExpandableItem } from './vision-shared';
import { VisionRegistrationPanel } from './VisionRegistrationPanel';
import { VisionSearchBar } from './VisionSearchBar';

export function VisionRegistrationRequestListPage() {
  const params = useListParams();
  const prefetch = useVisionPrefetch();
  const { keyword, page, size, openId } = params;
  const { data, isLoading } = useVisionRegistrationList({
    keyword: keyword || undefined,
    page,
    size,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="등록 요청"
        description="분석에서 맞는 술을 찾지 못해 새로 등록해 달라고 남긴 요청입니다."
      />

      <VisionSearchBar keyword={keyword} onSearch={params.setKeyword} />

      {isLoading ? (
        <p className="rounded-lg border py-8 text-center text-muted-foreground">로딩 중...</p>
      ) : !data || data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border py-8">
          <Inbox className="h-8 w-8 text-muted-foreground/50" aria-hidden />
          <span className="text-muted-foreground">
            {keyword ? '검색 결과가 없습니다.' : '등록 요청이 없습니다.'}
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
              onPrefetch={() => void prefetch.registration(item.id)}
              summary={
                <span className="flex items-center gap-3">
                  {item.photoUrl ? (
                    <img
                      src={item.photoUrl}
                      alt=""
                      loading="lazy"
                      className="h-12 w-10 shrink-0 rounded border bg-muted/30 object-cover"
                    />
                  ) : (
                    <span className="h-12 w-10 shrink-0 rounded border bg-muted/30" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium [overflow-wrap:anywhere]">
                      {item.label?.englishName || '이름을 읽지 못함'}
                    </span>
                    {item.label?.koreanName && (
                      <span className="block text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        {item.label.koreanName}
                      </span>
                    )}
                    <span className="block text-xs text-muted-foreground">
                      요청 #{item.id} · 분석 #{item.analysisId} · {formatDateTime(item.createAt)}
                    </span>
                  </span>
                </span>
              }
            >
              <VisionRegistrationPanel registrationId={item.id} />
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
