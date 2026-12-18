/**
 * 분석 기록 한 건의 상세 내용. 목록에서 펼친 영역과 상세 페이지가 함께 쓴다
 */

import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Trash2 } from 'lucide-react';
import { DeleteConfirmDialog } from '@/components/common/DeleteConfirmDialog';
import type { VisionStage } from '@/types/api';
import { VisionLlmCallDialog } from './VisionLlmCallDialog';
import { Button } from '@/components/ui/button';
import {
  useVisionAnalysisDelete,
  useVisionAnalysisDetail,
  useVisionRegistrationCreate,
} from '@/hooks/useVision';
import {
  VISION_OUTCOME_MAP,
  VISION_STAGE_LABELS,
  VISION_STAGE_LLM,
  VISION_STAGE_OUTCOME_LABELS,
  allowsRegistrationRequest,
  formatElapsed,
} from './vision-display';
import {
  Field,
  LlmBadge,
  VisionAlcoholLinks,
  VisionLabelFields,
  VisionPanelSkeleton,
  VisionPhoto,
} from './vision-shared';

function formatBytes(bytes: number | null) {
  if (bytes == null) return '-';
  return bytes < 1024 * 1024
    ? `${Math.round(bytes / 1024).toLocaleString()}KB`
    : `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

interface VisionAnalysisPanelProps {
  analysisId: number;
  /** 삭제를 마친 뒤 호출한다 */
  onDeleted: () => void;
}

export function VisionAnalysisPanel({ analysisId, onDeleted }: VisionAnalysisPanelProps) {
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [llmStage, setLlmStage] = useState<VisionStage | null>(null);
  const { data: analysis, isLoading } = useVisionAnalysisDetail(analysisId);
  const deleteMutation = useVisionAnalysisDelete();
  const registration = useVisionRegistrationCreate();

  if (isLoading) return <VisionPanelSkeleton />;
  if (!analysis) {
    return <p className="py-6 text-center text-muted-foreground">분석 기록을 찾을 수 없습니다.</p>;
  }

  const others = analysis.candidates.filter(
    (candidate) => candidate.alcoholId !== analysis.alcohol?.alcoholId
  );

  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
      <div className="space-y-3 md:sticky md:top-4 md:self-start">
        <VisionPhoto url={analysis.photoUrl} alt="분석한 라벨 사진" />
        <dl className="grid grid-cols-2 gap-4">
          <Field label="크기">
            {analysis.photoWidth && analysis.photoHeight
              ? `${analysis.photoWidth} × ${analysis.photoHeight}`
              : '-'}
          </Field>
          <Field label="용량">{formatBytes(analysis.photoBytes)}</Field>
        </dl>
      </div>

      <div className="min-w-0 space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          {allowsRegistrationRequest(analysis.outcome) && (
            <Button
              type="button"
              variant="outline"
              className="h-10"
              disabled={registration.isPending}
              onClick={() =>
                registration.mutate(analysis.id, {
                  onSuccess: (request) =>
                    navigate(`/vision/registration-requests?open=${request.id}`),
                })
              }
            >
              {registration.isPending ? '요청 중...' : '등록 요청'}
            </Button>
          )}
          <Button
            type="button"
            variant="destructive"
            className="h-10"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="mr-2 h-4 w-4" aria-hidden />
            삭제
          </Button>
        </div>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">결과</h3>
          <p className="text-sm text-muted-foreground">
            {VISION_OUTCOME_MAP[analysis.outcome]?.description}
          </p>
          {analysis.outcome === 'FAILED' && (
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="실패한 단계">
                {analysis.failureStage
                  ? (VISION_STAGE_LABELS[analysis.failureStage] ?? analysis.failureStage)
                  : '-'}
              </Field>
              <Field label="실패 이유">{analysis.failureReason || '-'}</Field>
            </dl>
          )}
          {analysis.alcohol && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">찾은 술</h4>
              <VisionAlcoholLinks alcohols={[analysis.alcohol]} />
            </div>
          )}
          {others.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">{analysis.alcohol ? '다른 후보' : '후보'}</h4>
              <VisionAlcoholLinks alcohols={others} />
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">라벨에서 읽은 내용</h3>
          <VisionLabelFields label={analysis.label} />
        </section>

        <details className="group space-y-3 rounded-lg border px-4 py-3 [&[open]>summary]:mb-3">
          <summary className="cursor-pointer select-none text-sm font-semibold marker:text-muted-foreground">
            처리 과정과 AI 사용량
            <span className="ml-2 font-normal text-muted-foreground">
              {formatElapsed(analysis.elapsedMs)}
            </span>
          </summary>
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <Field label="전체 시간">{formatElapsed(analysis.elapsedMs)}</Field>
            <Field label="AI 모델">{analysis.model || '-'}</Field>
            <Field label="판독 캐시">{analysis.labelCacheHit ? '사용함' : '사용 안 함'}</Field>
            <Field label="입력 토큰">{analysis.inputTokens?.toLocaleString() ?? '-'}</Field>
            <Field label="출력 토큰">{analysis.outputTokens?.toLocaleString() ?? '-'}</Field>
            <Field label="사진 판정">
              {analysis.gateChoice
                ? `${analysis.gateChoice}${
                    analysis.gateConfidence != null
                      ? ` (${Math.round(analysis.gateConfidence * 100)}%)`
                      : ''
                  }`
                : '-'}
            </Field>
          </dl>
          {analysis.stages.length > 0 && (
            <ol className="divide-y rounded-lg border text-sm">
              {analysis.stages.map((stage, index) => {
                const llm = stage.stage ? VISION_STAGE_LLM[stage.stage] : undefined;
                const row = (
                  <>
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      {stage.stage
                        ? (VISION_STAGE_LABELS[stage.stage] ?? stage.stage)
                        : '알 수 없는 단계'}
                      {stage.stage && VISION_STAGE_LLM[stage.stage] && (
                        <LlmBadge name={VISION_STAGE_LLM[stage.stage]!} />
                      )}
                    </span>
                    <span
                      className={`text-xs ${stage.outcome === 'FAILED' ? 'text-destructive' : 'text-muted-foreground'}`}
                    >
                      {stage.outcome
                        ? (VISION_STAGE_OUTCOME_LABELS[stage.outcome] ?? stage.outcome)
                        : '-'}
                    </span>
                    <span className="w-14 text-right font-mono text-xs">
                      {formatElapsed(stage.elapsedMs)}
                    </span>
                  </>
                );
                return (
                  <li key={`${stage.stage}-${index}`}>
                    {llm && stage.stage ? (
                      <button
                        type="button"
                        onClick={() => setLlmStage(stage.stage)}
                        aria-label={`${VISION_STAGE_LABELS[stage.stage] ?? stage.stage} 요청과 응답 보기`}
                        className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        {row}
                      </button>
                    ) : (
                      <div className="flex items-center gap-3 px-3 py-2">{row}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          <p className="text-xs text-muted-foreground">
            LLM 표시가 붙은 단계를 누르면 보낸 요청과 받은 응답을 볼 수 있습니다.
          </p>
        </details>
      </div>

      <VisionLlmCallDialog
        analysisId={analysis.id}
        stage={llmStage}
        onOpenChange={(open) => {
          if (!open) setLlmStage(null);
        }}
      />

      <DeleteConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="분석 기록을 삭제할까요?"
        description="기록과 사진을 삭제합니다. 등록 요청이 남아 있는 사진은 지우지 않습니다."
        isPending={deleteMutation.isPending}
        closeOnConfirm={false}
        onConfirm={() => deleteMutation.mutate(analysis.id, { onSuccess: onDeleted })}
      />
    </div>
  );
}
