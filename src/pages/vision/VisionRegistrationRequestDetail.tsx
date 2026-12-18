/**
 * 주류 등록 요청 상세 (ROOT_ADMIN 전용)
 * - 주소로 바로 들어올 때 쓴다. 목록에서는 같은 내용을 펼쳐서 본다
 */

import { useNavigate, useParams } from 'react-router';
import { DetailPageHeader } from '@/components/common/DetailPageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { VisionRegistrationPanel } from './VisionRegistrationPanel';

export function VisionRegistrationRequestDetailPage() {
  const navigate = useNavigate();
  const registrationId = Number(useParams().registrationId) || 0;

  return (
    <div className="space-y-6">
      <DetailPageHeader
        title={`등록 요청 #${registrationId}`}
        onBack={() => navigate('/vision/registration-requests')}
      />
      <Card>
        <CardContent className="p-4 sm:p-6">
          <VisionRegistrationPanel registrationId={registrationId} />
        </CardContent>
      </Card>
    </div>
  );
}
