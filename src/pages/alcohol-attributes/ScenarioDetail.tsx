import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { DetailPageHeader } from '@/components/common/DetailPageHeader';
import { Button } from '@/components/ui/button';
import { useAlcoholScenarioDetail } from '@/hooks/useAlcoholScenarios';
import { ScenarioEditor } from './variants/a/AttributeScenarioPanel';

export function ScenarioDetailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const groupId = Number(params.get('groupId'));
  const scenarioId = Number(useParams().scenarioId);
  const valid = [groupId, scenarioId].every((id) => Number.isSafeInteger(id) && id > 0);
  const detail = useAlcoholScenarioDetail(groupId, scenarioId, valid);
  const back = () => {
    if (location.state?.listUrl) navigate(-1);
    else
      navigate(valid ? `/attributes/scenarios?groupId=${groupId}` : '/attributes/scenarios', {
        replace: true,
      });
  };
  return (
    <div className="space-y-6">
      <DetailPageHeader title={detail.data?.scenario.title ?? '시나리오'} onBack={back} />
      {!valid ? (
        <p role="alert">그룹과 시나리오를 확인해 주세요.</p>
      ) : detail.isPending ? (
        <p role="status">시나리오를 불러오는 중입니다.</p>
      ) : detail.isError ? (
        <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
          시나리오를 불러오지 못했습니다.
          <Button variant="outline" size="sm" onClick={() => void detail.refetch()}>
            다시 시도
          </Button>
        </div>
      ) : (
        <ScenarioEditor key={scenarioId} active standalone detail={detail.data} />
      )}
    </div>
  );
}
