/**
 * 등록 요청 한 건의 상세 내용. 목록에서 펼친 영역과 상세 페이지가 함께 쓴다
 */

import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVisionRegistrationDetail } from '@/hooks/useVision';
import { VisionLabelFields, VisionPhoto } from './vision-shared';

export function VisionRegistrationPanel({ registrationId }: { registrationId: number }) {
  const { data: request, isLoading } = useVisionRegistrationDetail(registrationId);

  if (isLoading) return <p className="py-6 text-center text-muted-foreground">로딩 중...</p>;
  if (!request) {
    return <p className="py-6 text-center text-muted-foreground">등록 요청을 찾을 수 없습니다.</p>;
  }

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
      <VisionPhoto url={request.photoUrl} alt="등록을 요청한 라벨 사진" />

      <div className="min-w-0 space-y-4">
        <h3 className="text-sm font-semibold">라벨에서 읽은 내용</h3>
        <VisionLabelFields label={request.label} />
        <p className="text-xs text-muted-foreground">
          위스키 추가 화면에는 값이 자동으로 채워지지 않습니다. 위 내용을 보고 직접 입력하세요.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button asChild className="h-10">
            <Link to="/whisky/new">
              <Plus className="mr-2 h-4 w-4" aria-hidden />
              위스키 추가
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
