import { apiClient } from '@/lib/api-client';
import type {
  AlcoholScenario,
  ScenarioDetail,
  ScenarioCreateRequest,
  ScenarioVersionDetail,
  ScenarioDefinition,
  ScenarioPreview,
  ScenarioPreviewRequest,
} from '@/types/api/alcohol-scenario.api';
import type { AttributePageMeta } from '@/types/api/alcohol-attribute.api';

const base = (groupId: number) => `/admin/api/v1/attribute/groups/${groupId}/scenarios`;
const versionPath = (groupId: number, scenarioId: number, versionId: number) =>
  `${base(groupId)}/${scenarioId}/versions/${versionId}`;

export const alcoholScenarioService = {
  async list(groupId: number, signal?: AbortSignal) {
    return (await apiClient.get<AlcoholScenario[]>(base(groupId), { signal })).data;
  },
  create(groupId: number, data: ScenarioCreateRequest) {
    return apiClient.post<ScenarioDetail>(base(groupId), data);
  },
  update(
    groupId: number,
    scenarioId: number,
    data: { expectedLockVersion: number; title: string; enabled: boolean; code?: string }
  ) {
    return apiClient.put<AlcoholScenario>(`${base(groupId)}/${scenarioId}`, data);
  },
  async detail(groupId: number, scenarioId: number, signal?: AbortSignal) {
    return (await apiClient.get<ScenarioDetail>(`${base(groupId)}/${scenarioId}`, { signal })).data;
  },
  async version(groupId: number, scenarioId: number, versionId: number, signal?: AbortSignal) {
    return (
      await apiClient.get<ScenarioVersionDetail>(versionPath(groupId, scenarioId, versionId), {
        signal,
      })
    ).data;
  },
  save(
    groupId: number,
    scenarioId: number,
    versionId: number,
    data: { expectedLockVersion: number; definition: ScenarioDefinition }
  ) {
    return apiClient.put<ScenarioVersionDetail>(versionPath(groupId, scenarioId, versionId), data);
  },
  createDraft(
    groupId: number,
    scenarioId: number,
    data: { expectedScenarioLockVersion: number; sourceVersionId: number }
  ) {
    return apiClient.post<ScenarioVersionDetail>(`${base(groupId)}/${scenarioId}/versions`, data);
  },
  deleteDraft(
    groupId: number,
    scenarioId: number,
    versionId: number,
    params: { expectedScenarioLockVersion: number; expectedLockVersion: number }
  ) {
    return apiClient.delete<{ id: number }>(versionPath(groupId, scenarioId, versionId), {
      params,
    });
  },
  publish(
    groupId: number,
    scenarioId: number,
    versionId: number,
    data: { expectedScenarioLockVersion: number; expectedLockVersion: number }
  ) {
    return apiClient.post<ScenarioDetail>(
      `${versionPath(groupId, scenarioId, versionId)}/publish`,
      data
    );
  },
  preview(
    groupId: number,
    scenarioId: number,
    versionId: number,
    data: ScenarioPreviewRequest,
    signal?: AbortSignal
  ) {
    return apiClient.postWithMeta<ScenarioPreview, ScenarioPreviewRequest, AttributePageMeta>(
      `${versionPath(groupId, scenarioId, versionId)}/preview`,
      data,
      { signal }
    );
  },
};
