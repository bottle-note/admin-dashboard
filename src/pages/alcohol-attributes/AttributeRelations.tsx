/**
 * 관계 탭
 * - 예전 속성 관리 화면의 관계 그래프를 그대로 옮겨 둔다
 * - 그룹·조건은 그래프가 쓰던 URL(graphgroupIds, graphconditions)을 그대로 쓴다
 */

import { AttributeTabs } from './AttributeTabs';
import { AttributeGraphPanel } from './variants/a/AttributeGraphPanel';
import './variants/a/attribute-workspace.css';

export function AttributeRelationsPage() {
  return (
    <AttributeTabs value="relations">
      <div className="attribute-workspace min-w-0">
        <AttributeGraphPanel />
      </div>
    </AttributeTabs>
  );
}
