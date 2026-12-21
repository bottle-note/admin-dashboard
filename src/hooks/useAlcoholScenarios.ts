import { useInfiniteQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import type { AttributeGroup } from '@/types/api/alcohol-attribute.api';
import { useApiQuery } from './useApiQuery';
import { useApiMutation } from './useApiMutation';
import { alcoholScenarioService as service } from '@/services/alcohol-scenario.service';
import type {
  ScenarioCreateRequest,
  ScenarioDefinition,
  ScenarioPreviewRequest,
} from '@/types/api/alcohol-scenario.api';

export const alcoholScenarioKeys = {
  group: (groupId: number) => ['alcohol-scenarios', groupId] as const,
  list: (groupId: number) => [...alcoholScenarioKeys.group(groupId), 'list'] as const,
  detail: (groupId: number, scenarioId: number) =>
    [...alcoholScenarioKeys.group(groupId), scenarioId] as const,
  version: (groupId: number, scenarioId: number, versionId: number) =>
    [...alcoholScenarioKeys.detail(groupId, scenarioId), 'version', versionId] as const,
};
export function useScenarioLists(groups: AttributeGroup[]) {
  const queries = useQueries({
    queries: groups.map(({ id: groupId }) => ({
      queryKey: alcoholScenarioKeys.list(groupId),
      queryFn: ({ signal }: { signal: AbortSignal }) => service.list(groupId, signal),
      retry: false,
    })),
  });
  // useQueries는 요청한 그룹과 같은 순서로 결과를 반환한다.
  return groups.map((group, index) => ({ group, query: queries[index]! }));
}

export function useAlcoholScenarios(groupId: number, enabled = true) {
  return useApiQuery(
    alcoholScenarioKeys.list(groupId),
    ({ signal }) => service.list(groupId, signal),
    { enabled: enabled && groupId > 0, retry: false }
  );
}
export function useAlcoholScenarioDetail(groupId: number, scenarioId: number, enabled = true) {
  return useApiQuery(
    alcoholScenarioKeys.detail(groupId, scenarioId),
    ({ signal }) => service.detail(groupId, scenarioId, signal),
    { enabled: enabled && scenarioId > 0, retry: false }
  );
}
export function useAlcoholScenarioVersion(
  groupId: number,
  scenarioId: number,
  versionId: number,
  enabled = true
) {
  return useApiQuery(
    alcoholScenarioKeys.version(groupId, scenarioId, versionId),
    ({ signal }) => service.version(groupId, scenarioId, versionId, signal),
    { enabled: enabled && versionId > 0, retry: false }
  );
}
export function useAlcoholScenarioCreate(groupId: number) {
  const client = useQueryClient();
  return useApiMutation((data: ScenarioCreateRequest) => service.create(groupId, data), {
    showErrorToast: false,
    onSuccess: (data) => {
      client.setQueryData(alcoholScenarioKeys.detail(groupId, data.scenario.id), data);
    },
    onError: async (error) => {
      if (error.code === 409) {
        await client.invalidateQueries({ queryKey: alcoholScenarioKeys.list(groupId) });
      }
    },
    invalidateKeys: [alcoholScenarioKeys.list(groupId)],
    retry: false,
  });
}
export function useAlcoholScenarioUpdate(groupId: number, scenarioId: number) {
  return useApiMutation(
    (data: { expectedLockVersion: number; title: string; enabled: boolean; code?: string }) =>
      service.update(groupId, scenarioId, data),
    {
      retry: false,
      // 중복·충돌 메시지는 입력칸 아래에 보여준다. 이름·노출 저장도 같은 요청을 쓴다.
      showErrorToast: false,
      successMessage: '시나리오를 저장했습니다.',
      invalidateKeys: [
        alcoholScenarioKeys.list(groupId),
        alcoholScenarioKeys.detail(groupId, scenarioId),
      ],
    }
  );
}
export function useAlcoholScenarioSave(groupId: number, scenarioId: number, versionId: number) {
  const client = useQueryClient();
  return useApiMutation(
    (data: { expectedLockVersion: number; definition: ScenarioDefinition }) =>
      service.save(groupId, scenarioId, versionId, data),
    {
      retry: false,
      successMessage: '시나리오를 저장했습니다.',
      onSuccess: async (data) => {
        // 서버가 발급한 ID와 revision을 다음 저장과 미리보기에도 사용한다.
        client.setQueryData(alcoholScenarioKeys.version(groupId, scenarioId, versionId), data);
        await client.invalidateQueries({
          queryKey: alcoholScenarioKeys.detail(groupId, scenarioId),
          exact: true,
        });
      },
    }
  );
}
export function useAlcoholScenarioPreview(
  groupId: number,
  scenarioId: number,
  versionId: number,
  request: ScenarioPreviewRequest,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: [...alcoholScenarioKeys.version(groupId, scenarioId, versionId), 'preview', request],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      service.preview(
        groupId,
        scenarioId,
        versionId,
        { ...request, page: pageParam, size: 25 },
        signal
      ),
    getNextPageParam: (last) => (last.meta.hasNext ? last.meta.page + 1 : undefined),
    enabled: enabled && versionId > 0,
    staleTime: request.viewQuestionId === undefined ? 0 : 30_000,
    retry: false,
  });
}
export function useAlcoholScenarioPublish(groupId: number, scenarioId: number, versionId: number) {
  const client = useQueryClient();
  return useApiMutation(
    (data: { expectedScenarioLockVersion: number; expectedLockVersion: number }) =>
      service.publish(groupId, scenarioId, versionId, data),
    {
      retry: false,
      successMessage: '초안을 게시했습니다.',
      onSuccess: async (data) => {
        client.setQueryData(alcoholScenarioKeys.detail(groupId, scenarioId), data);
        await Promise.all([
          client.invalidateQueries({ queryKey: alcoholScenarioKeys.list(groupId), exact: true }),
          client.invalidateQueries({
            queryKey: alcoholScenarioKeys.version(groupId, scenarioId, versionId),
            exact: true,
          }),
        ]);
      },
    }
  );
}
export function useAlcoholScenarioDraftCreate(groupId: number, scenarioId: number) {
  const client = useQueryClient();
  return useApiMutation(
    (data: { expectedScenarioLockVersion: number; sourceVersionId: number }) =>
      service.createDraft(groupId, scenarioId, data),
    {
      retry: false,
      successMessage: '새 초안을 만들었습니다.',
      onSuccess: async (data) => {
        client.setQueryData(
          alcoholScenarioKeys.version(groupId, scenarioId, data.version.id),
          data
        );
        await client.invalidateQueries({
          queryKey: alcoholScenarioKeys.detail(groupId, scenarioId),
          exact: true,
        });
      },
    }
  );
}
export function useAlcoholScenarioDraftDelete(groupId: number, scenarioId: number) {
  const client = useQueryClient();
  return useApiMutation(
    ({
      versionId,
      ...params
    }: {
      versionId: number;
      expectedScenarioLockVersion: number;
      expectedLockVersion: number;
    }) => service.deleteDraft(groupId, scenarioId, versionId, params),
    {
      retry: false,
      successMessage: '초안을 삭제했습니다.',
      onSuccess: async (_, { versionId }) => {
        await Promise.all([
          client.invalidateQueries({
            queryKey: alcoholScenarioKeys.detail(groupId, scenarioId),
            exact: true,
          }),
          client.invalidateQueries({ queryKey: alcoholScenarioKeys.list(groupId), exact: true }),
        ]);
        // 편집기가 아직 구독 중인 초안을 지우면 삭제된 버전을 다시 조회한다.
        client.removeQueries({
          queryKey: alcoholScenarioKeys.version(groupId, scenarioId, versionId),
          type: 'inactive',
        });
      },
    }
  );
}
