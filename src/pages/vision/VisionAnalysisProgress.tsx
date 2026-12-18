/**
 * 분석 진행 단계 표시
 * - 서버는 분석이 끝난 뒤 단계 기록을 한 번에 돌려준다. 기다리는 동안에는 보통 걸리는 시간에 맞춰 단계를 넘기고,
 *   AI를 부르는 두 단계에서는 응답이 올 때까지 머문다
 * - 술병 판단(Decision LLM)을 먼저 하고, 술병이 아니거나 라벨을 못 읽는 사진이면 라벨 읽기(Vision LLM) 없이 끝난다
 * - 응답이 오면 실제 단계 기록을 위에서부터 하나씩 채워 보여 준다
 * - 분석을 새로 시작하면 부모가 key를 바꿔 처음 상태로 다시 그린다
 */

import { useEffect, useRef, useState } from 'react';
import { Check, Circle, Loader2, Minus, X } from 'lucide-react';
import { getErrorMessage, isApiError, type ApiError } from '@/lib/api-error';
import type { VisionStage, VisionStageRecord } from '@/types/api';
import { VISION_STAGE_LLM, formatElapsed } from './vision-display';
import { LlmBadge } from './vision-shared';
import { prefersReducedMotion, revealInScrollContainer } from './scroll-reveal';

interface Step {
  title: string;
  description: string;
  stages: VisionStage[];
  /** 기다리는 동안 같은 차례에 진행 중으로 보이는 묶음 */
  phase: number;
}

const STEPS: Step[] = [
  {
    title: '사진 다듬기',
    description: '분석하기 좋게 사진 크기와 방향을 맞춥니다.',
    stages: ['ADMISSION', 'PREPROCESS'],
    phase: 0,
  },
  {
    title: '예전에 읽은 사진인지 확인',
    description: '같은 사진이면 AI를 다시 부르지 않고 저장해 둔 결과를 씁니다.',
    stages: ['LABEL_CACHE'],
    phase: 1,
  },
  {
    title: '술병 사진이 맞는지 판단',
    description: '술병이 아니거나 라벨을 읽을 수 없는 사진이면 여기서 멈춥니다.',
    stages: ['PHOTO_GATE'],
    phase: 2,
  },
  {
    title: '라벨 글자 읽기',
    description: '술 이름, 숙성 연수 같은 글자를 읽습니다.',
    stages: ['LABEL_READING'],
    phase: 3,
  },
  {
    title: '등록된 술에서 찾기',
    description: '읽은 이름으로 후보를 찾고 점수를 매깁니다.',
    stages: ['EVIDENCE', 'CANDIDATE_LOOKUP', 'SCORING'],
    phase: 4,
  },
  {
    title: '후보 중에서 고르기',
    description: '후보가 여럿이면 사진과 비교해 가장 가까운 술을 앞에 둡니다.',
    stages: ['CANDIDATE_PICK'],
    phase: 5,
  },
];

/** 기다리는 동안 다음 차례로 넘어가기까지의 시간. 라벨 읽기에서는 응답이 올 때까지 머문다 */
const PHASE_HOLD_MS = [400, 300, 500];
// 라벨 읽기 응답 뒤의 단계(후보 찾기, 후보 고르기)는 응답이 온 뒤 실제 기록으로만 채운다
const REPLAY_INTERVAL_MS = 180;

type StepState = 'waiting' | 'active' | 'done' | 'skipped' | 'failed';

interface StepResult {
  state: Exclude<StepState, 'waiting' | 'active'>;
  elapsedMs: number;
  note?: string;
}

function llmOf(step: Step) {
  return step.stages.map((stage) => VISION_STAGE_LLM[stage]).find(Boolean);
}

function summarize(step: Step, stages: VisionStageRecord[]): StepResult {
  const records = stages.filter(
    (record) => record.stage !== null && step.stages.includes(record.stage)
  );
  if (records.length === 0) return { state: 'skipped', elapsedMs: 0 };

  const elapsedMs = records.reduce((sum, record) => sum + record.elapsedMs, 0);
  if (records.some((record) => record.outcome === 'FAILED')) return { state: 'failed', elapsedMs };
  if (records.some((record) => record.outcome === 'HIT')) {
    return { state: 'done', elapsedMs, note: '예전 결과 사용' };
  }
  if (records.some((record) => record.outcome === 'STOPPED')) {
    return { state: 'done', elapsedMs, note: '여기서 분석 종료' };
  }
  return { state: 'done', elapsedMs };
}

