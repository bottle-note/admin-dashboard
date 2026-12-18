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
  ADMISSION: '분석 한도 확인',
  PREPROCESS: '사진 크기와 방향 맞추기',
  LABEL_CACHE: '예전에 읽은 사진인지 확인',
  PHOTO_GATE: '술병 사진이 맞는지 판단',
  LABEL_READING: '라벨 글자 읽기',
  EVIDENCE: '읽은 글자에서 이름 정리',
  CANDIDATE_LOOKUP: '등록된 술에서 찾기',
  SCORING: '후보 점수 매기기',
  CANDIDATE_PICK: '후보 중에서 고르기',
  RECORD: '기록 저장',
};

/** 단계 결과를 사람이 읽는 말로 바꾼다 */
export const VISION_STAGE_OUTCOME_LABELS: Record<string, string> = {
  COMPLETED: '완료',
  FAILED: '실패',
  HIT: '예전 결과 사용',
  MISS: '처음 보는 사진',
  STOPPED: '여기서 분석 종료',
};

/** AI 모델을 부르는 단계. 화면에서 어떤 종류의 모델인지 함께 보여 준다 */
export const VISION_STAGE_LLM: Partial<Record<VisionStage, string>> = {
  PHOTO_GATE: 'Decision LLM',
  LABEL_READING: 'Vision LLM',
  CANDIDATE_PICK: 'Decision LLM',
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

  const update = (updates: Record<string, string | undefined>, options?: { replace?: boolean }) => {
    const params = new URLSearchParams(urlParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === '') params.delete(key);
      else params.set(key, value);
    });
    if (params.get('page') === '0') params.delete('page');
    if (params.get('size') === '20') params.delete('size');
    setUrlParams(params, options);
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
    // 펼치고 접을 때마다 기록이 쌓이면 뒤로 가기가 펼침만 되돌리므로 현재 기록을 바꾼다
    toggleOpen: (id: number) =>
      update(
        { open: Number(urlParams.get('open')) === id ? undefined : String(id) },
        { replace: true }
      ),
    closeOpen: () => update({ open: undefined }, { replace: true }),
  };
}
