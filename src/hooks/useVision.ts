/**
 * 라벨 사진 분석 API 훅
 */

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
