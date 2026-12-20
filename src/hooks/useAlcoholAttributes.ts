import { useInfiniteQuery, useQueries, useQueryClient } from '@tanstack/react-query';
import { adminAlcoholService } from '@/services/admin-alcohol.service';
import { useApiQuery } from './useApiQuery';
import { useApiMutation } from './useApiMutation';
import {
  alcoholAttributeKeys as keys,
  alcoholAttributeService as service,
} from '@/services/alcohol-attribute.service';
import type {
  AttributeSearchParams,
  ScenarioCandidateRequest,
  AlcoholCompoundSearchParams,
  AttributedAlcoholSearchParams,
  AttributeUpdateRequest,
  AttributeMappingRequest,
  AttributeMappingResult,
  AlcoholAttribute,
  AttributeSearchCondition,
} from '@/types/api/alcohol-attribute.api';

export function useAlcoholAttributes(params: AttributeSearchParams, enabled = true) {
  return useApiQuery(keys.list(params), ({ signal }) => service.list(params, signal), { enabled });
}
export function useAttributedAlcohols(params: AttributedAlcoholSearchParams, enabled = true) {
  return useApiQuery(keys.alcohols(params), ({ signal }) => service.alcohols(params, signal), {
    enabled,
  });
}
export function useAttributeSummary(alcoholIds: number[]) {
  return useApiQuery(
    keys.summary(alcoholIds),
    ({ signal }) => service.summary(alcoholIds, signal),
    {
      enabled: alcoholIds.length > 0 && alcoholIds.length <= 500,
    }
  );
}
// 속성과 연결 변경은 목록, 영향 집계, 그래프 조회를 함께 갱신한다.
const mutationOptions = { invalidateKeys: [keys.all] };
export function useAlcoholAttributeCreate() {
  return useApiMutation(service.create, mutationOptions);
}
export function useAlcoholAttributeUpdate() {
  return useApiMutation(
    ({ id, data }: { id: number; data: AttributeUpdateRequest }) => service.update(id, data),
    mutationOptions
  );
}
export function useAlcoholAttributeBatchDelete() {
  return useApiMutation(service.deleteBatch, mutationOptions);
}
export function useAttributeLink() {
  return useApiMutation(service.link, mutationOptions);
}
export function useAttributeUnlink() {
  return useApiMutation(service.unlink, mutationOptions);
}

// 위스키 한 개의 추가·수정·해제를 순서대로 보낸다. 중간에 실패하면 남은 요청은 보내지 않는다.
export function useAlcoholAttributeValuesSave() {
  const queryClient = useQueryClient();
  return useApiMutation(
    async ({
      adds,
      updates,
      unlinks,
    }: {
      adds: AttributeMappingRequest[];
      updates: { id: number; value: string }[];
      unlinks: number[];
    }) => {
      if (adds.length) await service.link(adds);
      for (const item of updates) await service.updateMapping(item.id, item.value);
      for (const id of unlinks) await service.unlink(id);
    },
    {
      ...mutationOptions,
      successMessage: '값을 저장했습니다.',
      // 일부만 반영됐을 수 있으므로 실패해도 다시 조회한다.
      onError: () => queryClient.invalidateQueries({ queryKey: keys.all }),
    }
  );
}

// 선택한 항목에 같은 값을 넣는다. 하나만 받는 속성에 이미 값이 있으면 백엔드가 건너뛴다.
export function useAttributeBulkLink() {
  return useApiMutation(service.link, {
    ...mutationOptions,
    successMessage: ({ added, skipped }: AttributeMappingResult) =>
      skipped
        ? `${added}개 연결했습니다. ${skipped}개는 이미 값이 있어 건너뛰었습니다.`
        : `${added}개 연결했습니다.`,
  });
}

/**
 * 속성 하나의 값 있음·값 없음 수와 값별 항목 수.
 * facets는 모든 속성의 후보를 섞어 페이지로 주므로, 조건마다 개수(size 1)만 조회한다.
 */
export function useAttributeValueCounts(attribute: AlcoholAttribute | null, values: string[]) {
  const conditions: AttributeSearchCondition[] = attribute
    ? [
        { key: attribute.key, operator: 'EXISTS' },
        { key: attribute.key, operator: 'NOT_EXISTS' },
        ...values.map((value) => ({ key: attribute.key, operator: 'EQ' as const, value })),
      ]
    : [];
  const results = useQueries({
    queries: conditions.map((condition) => {
      const params = { conditions: [condition], linkedOnly: false, page: 0, size: 1 };
      return {
        queryKey: keys.compound(params),
        queryFn: ({ signal }: { signal: AbortSignal }) => service.searchAlcohols(params, signal),
        select: (data: { meta: { totalElements: number } }) => data.meta.totalElements,
      };
    }),
  });
  const [linked, empty, ...byValue] = results.map((result) => result.data);
  return {
    linked,
    empty,
    byValue: new Map(values.map((value, index) => [value, byValue[index]])),
  };
}

export function useAttributeAlcoholLookup(keyword: string, page: number, enabled: boolean) {
  return useApiQuery(
    [...keys.all, 'lookup', keyword, page],
    () => adminAlcoholService.lookup({ keyword: keyword || undefined, page, size: 20 }),
    { enabled }
  );
}

export function useAttributeMappingUpdate() {
  return useApiMutation(
    ({ id, value }: { id: number; value: string }) => service.updateMapping(id, value),
    mutationOptions
  );
}

export function useCompoundAlcoholSearch(params: AlcoholCompoundSearchParams, enabled = true) {
  return useApiQuery(
    keys.compound(params),
    ({ signal }) => service.searchAlcohols(params, signal),
    { enabled }
  );
}

export function useAttributeGroups() {
  return useApiQuery(keys.groups, ({ signal }) => service.groups(signal));
}
export function useAttributeEnums() {
  return useApiQuery(keys.enums, ({ signal }) => service.enums(signal), { staleTime: Infinity });
}
export function useAttributeDefinitions() {
  return useApiQuery(keys.definitions, ({ signal }) => service.definitions(signal));
}
export function useAttributeGroupCreate() {
  return useApiMutation(service.createGroup, mutationOptions);
}
export function useAttributeGroupUpdate() {
  return useApiMutation(service.updateGroup, mutationOptions);
}
export function useAttributeGroupDelete() {
  return useApiMutation(service.deleteGroup, mutationOptions);
}

export function useAttributeFacets(params: AlcoholCompoundSearchParams, enabled = true) {
  return useApiQuery(keys.facets(params), ({ signal }) => service.facets(params, signal), {
    enabled,
    showErrorToast: false,
    retry: false,
  });
}

export function useAttributeGraph(
  params: Omit<AlcoholCompoundSearchParams, 'page' | 'size'>,
  enabled = true
) {
  return useApiQuery(keys.graph(params), ({ signal }) => service.graph(params, signal), {
    enabled,
    retry: false,
    showErrorToast: false,
  });
}

export function useScenarioCandidates(
  groupId: number,
  params: ScenarioCandidateRequest,
  enabled = true
) {
  return useInfiniteQuery({
    queryKey: keys.candidates(groupId, params),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      service.candidates(
        groupId,
        {
          ...params,
          page: pageParam,
          size: 25,
          nextQuestion: pageParam === 0 ? params.nextQuestion : undefined,
        },
        signal
      ),
    getNextPageParam: (last) => (last.meta.hasNext ? last.meta.page + 1 : undefined),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}
