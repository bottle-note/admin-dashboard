/**
 * 위스키 속성 탭 틀
 * - 속성(그룹 포함) · 값 연결 · 관계 · 시나리오를 한 메뉴 안의 탭으로 묶는다
 * - 탭마다 주소가 있어서 탭별 URL 필터를 그대로 쓴다
 */

import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { PageHeader } from '@/components/common/PageHeader';
import { TabBar } from '@/components/common/TabBar';

const TABS = [
  { value: 'attributes', label: '속성', path: '/attributes' },
  { value: 'values', label: '값 연결', path: '/attributes/values' },
  { value: 'relations', label: '관계', path: '/attributes/relations' },
  { value: 'scenarios', label: '시나리오', path: '/attributes/scenarios' },
] as const;

export type AttributeTab = (typeof TABS)[number]['value'];

export function AttributeTabs({
  value,
  actions,
  children,
}: {
  value: AttributeTab;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div className="space-y-6">
      <PageHeader title="위스키 속성" actions={actions} />
      <TabBar
        tabs={TABS}
        value={value}
        ariaLabel="위스키 속성"
        onChange={(next) => navigate(TABS.find((tab) => tab.value === next)!.path)}
      />
      <div
        id={`panel-${value}`}
        role="tabpanel"
        aria-labelledby={`tab-${value}`}
        className="space-y-6"
      >
        {children}
      </div>
    </div>
  );
}
