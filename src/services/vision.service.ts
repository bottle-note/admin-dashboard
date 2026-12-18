/**
 * Vision API 서비스
 * 어드민용 라벨 사진 분석과 등록 요청 API
 */

import { apiClient } from '@/lib/api-client';
import { createQueryKeys } from '@/hooks/useApiQuery';
import {
  VisionApi,
  type VisionAnalysisDetail,
  type VisionAnalysisListItem,
  type VisionAnalysisResult,
  type VisionAnalysisSearchParams,
  type VisionLlmCall,
  type VisionPageMeta,
  type VisionPageParams,
  type VisionRegistrationCreateRequest,
  type VisionRegistrationRequest,
} from '@/types/api';

// ============================================
// Query Keys
// ============================================

export const visionAnalysisKeys = createQueryKeys('vision-analyses');
export const visionRegistrationKeys = createQueryKeys('vision-registration-requests');

// ============================================
// Types
// ============================================

export interface VisionListResponse<T> {
  items: T[];
  meta: VisionPageMeta;
}

// AI 판독까지 기다려야 해서 기본 timeout(10초)보다 길게 잡는다
const ANALYZE_TIMEOUT_MS = 60_000;

async function fetchPage<T>(
  endpoint: string,
  params?: VisionPageParams
): Promise<VisionListResponse<T>> {
  const response = await apiClient.get<T[]>(endpoint, { params });
  const items = response.data ?? [];

  return {
    items,
    meta: {
      page: response.meta.page ?? 0,
      size: response.meta.size ?? 20,
      totalElements: response.meta.totalElements ?? items.length,
      totalPages: response.meta.totalPages ?? 1,
      hasNext: response.meta.hasNext ?? false,
    },
  };
}

// ============================================
// Service
// ============================================

export const visionService = {
  /** 라벨 사진 한 장을 분석한다 */
  analyze: async (photo: File): Promise<VisionAnalysisResult> => {
    const formData = new FormData();
    formData.append('photo', photo);

    return apiClient.post<VisionAnalysisResult, FormData>(VisionApi.analyze.endpoint, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: ANALYZE_TIMEOUT_MS,
    });
  },

  /** 분석 기록 목록 조회 */
  analysisList: (params?: VisionAnalysisSearchParams) =>
    fetchPage<VisionAnalysisListItem>(VisionApi.analysisList.endpoint, params),

  /** 분석 기록 상세 조회 */
  analysisDetail: async (analysisId: number): Promise<VisionAnalysisDetail> => {
    const endpoint = VisionApi.analysisDetail.endpoint.replace(':analysisId', String(analysisId));
    const response = await apiClient.get<VisionAnalysisDetail>(endpoint);
    return response.data;
  },

  /** 분석이 부른 LLM의 요청과 응답 */
  analysisLlmCalls: async (analysisId: number): Promise<VisionLlmCall[]> => {
    const endpoint = VisionApi.analysisLlmCalls.endpoint.replace(':analysisId', String(analysisId));
    const response = await apiClient.get<VisionLlmCall[]>(endpoint);
    return response.data ?? [];
  },

  /** 분석 기록 삭제 */
  analysisDelete: async (analysisId: number): Promise<void> => {
    const endpoint = VisionApi.analysisDelete.endpoint.replace(':analysisId', String(analysisId));
    await apiClient.delete(endpoint);
  },

  /** 분석 결과로 주류 등록 요청을 남긴다 */
  registrationCreate: async (analysisId: number): Promise<VisionRegistrationRequest> => {
    return apiClient.post<VisionRegistrationRequest, VisionRegistrationCreateRequest>(
      VisionApi.registrationCreate.endpoint,
      { analysisId }
    );
  },

  /** 등록 요청 목록 조회 */
  registrationList: (params?: VisionPageParams) =>
    fetchPage<VisionRegistrationRequest>(VisionApi.registrationList.endpoint, params),

  /** 등록 요청 상세 조회 */
  registrationDetail: async (registrationId: number): Promise<VisionRegistrationRequest> => {
    const endpoint = VisionApi.registrationDetail.endpoint.replace(
      ':registrationId',
      String(registrationId)
    );
    const response = await apiClient.get<VisionRegistrationRequest>(endpoint);
    return response.data;
  },
};
