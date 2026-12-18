/**
 * 라벨 사진 분석 화면이 함께 쓰는 표시 규칙
 */

import { useSearchParams } from 'react-router';
import type { VisionOutcome, VisionStage } from '@/types/api';

type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

export const VISION_OUTCOME_MAP: Record<
  VisionOutcome,
  { label: string; variant: BadgeVariant; description: string }
> = {
  MATCHED: {
    label: '확정',
    variant: 'default',
    description: '라벨과 일치하는 술을 하나로 좁혔습니다.',
  },
  CANDIDATES: {
    label: '후보 있음',
    variant: 'secondary',
    description: '비슷한 술이 여러 개라 하나로 정하지 못했습니다.',
  },
  NO_MATCH: {
    label: '일치 없음',
    variant: 'outline',
    description: '라벨은 읽었지만 등록된 술 중에 맞는 것이 없습니다.',
  },
  UNREADABLE: {
    label: '판독 불가',
    variant: 'outline',
    description: '라벨 글자를 읽지 못했습니다.',
  },
  NOT_BOTTLE: {
    label: '술병 아님',
    variant: 'outline',
    description: '술병 사진으로 보이지 않습니다.',
  },
  FAILED: {
    label: '실패',
    variant: 'destructive',
    description: '분석 도중 오류가 발생했습니다.',
  },
};

export const VISION_STAGE_LABELS: Record<VisionStage, string> = {
  ADMISSION: '한도 확인',
  PREPROCESS: '사진 전처리',
  LABEL_CACHE: '판독 캐시 확인',
  PHOTO_GATE: '술병 사진 판정',
  LABEL_READING: '라벨 판독',
  EVIDENCE: '단서 추출',
  CANDIDATE_LOOKUP: '후보 조회',
  SCORING: '점수 계산',
  RECORD: '기록 저장',
};

/** 등록 요청은 후보가 있거나 일치하는 술이 없을 때만 남길 수 있다 */
export function allowsRegistrationRequest(outcome: VisionOutcome) {
  return outcome === 'CANDIDATES' || outcome === 'NO_MATCH';
}

export function formatDateTime(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString('ko-KR') : '-';
}

export function formatElapsed(ms: number | null | undefined) {
  if (ms == null) return '-';
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}초`;
}

export const VISION_OUTCOMES = Object.keys(VISION_OUTCOME_MAP) as VisionOutcome[];

/** 목록의 검색어·필터·페이지·펼친 항목을 URL 쿼리로 관리한다 */
export function useListParams() {
  const [urlParams, setUrlParams] = useSearchParams();
  const outcomeParam = urlParams.get('outcome') as VisionOutcome | null;

  const update = (updates: Record<string, string | undefined>) => {
    const params = new URLSearchParams(urlParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === '') params.delete(key);
      else params.set(key, value);
    });
    if (params.get('page') === '0') params.delete('page');
    if (params.get('size') === '20') params.delete('size');
    setUrlParams(params);
  };

  return {
    keyword: urlParams.get('keyword') ?? '',
    outcome: outcomeParam && VISION_OUTCOMES.includes(outcomeParam) ? outcomeParam : undefined,
    page: Number(urlParams.get('page')) || 0,
    size: Number(urlParams.get('size')) || 20,
    openId: Number(urlParams.get('open')) || undefined,
    // 조건이 바뀌면 첫 페이지로 돌아가고 펼친 항목을 닫는다
    setKeyword: (keyword: string) =>
      update({ keyword: keyword.trim(), page: undefined, open: undefined }),
    setOutcome: (outcome: VisionOutcome | undefined) =>
      update({ outcome, page: undefined, open: undefined }),
    setPage: (page: number) => update({ page: String(page), open: undefined }),
    setSize: (size: number) => update({ size: String(size), page: undefined, open: undefined }),
    toggleOpen: (id: number) =>
      update({ open: Number(urlParams.get('open')) === id ? undefined : String(id) }),
    closeOpen: () => update({ open: undefined }),
  };
}
