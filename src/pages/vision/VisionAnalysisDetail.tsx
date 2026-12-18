/**
 * 라벨 사진 분석 기록 상세 (ROOT_ADMIN 전용)
 * - 분석 화면에서 바로 넘어오는 주소. 목록에서는 같은 내용을 펼쳐서 본다
 */

import { useNavigate, useParams } from 'react-router';
import { DetailPageHeader } from '@/components/common/DetailPageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { VisionAnalysisPanel } from './VisionAnalysisPanel';

export function VisionAnalysisDetailPage() {
  const navigate = useNavigate();
  const analysisId = Number(useParams().analysisId) || 0;
  const goBack = () => navigate('/vision/analyses');

  return (
    <div className="space-y-6">
      <DetailPageHeader title={`분석 기록 #${analysisId}`} onBack={goBack} />
      <Card>
        <CardContent className="p-4 sm:p-6">
          <VisionAnalysisPanel analysisId={analysisId} onDeleted={goBack} />
        </CardContent>
      </Card>
    </div>
  );
}