const UNKNOWN_STAGE = '분석 결과를 받지 못해 어느 단계에서 멈췄는지 알 수 없습니다.';

/** 실패한 요청을 어떻게 다시 시도하면 되는지 안내한다 */
function retryAdviceOf(error: Error) {
  const status = isApiError(error) ? error.code : undefined;
  // 네트워크 오류·시간 초과(0)와 서버 사정의 오류는 PHOTO_STORAGE_FAILED(503)처럼 PHOTO_ 코드여도 잠시 뒤 다시 하면 된다
  if (status === 0 || status === 429 || (status !== undefined && status >= 500)) {
    return `${UNKNOWN_STAGE} 잠시 뒤 다시 분석해 주세요.`;
  }
  // 사진 자체를 거절한 오류는 같은 사진으로 다시 보내도 결과가 같다
  if (
    (status !== undefined && [400, 413, 415, 422].includes(status)) ||
    (isApiError(error) && error.primaryCode.startsWith('PHOTO_'))
  ) {
    return '같은 사진은 다시 분석해도 결과가 같습니다. 다른 사진으로 다시 시도해 주세요.';
  }
  return UNKNOWN_STAGE;
}

interface VisionAnalysisProgressProps {
  /** 분석 요청을 보낸 시각. 바뀌면 처음부터 다시 진행한다 */
  startedAt: number;
  /** 응답의 단계 기록. 아직 응답이 없으면 undefined */
  stages: VisionStageRecord[] | undefined;
  /** 응답의 전체 소요 시간. 동시에 실행한 단계가 있어 단계 시간의 합과 다르다 */
  totalMs: number | undefined;
  /** 요청이 오류로 끝났으면 그 오류. 실패 안내는 토스트 대신 여기에서만 보여 준다 */
  error: ApiError | null;
  /** 실제 단계 기록을 모두 채운 뒤 호출한다 */
  onReplayEnd: () => void;
  /** 끝난 LLM 단계를 누르면 호출한다. 없으면 누를 수 없다 */
  onOpenLlm?: (stage: VisionStage) => void;
}

