/**
 * LLM 단계의 요청과 응답을 보여 주는 모달
 * - 분석 진행 표시와 기록 상세의 처리 과정에서 LLM 단계를 누르면 연다
 */

import { useLayoutEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useVisionLlmCalls } from '@/hooks/useVision';
import type { VisionLlmCall, VisionStage } from '@/types/api';
import { VISION_STAGE_LABELS, VISION_STAGE_LLM, formatElapsed } from './vision-display';
import { LlmBadge } from './vision-shared';

interface VisionLlmCallDialogProps {
  analysisId: number;
  stage: VisionStage | null;
  onOpenChange: (open: boolean) => void;
}

export function VisionLlmCallDialog({ analysisId, stage, onOpenChange }: VisionLlmCallDialogProps) {
  const open = stage !== null;
  const { data: calls, isLoading } = useVisionLlmCalls(analysisId, open);
  const call = calls?.find((item) => item.stage === stage);
  // 트리거 없이 열림 상태로만 여닫으므로, 닫을 때 포커스를 돌려줄 버튼을 직접 기억한다
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement;
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-3xl flex-col gap-4 overflow-hidden p-0"
        onCloseAutoFocus={(event) => {
          if (!opener.current?.isConnected) return;
          event.preventDefault();
          opener.current.focus();
        }}
      >
        <DialogHeader className="border-b px-5 pb-4 pt-5 text-left">
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            {stage ? (VISION_STAGE_LABELS[stage] ?? stage) : ''}
            {stage && VISION_STAGE_LLM[stage] && <LlmBadge name={VISION_STAGE_LLM[stage]!} />}
          </DialogTitle>
          <DialogDescription>
            분석 #{analysisId}에서 이 단계가 LLM에 보낸 요청과 받은 응답입니다.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">불러오는 중...</p>
          ) : call ? (
            <CallBody call={call} />
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              이 분석에서는 이 단계의 LLM을 부르지 않았습니다. 예전 판독 결과를 다시 썼거나, 이
              기능을 넣기 전의 기록입니다.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const TABS = [
  ['response', '응답'],
  ['request', '요청'],
] as const;

function CallBody({ call }: { call: VisionLlmCall }) {
  const [tab, setTab] = useState<'request' | 'response'>('response');

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Meta label="모델">{call.model ?? '-'}</Meta>
        <Meta label="걸린 시간">{formatElapsed(call.elapsedMs)}</Meta>
        <Meta label="토큰(입력/출력)">
          {call.inputTokens.toLocaleString()} / {call.outputTokens.toLocaleString()}
        </Meta>
        <Meta label="지시문 버전">
          <span className="font-mono text-xs">{call.promptVersion ?? '-'}</span>
        </Meta>
      </dl>

      <div
        role="tablist"
        aria-label="요청과 응답"
        className="flex gap-1 rounded-lg bg-muted p-1"
        onKeyDown={(event) => {
          // 탭 목록은 화살표로 옮겨 다니고 Tab은 선택한 탭에만 머문다
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const index = TABS.findIndex(([key]) => key === tab);
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? TABS.length - 1
                : (index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length;
          const target = TABS[next];
          if (!target) return;
          setTab(target[0]);
          event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
        }}
      >
        {TABS.map(([key, label]) => (
          <button
            key={key}
            id={`vision-llm-tab-${key}`}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={`vision-llm-panel-${key}`}
            tabIndex={tab === key ? 0 : -1}
            onClick={() => setTab(key)}
            className={`h-9 flex-1 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              tab === key
                ? 'bg-background shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'response' ? <ResponseView call={call} /> : <RequestView call={call} />}
    </div>
  );
}

function ResponseView({ call }: { call: VisionLlmCall }) {
  const probabilities = Object.entries(call.probabilities ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <div
      role="tabpanel"
      id="vision-llm-panel-response"
      aria-labelledby="vision-llm-tab-response"
      className="space-y-4"
    >
      {call.failure && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive [overflow-wrap:anywhere]">
          실패: {call.failure}
        </p>
      )}
      {call.choice && (
        <p className="text-sm">
          고른 선택지 <span className="font-mono font-semibold">{call.choice}</span>
          {call.options?.[call.choice] && call.options[call.choice] !== call.choice && (
            <span className="block text-muted-foreground [overflow-wrap:anywhere]">
              {call.options[call.choice]}
            </span>
          )}
          {call.confidence != null && (
            <span className="block text-xs text-muted-foreground">
              신뢰도 {Math.round(call.confidence * 100)}%
            </span>
          )}
        </p>
      )}
      {probabilities.length > 0 && (
        <ul className="space-y-2" aria-label="선택지별 확률">
          {probabilities.map(([key, probability]) => (
            <li key={key} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-mono font-medium">{key}</span>
                  {call.options?.[key] && call.options[key] !== key && (
                    <span className="ml-2 text-muted-foreground">{call.options[key]}</span>
                  )}
                </span>
                <span className="shrink-0 font-mono text-xs">{Math.round(probability * 100)}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${key === call.choice ? 'bg-primary' : 'bg-muted-foreground/40'}`}
                  style={{ width: `${Math.max(1, probability * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {call.output && <CodeBlock label="출력 원문">{prettyJson(call.output)}</CodeBlock>}
      {!call.failure && !call.choice && !call.output && (
        <p className="text-sm text-muted-foreground">기록된 응답이 없습니다.</p>
      )}
    </div>
  );
}

function RequestView({ call }: { call: VisionLlmCall }) {
  const options = Object.entries(call.options ?? {});

  return (
    <div
      role="tabpanel"
      id="vision-llm-panel-request"
      aria-labelledby="vision-llm-tab-request"
      className="space-y-4"
    >
      {options.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">선택지</h3>
          <ul className="divide-y rounded-lg border text-sm">
            {options.map(([key, description]) => (
              <li key={key} className="flex gap-3 px-3 py-2">
                <span className="min-w-12 shrink-0 whitespace-nowrap font-mono font-medium sm:w-24">
                  {key}
                </span>
                <span className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">
                  {description}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <CodeBlock label="지시문">{call.instructions ?? '-'}</CodeBlock>
      <p className="text-xs text-muted-foreground">
        사진은 분석 기록의 사진과 같습니다. 사진은 요청 기록에 따로 저장하지 않습니다.
      </p>
    </div>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="[overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function CodeBlock({ label, children }: { label: string; children: string }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{label}</h3>
      {/* 모달 본문이 이미 스크롤되므로 안쪽에 높이 제한을 두지 않는다 */}
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed [overflow-wrap:anywhere]">
        {children}
      </pre>
    </div>
  );
}

function prettyJson(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
