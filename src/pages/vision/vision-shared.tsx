/**
 * 라벨 사진 분석 화면이 함께 쓰는 표시 요소
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { VisionAlcohol, VisionLabel, VisionOutcome } from '@/types/api';
import { VISION_OUTCOME_MAP } from './vision-display';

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
            className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        className="max-h-[420px] w-full rounded-lg border bg-muted/30 object-contain"
      />
    </a>
  );
}

/** 누르면 아래로 상세가 펼쳐지는 목록 항목 */
export function VisionExpandableItem({
  id,
  open,
  onToggle,
  summary,
  children,
}: {
  id: number;
  open: boolean;
  onToggle: () => void;
  summary: ReactNode;
  children: ReactNode;
}) {
  const panelId = `vision-item-panel-${id}`;

  return (
    <li className={open ? 'bg-muted/20' : undefined}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span className="min-w-0 flex-1">{summary}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {open && (
        <div id={panelId} className="border-t px-4 py-5">
          {children}
        </div>
      )}
    </li>
  );
}
