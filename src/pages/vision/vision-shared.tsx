/**
 * 라벨 사진 분석 화면이 함께 쓰는 표시 요소
 */

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { VisionAlcohol, VisionLabel, VisionOutcome } from '@/types/api';
import { VISION_OUTCOME_MAP } from './vision-display';
import { findScrollContainer, revealInScrollContainer } from './scroll-reveal';

/** 펼친 상세를 불러오는 동안 자리를 잡아 두는 표시 */
export function VisionPanelSkeleton() {
  return (
    <div
      className="grid gap-6 md:grid-cols-[minmax(0,240px)_minmax(0,1fr)]"
      role="status"
      aria-label="불러오는 중"
    >
      <div className="h-[240px] animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
      <div className="space-y-3">
        <div className="h-4 w-1/3 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        <div className="h-16 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        <div className="h-4 w-1/4 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        <div className="h-24 animate-pulse rounded bg-muted motion-reduce:animate-none" />
      </div>
    </div>
  );
}

/** AI 모델을 부르는 단계 옆에 붙이는 표시 */
export function LlmBadge({ name }: { name: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-violet-700 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300">
      {name}
    </span>
  );
}

export function VisionOutcomeBadge({ outcome }: { outcome: VisionOutcome }) {
  const { label, variant } = VISION_OUTCOME_MAP[outcome] ?? { label: outcome, variant: 'outline' };
  return <Badge variant={variant}>{label}</Badge>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** 라벨에서 읽은 내용 */
export function VisionLabelFields({ label }: { label: VisionLabel | null }) {
  if (!label) {
    return <p className="text-sm text-muted-foreground">라벨에서 읽은 내용이 없습니다.</p>;
  }

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Field label="영문 이름">{label.englishName || '-'}</Field>
      <Field label="한글 이름">{label.koreanName || '-'}</Field>
      <Field label="캐스크">{label.caskText || '-'}</Field>
      <Field label="에디션">{label.editionText || '-'}</Field>
      <Field label="빈티지">{label.vintageText || '-'}</Field>
      <Field label="라벨 상태">
        {label.bottle ? '술병' : '술병 아님'} ·{' '}
        {label.labelLegible ? '읽을 수 있음' : '읽기 어려움'}
      </Field>
      <div className="sm:col-span-2">
        <Field label="라벨에 보이는 글자">{label.visibleText || '-'}</Field>
      </div>
    </dl>
  );
}

/** 위스키 상세로 가는 주류 목록 */
export function VisionAlcoholLinks({ alcohols }: { alcohols: VisionAlcohol[] }) {
  return (
    <ol className="divide-y rounded-lg border">
      {alcohols.map((alcohol, index) => (
        <li key={alcohol.alcoholId}>
          <Link
            to={`/whisky/${alcohol.alcoholId}`}
            className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="w-5 shrink-0 font-mono text-xs text-muted-foreground">
              {index + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium [overflow-wrap:anywhere]">{alcohol.korName}</span>
              <span className="block text-muted-foreground [overflow-wrap:anywhere]">
                {alcohol.engName}
              </span>
            </span>
            <span className="shrink-0 font-mono text-xs text-muted-foreground">
              #{alcohol.alcoholId}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** 라벨 사진. 누르면 원본을 새 탭에서 연다 */
export function VisionPhoto({ url, alt }: { url: string | null; alt: string }) {
  if (!url) {
    return (
      <p className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
        저장된 사진이 없습니다.
      </p>
    );
  }

  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      <img
        src={url}
        alt={alt}
        loading="lazy"
        className="max-h-[220px] w-full rounded-lg border bg-muted/30 object-contain md:max-h-[300px]"
      />
    </a>
  );
}

/**
 * 누르면 아래로 상세가 펼쳐지는 목록 항목
 * - 위쪽 항목이 접히면서 누른 항목이 밀려 올라가지 않도록, 누른 순간의 화면 위치를 유지한다
 * - 마우스를 올리거나 포커스가 오면 상세를 미리 불러와 펼칠 때 기다리지 않게 한다
 */
export function VisionExpandableItem({
  id,
  open,
  onToggle,
  onPrefetch,
  summary,
  children,
}: {
  id: number;
  open: boolean;
  onToggle: () => void;
  onPrefetch?: () => void;
  summary: ReactNode;
  children: ReactNode;
}) {
  const panelId = `vision-item-panel-${id}`;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const anchorTop = useRef<number | null>(null);

  // 주소의 open 값으로 처음부터 펼친 항목은 화면 밖에 있을 수 있으므로 한 번만 보이는 위치로 옮긴다
  const openedOnMount = useRef(open);
  useEffect(() => {
    if (openedOnMount.current && buttonRef.current) revealInScrollContainer(buttonRef.current, 120);
  }, []);

  useLayoutEffect(() => {
    const button = buttonRef.current;
    if (anchorTop.current === null || !button) return;
    const shift = button.getBoundingClientRect().top - anchorTop.current;
    anchorTop.current = null;
    if (Math.abs(shift) < 1) return;
    const container = findScrollContainer(button);
    if (container) container.scrollTop += shift;
    else window.scrollBy(0, shift);
  }, [open]);

  return (
    <li className={open ? 'bg-muted/30' : undefined}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onPointerEnter={onPrefetch}
        onFocus={onPrefetch}
        onClick={() => {
          anchorTop.current = buttonRef.current?.getBoundingClientRect().top ?? null;
          onToggle();
        }}
        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
          open ? 'border-l-2 border-primary pl-[14px]' : ''
        }`}
      >
        <span className="min-w-0 flex-1">{summary}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {open && (
        <div
          id={panelId}
          className="border-t px-4 py-5 duration-200 animate-in fade-in slide-in-from-top-1 motion-reduce:animate-none"
          onKeyDown={(event) => {
            // 포털로 그린 확인창의 키 입력도 React 트리를 따라 올라오므로 패널 안에서 누른 Esc만 처리한다
            if (event.key !== 'Escape' || !event.currentTarget.contains(event.target as Node))
              return;
            event.stopPropagation();
            onToggle();
            buttonRef.current?.focus();
          }}
        >
          {children}
        </div>
      )}
    </li>
  );
}
