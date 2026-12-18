/**
 * 라벨 사진 분석 페이지 (ROOT_ADMIN 전용)
 * - 사진 한 장을 올려 라벨을 판독하고 등록된 술과 맞춰 본다
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ImageUp, Loader2 } from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MAX_PHOTO_BYTES, shrinkPhoto } from './shrink-photo';
import { useVisionAnalyze, useVisionRegistrationCreate } from '@/hooks/useVision';
import type { VisionAnalysisResult } from '@/types/api';
import { VISION_OUTCOME_MAP, allowsRegistrationRequest, formatElapsed } from './vision-display';
import { VisionAlcoholLinks, VisionLabelFields, VisionOutcomeBadge } from './vision-shared';

const ALLOWED_TYPES = ['image/jpeg', 'image/heic', 'image/heif'];
const ALLOWED_EXTENSIONS = /\.(jpe?g|heic|heif)$/i;

function isAllowedFormat(file: File) {
  // HEIC는 브라우저가 type을 비워 줄 수 있어 확장자도 함께 본다
  return (
    ALLOWED_TYPES.includes(file.type) || (file.type === '' && ALLOWED_EXTENSIONS.test(file.name))
  );
}

function formatMb(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

export function VisionAnalyzePage() {
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const analyze = useVisionAnalyze();
  const registration = useVisionRegistrationCreate();
  const result = analyze.data;
  const previewUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const handlePhotoChange = async (file: File | undefined) => {
    analyze.reset();
    registration.reset();
    setPreviewFailed(false);
    setPhoto(null);
    setPhotoError(null);
    setPhotoNotice(null);
    if (!file) return;
    if (!isAllowedFormat(file)) {
      setPhotoError('JPEG 또는 HEIC 사진만 올릴 수 있습니다.');
      return;
    }
    if (file.size <= MAX_PHOTO_BYTES) {
      setPhoto(file);
      return;
    }

    const shrunk = await shrinkPhoto(file);
    if (!shrunk) {
      setPhotoError(
        '사진이 4MB를 넘고 이 브라우저에서 줄일 수 없습니다. 더 작은 사진을 올려 주세요.'
      );
      return;
    }
    setPhoto(shrunk);
    setPhotoNotice(
      `4MB를 넘어 자동으로 줄였습니다. (${formatMb(file.size)} → ${formatMb(shrunk.size)})`
    );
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
                    {photo ? `${photo.name} (미리보기를 지원하지 않는 형식)` : '사진을 선택하세요'}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="vision-photo" className="text-sm font-medium">
                라벨 사진
              </label>
              <input
                id="vision-photo"
                type="file"
                accept="image/jpeg,image/heic,image/heif,.jpg,.jpeg,.heic,.heif"
                aria-describedby="vision-photo-help"
                aria-invalid={photoError ? true : undefined}
                onChange={(event) => void handlePhotoChange(event.target.files?.[0])}
                className="block w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-2.5 file:text-sm file:font-medium hover:file:bg-muted"
              />
              <p id="vision-photo-help" className="text-xs text-muted-foreground">
                JPEG 또는 HEIC 한 장. 휴대폰에서는 바로 촬영할 수 있고, 4MB를 넘으면 자동으로 줄여서
                올립니다.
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
              disabled={!photo || analyze.isPending}
              onClick={() => {
                if (!photo) return;
                registration.reset();
                analyze.mutate(photo);
              }}
            >
              {analyze.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
              {analyze.isPending ? '분석 중...' : '분석하기'}
            </Button>
            {analyze.isPending && (
              <p className="text-center text-xs text-muted-foreground" role="status">
                보통 2~10초 걸립니다.
              </p>
            )}
          </CardContent>
        </Card>

        {result ? (
          <AnalysisResult
            result={result}
            registrationId={registration.data?.id}
            isRequesting={registration.isPending}
            onRequest={() => registration.mutate(result.analysisId)}
          />
        ) : (
          <Card className="flex min-h-[240px] items-center justify-center">
            <p className="px-6 text-center text-sm text-muted-foreground">
              {analyze.isPending
                ? '라벨을 읽고 있습니다.'
                : '사진을 올리고 분석하면 결과가 여기에 표시됩니다.'}
            </p>
          </Card>
        )}
      </div>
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

  return (
    <section aria-label="분석 결과" className="space-y-6">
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
