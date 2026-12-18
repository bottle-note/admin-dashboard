/**
 * 라벨 사진 분석 페이지 (ROOT_ADMIN 전용)
 * - 사진 한 장을 올려 라벨을 판독하고 등록된 술과 맞춰 본다
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ImageUp, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { VisionAnalysisProgress } from './VisionAnalysisProgress';
import { preparePhoto } from './prepare-photo';
import { useVisionAnalyze, useVisionRegistrationCreate } from '@/hooks/useVision';
import type { VisionAnalysisResult, VisionStage } from '@/types/api';
import { VisionLlmCallDialog } from './VisionLlmCallDialog';
import { VISION_OUTCOME_MAP, allowsRegistrationRequest, formatElapsed } from './vision-display';
import { VisionAlcoholLinks, VisionLabelFields, VisionOutcomeBadge } from './vision-shared';
import { revealInScrollContainer } from './scroll-reveal';

export function VisionAnalyzePage() {
  // 서버에 보낼 사진. 형식 변환이나 축소를 거친 결과다
  const [photo, setPhoto] = useState<File | null>(null);
  // 사용자가 고른 원본. 준비가 끝나기 전에도 바로 미리보기에 쓴다
  const [selected, setSelected] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const analyze = useVisionAnalyze();
  const registration = useVisionRegistrationCreate();
  const result = analyze.data;
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [replayed, setReplayed] = useState(false);
  const handleReplayEnd = useCallback(() => setReplayed(true), []);
  const [llmStage, setLlmStage] = useState<VisionStage | null>(null);
  // 사진을 연달아 고르면 마지막 선택의 준비 결과만 반영한다
  const selection = useRef(0);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handlePhotoChange = async (file: File | undefined) => {
    const current = ++selection.current;
    analyze.reset();
    registration.reset();
    setStartedAt(null);
    setPreviewFailed(false);
    setPhoto(null);
    setPhotoError(null);
    setPhotoNotice(null);
    setSelected(file ?? null);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
    if (!file) return;

    setPreparing(true);
    const prepared = await preparePhoto(file);
    if (current !== selection.current) return;
    setPreparing(false);
    if ('error' in prepared) {
      setPhotoError(prepared.error);
      return;
    }
    setPhoto(prepared.file);
    setPhotoNotice(prepared.notice);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="사진 분석"
        description="술병 라벨 사진을 올리면 라벨을 읽고 등록된 술 중에서 찾아 줍니다."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">라벨 사진</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/30 sm:aspect-[3/4]">
              {previewUrl && !previewFailed ? (
                <img
                  src={previewUrl}
                  alt="올린 라벨 사진 미리보기"
                  className="h-full w-full object-contain"
                  onError={() => setPreviewFailed(true)}
                />
              ) : (
                <div className="flex flex-col items-center gap-2 px-4 text-center text-sm text-muted-foreground">
                  <ImageUp className="h-8 w-8" aria-hidden />
                  <span className="[overflow-wrap:anywhere]">
                    {!selected
                      ? '사진을 선택하세요'
                      : photoError
                        ? selected.name
                        : `${selected.name} (이 브라우저에서는 미리보기를 볼 수 없음)`}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="vision-photo" className="text-sm font-medium">
                라벨 사진
              </label>
              <div className="flex min-w-0 items-center gap-3">
                {/* peer 선택자로 포커스 표시를 옮기려면 input과 버튼 label이 형제여야 한다 */}
                <input
                  id="vision-photo"
                  type="file"
                  accept="image/*,.heic,.heif"
                  aria-describedby="vision-photo-help"
                  aria-invalid={photoError ? true : undefined}
                  // 분석 중에 사진을 바꾸면 이미 보낸 분석 결과를 알리지 않고 버리게 되므로 막는다
                  disabled={analyze.isPending}
                  onChange={(event) => {
                    void handlePhotoChange(event.target.files?.[0]);
                    // 같은 파일을 다시 골라도 change가 일어나도록 비운다
                    event.target.value = '';
                  }}
                  // 같은 파일을 다시 고를 수 있게 값을 비우므로 기본 표시 대신 옆에서 고른 파일 이름을 보여 준다
                  className="peer sr-only"
                />
                <label
                  htmlFor="vision-photo"
                  className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium ring-offset-background hover:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-disabled:cursor-not-allowed peer-disabled:opacity-50"
                >
                  <ImageUp className="h-4 w-4" aria-hidden />
                  {selected ? '다른 사진 고르기' : '사진 고르기'}
                </label>
                <span
                  className="min-w-0 truncate text-sm text-muted-foreground"
                  title={selected?.name}
                >
                  {selected ? selected.name : '고른 사진 없음'}
                </span>
              </div>
              <p id="vision-photo-help" className="text-xs text-muted-foreground">
                사진 한 장. 휴대폰에서는 바로 촬영할 수 있습니다. PNG 같은 형식이나 4MB를 넘는
                사진은 JPEG로 바꿔서 올립니다.
              </p>
              {photoNotice && (
                <p role="status" className="text-xs text-muted-foreground">
                  {photoNotice}
                </p>
              )}
              {photoError && (
                <p role="alert" className="text-sm text-destructive">
                  {photoError}
                </p>
              )}
            </div>

            <Button
              type="button"
              className="h-11 w-full"
              disabled={!photo || preparing || analyze.isPending}
              onClick={() => {
                if (!photo) return;
                registration.reset();
                setReplayed(false);
                setStartedAt(Date.now());
                analyze.mutate(photo);
              }}
            >
              {analyze.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
              {analyze.isPending ? '분석 중...' : preparing ? '사진 준비 중...' : '분석하기'}
            </Button>
            {analyze.isPending && (
              <p className="text-center text-xs text-muted-foreground">보통 2~5초 걸립니다.</p>
            )}
          </CardContent>
        </Card>

        {startedAt !== null ? (
          <div className="min-w-0 space-y-6">
            <Card>
              <CardContent className="p-4 sm:p-6">
                <VisionAnalysisProgress
                  key={startedAt}
                  startedAt={startedAt}
                  stages={result?.stages}
                  totalMs={result?.elapsedMs}
                  failed={analyze.isError}
                  onReplayEnd={handleReplayEnd}
                  onOpenLlm={result?.analysisId ? setLlmStage : undefined}
                />
              </CardContent>
            </Card>
            {result && replayed && (
              <AnalysisResult
                result={result}
                registrationId={registration.data?.id}
                isRequesting={registration.isPending}
                onRequest={() => registration.mutate(result.analysisId)}
              />
            )}
          </div>
        ) : (
          <Card className="flex min-h-[240px] items-center justify-center">
            <p className="px-6 text-center text-sm text-muted-foreground">
              사진을 올리고 분석하면 결과가 여기에 표시됩니다.
            </p>
          </Card>
        )}
      </div>
      {result?.analysisId && (
        <VisionLlmCallDialog
          analysisId={result.analysisId}
          stage={llmStage}
          onOpenChange={(open) => {
            if (!open) setLlmStage(null);
          }}
        />
      )}
    </div>
  );
}