export function VisionAnalysisProgress({
  startedAt,
  stages,
  totalMs,
  error,
  onReplayEnd,
  onOpenLlm,
}: VisionAnalysisProgressProps) {
  const failed = error !== null;
  const [activePhase, setActivePhase] = useState(0);
  const [revealed, setRevealed] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const finished = stages !== undefined;
  const [reducedMotion] = useState(prefersReducedMotion);
  const sectionRef = useRef<HTMLElement>(null);

  // 좁은 화면에서는 진행 표시가 사진 아래에 있어 보이지 않으므로 화면 안으로 옮긴다
  // 실패 안내는 토스트 없이 여기에만 나오므로 실패했을 때도 다시 옮긴다
  useEffect(() => {
    if (sectionRef.current) revealInScrollContainer(sectionRef.current);
  }, [startedAt, failed]);

  // 기다리는 동안 보통 걸리는 시간에 맞춰 다음 차례로 넘긴다. 실패하면 더 넘기지 않는다
  useEffect(() => {
    if (failed) return;
    let at = 0;
    const timers = PHASE_HOLD_MS.map((holdMs, index) => {
      at += holdMs;
      return window.setTimeout(() => setActivePhase(index + 1), at);
    });
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [startedAt, failed]);

  // 기다린 시간을 보여 준다
  useEffect(() => {
    if (finished || failed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [finished, failed]);

  // 응답이 오면 실제 결과를 한 단계씩 채운다
  useEffect(() => {
    if (!finished || reducedMotion) return;
    const timers = STEPS.map((_, index) =>
      window.setTimeout(() => setRevealed(index + 1), (index + 1) * REPLAY_INTERVAL_MS)
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [finished, reducedMotion]);

  // 움직임을 줄이도록 설정했으면 한 번에 모두 보여 준다
  const shown = reducedMotion ? STEPS.length : revealed;

  useEffect(() => {
    if (finished && shown >= STEPS.length) onReplayEnd();
  }, [finished, shown, onReplayEnd]);

  const waitedSeconds = Math.max(0, (now - startedAt) / 1000);
  const activeTitles = STEPS.filter((step) => step.phase === activePhase).map((step) => step.title);

  return (
    <section ref={sectionRef} aria-label="분석 진행 상황" className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">분석 진행</h2>
        <span className="font-mono text-sm text-muted-foreground" aria-hidden>
          {finished && totalMs !== undefined
            ? formatElapsed(totalMs)
            : `${waitedSeconds.toFixed(1)}초`}
        </span>
      </div>
      <ol className="space-y-1">
        {STEPS.map((step, index) => {
          const result = finished && index < shown ? summarize(step, stages) : undefined;
          // 요청이 실패하면 서버의 단계 기록이 없어 어느 단계에서 멈췄는지 알 수 없으므로 모두 대기로 둔다
          const state: StepState = result
            ? result.state
            : failed || finished
              ? 'waiting'
              : step.phase === activePhase
                ? 'active'
                : step.phase < activePhase
                  ? 'done'
                  : 'waiting';
          const llm = llmOf(step);

          const llmStage = step.stages.find((stage) => VISION_STAGE_LLM[stage]);
          const openable =
            onOpenLlm !== undefined &&
            llmStage !== undefined &&
            result !== undefined &&
            result.state !== 'skipped';
          const content = (
            <>
              <StepIcon state={state} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={
                      state === 'waiting' || state === 'skipped'
                        ? 'text-muted-foreground'
                        : state === 'failed'
                          ? 'font-medium text-destructive'
                          : 'font-medium'
                    }
                  >
                    {step.title}
                  </span>
                  {llm && <LlmBadge name={llm} />}
                  {state === 'active' && <span className="sr-only"> 진행 중</span>}
                  {state === 'failed' && <span className="sr-only"> 실패</span>}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {step.description}
                </span>
              </span>
              <span className="shrink-0 pt-0.5 text-right text-xs text-muted-foreground">
                {result?.state === 'skipped'
                  ? '건너뜀'
                  : result
                    ? [result.note, formatElapsed(result.elapsedMs)].filter(Boolean).join(' · ')
                    : null}
                {openable && <span className="mt-0.5 block text-primary">요청·응답 보기</span>}
              </span>
            </>
          );

          return (
            <li key={step.title} aria-current={state === 'active' ? 'step' : undefined}>
              {openable ? (
                <button
                  type="button"
                  onClick={() => onOpenLlm(llmStage)}
                  aria-label={`${step.title} 요청과 응답 보기`}
                  className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {content}
                </button>
              ) : (
                <div className="flex items-start gap-3 rounded-md px-2 py-2 text-sm">{content}</div>
              )}
            </li>
          );
        })}
      </ol>
      {error && (
        <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <p className="font-medium">{getErrorMessage(error)}</p>
          <p>{retryAdviceOf(error)}</p>
        </div>
      )}
      <p className="sr-only" role="status">
        {error
          ? `분석에 실패했습니다. ${getErrorMessage(error)}`
          : finished
            ? '분석을 마쳤습니다.'
            : `${activeTitles.join(', ')} 중입니다.`}
      </p>
    </section>
  );
}

function StepIcon({ state }: { state: StepState }) {
  const base = 'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full';
  switch (state) {
    case 'active':
      return (
        <span className={`${base} bg-primary/10 text-primary`}>
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
        </span>
      );
    case 'done':
      return (
        <span className={`${base} bg-primary text-primary-foreground`}>
          <Check className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
    case 'skipped':
      return (
        <span className={`${base} border text-muted-foreground`}>
          <Minus className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
    case 'failed':
      return (
        <span className={`${base} bg-destructive text-destructive-foreground`}>
          <X className="h-3.5 w-3.5" aria-hidden />
        </span>
      );
    default:
      return (
        <span className={`${base} border text-muted-foreground/50`}>
          <Circle className="h-2 w-2 fill-current" aria-hidden />
        </span>
      );
  }
}
