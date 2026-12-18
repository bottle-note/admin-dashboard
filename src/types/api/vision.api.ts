/**
 * Vision API 타입 정의
 * 어드민 라벨 사진 분석 API 스펙
 */

// ============================================
// API 엔드포인트 정의
// ============================================

export const VisionApi = {
  /** 라벨 사진 분석 (multipart, 필드명 photo) */
  analyze: { endpoint: '/admin/api/v1/vision/analyses', method: 'POST' },
  /** 분석 기록 목록 조회 */
  analysisList: { endpoint: '/admin/api/v1/vision/analyses', method: 'GET' },
  /** 분석 기록 상세 조회 */
  analysisDetail: { endpoint: '/admin/api/v1/vision/analyses/:analysisId', method: 'GET' },
  /** 분석 기록 삭제 */
  analysisDelete: { endpoint: '/admin/api/v1/vision/analyses/:analysisId', method: 'DELETE' },
  /** 분석이 부른 LLM의 요청과 응답 */
  analysisLlmCalls: {
    endpoint: '/admin/api/v1/vision/analyses/:analysisId/llm-calls',
    method: 'GET',
  },
  /** 등록 요청 생성 */
  registrationCreate: { endpoint: '/admin/api/v1/vision/registration-requests', method: 'POST' },
  /** 등록 요청 목록 조회 */
  registrationList: { endpoint: '/admin/api/v1/vision/registration-requests', method: 'GET' },
  /** 등록 요청 상세 조회 */
  registrationDetail: {
    endpoint: '/admin/api/v1/vision/registration-requests/:registrationId',
    method: 'GET',
  },
} as const;

// ============================================
// 공통 타입
// ============================================

/** 분석 결과 종류 */
export type VisionOutcome =
  | 'MATCHED'
  | 'CANDIDATES'
  | 'NO_MATCH'
  | 'UNREADABLE'
  | 'NOT_BOTTLE'
  | 'FAILED';

/** 분석 단계 */
export type VisionStage =
  | 'ADMISSION'
  | 'PREPROCESS'
  | 'LABEL_CACHE'
  | 'PHOTO_GATE'
  | 'LABEL_READING'
  | 'EVIDENCE'
  | 'CANDIDATE_LOOKUP'
  | 'SCORING'
  | 'CANDIDATE_PICK'
  | 'RECORD';

/** 라벨에서 읽은 내용 */
export interface VisionLabel {
  bottle: boolean;
  labelLegible: boolean;
  englishName: string | null;
  koreanName: string | null;
  visibleText: string | null;
  caskText: string | null;
  editionText: string | null;
  vintageText: string | null;
}

/** 분석이 찾은 주류 */
export interface VisionAlcohol {
  alcoholId: number;
  korName: string;
  engName: string;
}

/** 단계별 처리 기록 */
export interface VisionStageRecord {
  /** 이 화면이 모르는 이후 버전의 단계면 null */
  stage: VisionStage | null;
  outcome: string | null;
  elapsedMs: number;
}

/** 페이지 기반 목록 요청 파라미터 */
export interface VisionPageParams {
  /** 라벨의 영문 이름, 한글 이름, 보이는 글자에 포함된 말 (100자 이하) */
  keyword?: string;
  /** 페이지 번호 (기본값: 0) */
  page?: number;
  /** 페이지 크기 (1~100, 기본값: 20) */
  size?: number;
}

/** 분석 기록 목록 요청 파라미터 */
export interface VisionAnalysisSearchParams extends VisionPageParams {
  /** 분석 결과 필터 */
  outcome?: VisionOutcome;
}

/** 페이지 기반 목록 메타 */
export interface VisionPageMeta {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
}

// ============================================
// API 타입 정의
// ============================================

/** 사진 분석 응답 */
export interface VisionAnalysisResult {
  analysisId: number;
  outcome: VisionOutcome;
  alcohol: VisionAlcohol | null;
  candidates: VisionAlcohol[];
  label: VisionLabel | null;
  labelCacheHit: boolean;
  stages: VisionStageRecord[];
  elapsedMs: number;
}

/** 분석 기록 목록 아이템 */
export interface VisionAnalysisListItem {
  id: number;
  outcome: VisionOutcome;
  failureStage: VisionStage | null;
  failureReason: string | null;
  label: VisionLabel | null;
  alcohol: VisionAlcohol | null;
  candidates: VisionAlcohol[];
  elapsedMs: number;
  createAt: string;
}

/** 분석 기록 상세 */
export interface VisionAnalysisDetail extends VisionAnalysisListItem {
  photoUrl: string | null;
  photoFingerprint: string | null;
  photoBytes: number | null;
  photoWidth: number | null;
  photoHeight: number | null;
  gateChoice: string | null;
  gateConfidence: number | null;
  labelCacheHit: boolean;
  stages: VisionStageRecord[];
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

/** 분석이 부른 LLM 호출 한 건 */
export interface VisionLlmCall {
  /** PHOTO_GATE, LABEL_READING, CANDIDATE_PICK. 이후 버전의 단계일 수 있다 */
  stage: string;
  model: string | null;
  promptVersion: string | null;
  instructions: string | null;
  options: Record<string, string> | null;
  choice: string | null;
  probabilities: Record<string, number> | null;
  confidence: number | null;
  /** 구조화 출력 원문(JSON 문자열). 라벨 판독에만 있다 */
  output: string | null;
  failure: string | null;
  inputTokens: number;
  outputTokens: number;
  elapsedMs: number | null;
}

/** 등록 요청 생성 요청 */
export interface VisionRegistrationCreateRequest {
  analysisId: number;
}

/** 등록 요청 */
export interface VisionRegistrationRequest {
  id: number;
  analysisId: number;
  label: VisionLabel | null;
  photoUrl: string | null;
  createAt: string;
}