function AnalysisResult({
  result,
  registrationId,
  isRequesting,
  onRequest,
}: {
  result: VisionAnalysisResult;
  registrationId: number | undefined;
  isRequesting: boolean;
  onRequest: () => void;
}) {
  const outcome = VISION_OUTCOME_MAP[result.outcome];
  const others = result.candidates.filter(
    (candidate) => candidate.alcoholId !== result.alcohol?.alcoholId
  );
  const sectionRef = useRef<HTMLElement>(null);

  // 한 줄로 쌓이는 화면에서는 결과가 진행 표시 아래 멀리 생기므로 결과 윗부분이 보이게 옮긴다
  useEffect(() => {
    if (sectionRef.current) revealInScrollContainer(sectionRef.current, 160);
  }, [result.analysisId]);

  return (
    <section ref={sectionRef} aria-label="분석 결과" className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">분석 결과</CardTitle>
            <VisionOutcomeBadge outcome={result.outcome} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={`/vision/analyses?open=${result.analysisId}`}>기록에서 보기</Link>
            </Button>
            {allowsRegistrationRequest(result.outcome) &&
              (registrationId ? (
                <Button asChild variant="outline" size="sm">
                  <Link to={`/vision/registration-requests?open=${registrationId}`}>
                    등록 요청 #{registrationId} 보기
                  </Link>
                </Button>
              ) : (
                <Button type="button" size="sm" disabled={isRequesting} onClick={onRequest}>
                  {isRequesting ? '요청 중...' : '등록 요청'}
                </Button>
              ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            {outcome?.description} 걸린 시간 {formatElapsed(result.elapsedMs)}
            {result.labelCacheHit && ' · 이전 판독 결과를 다시 사용했습니다.'}
          </p>

          {result.alcohol && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium">찾은 술</h3>
              <VisionAlcoholLinks alcohols={[result.alcohol]} />
            </div>
          )}
          {others.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium">{result.alcohol ? '다른 후보' : '후보'}</h3>
              <VisionAlcoholLinks alcohols={others} />
            </div>
          )}
          {allowsRegistrationRequest(result.outcome) && !registrationId && (
            <p className="text-xs text-muted-foreground">
              맞는 술이 없으면 등록 요청을 남겨 두고 나중에 위스키로 추가할 수 있습니다.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">라벨에서 읽은 내용</CardTitle>
        </CardHeader>
        <CardContent>
          <VisionLabelFields label={result.label} />
        </CardContent>
      </Card>
    </section>
  );
}
