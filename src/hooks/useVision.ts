/**
 * 라벨 사진 분석 API 훅
 */

import { useQueryClient } from '@tanstack/react-query';
import { useApiQuery } from './useApiQuery';
import { useApiMutation } from './useApiMutation';
import {
  visionAnalysisKeys,
  visionRegistrationKeys,
  visionService,
} from '@/services/vision.service';
import type { VisionAnalysisSearchParams, VisionPageParams } from '@/types/api';

export function useVisionAnalyze() {
  return useApiMutation(visionService.analyze, {
    // 분석 진행 표시가 실패 이유와 다시 시도할 방법을 함께 보여 주므로 같은 문구를 토스트로 띄우지 않는다
    showErrorToast: false,
    invalidateKeys: [visionAnalysisKeys.all],
  });
}

export function useVisionAnalysisList(params: VisionAnalysisSearchParams) {
  return useApiQuery(visionAnalysisKeys.list({ ...params }), () =>
    visionService.analysisList(params)
  );
}

export function useVisionAnalysisDetail(analysisId: number) {
  return useApiQuery(
    visionAnalysisKeys.detail(analysisId),
    () => visionService.analysisDetail(analysisId),
    { enabled: analysisId > 0 }
  );
}

/** 모달을 열 때만 불러온다. 기록은 바뀌지 않으므로 오래 캐시한다 */
export function useVisionLlmCalls(analysisId: number, enabled: boolean) {
  return useApiQuery(
    [...visionAnalysisKeys.detail(analysisId), 'llm-calls'],
    () => visionService.analysisLlmCalls(analysisId),
    { enabled: enabled && analysisId > 0, staleTime: 5 * 60_000 }
  );
}

export function useVisionAnalysisDelete() {
  return useApiMutation(visionService.analysisDelete, {
    successMessage: '분석 기록을 삭제했습니다.',
    // 삭제된 상세를 다시 조회하지 않도록 목록만 갱신한다
    invalidateKeys: [visionAnalysisKeys.lists()],
  });
}

export function useVisionRegistrationCreate() {
  return useApiMutation(visionService.registrationCreate, {
    successMessage: '등록 요청을 남겼습니다.',
    invalidateKeys: [visionRegistrationKeys.all],
  });
}

export function useVisionRegistrationList(params: VisionPageParams) {
  return useApiQuery(visionRegistrationKeys.list({ ...params }), () =>
    visionService.registrationList(params)
  );
}

export function useVisionRegistrationDetail(registrationId: number) {
  return useApiQuery(
    visionRegistrationKeys.detail(registrationId),
    () => visionService.registrationDetail(registrationId),
    { enabled: registrationId > 0 }
  );
}

/** 목록에서 펼치기 전에 상세를 미리 불러온다 */
export function useVisionPrefetch() {
  const queryClient = useQueryClient();
  return {
    analysis: (analysisId: number) =>
      queryClient.prefetchQuery({
        queryKey: visionAnalysisKeys.detail(analysisId),
        queryFn: () => visionService.analysisDetail(analysisId),
        staleTime: 30_000,
      }),
    registration: (registrationId: number) =>
      queryClient.prefetchQuery({
        queryKey: visionRegistrationKeys.detail(registrationId),
        queryFn: () => visionService.registrationDetail(registrationId),
        staleTime: 30_000,
      }),
  };
}
