import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';

import { server } from '@/test/mocks/server';
import { ToastContext, useToastState } from '@/hooks/useToast';

import { AttributeRelationsPage } from '../AttributeRelations';

vi.mock('../variants/a/RelationshipCanvas', () => import('@/test/mocks/relationship-canvas'));

const base = '/admin/api/v1/alcohols/attributes';
const ok = (data: unknown, meta?: object) =>
  HttpResponse.json({ success: true, code: 200, data, errors: [], ...(meta ? { meta } : {}) });
const page = { page: 0, size: 100, totalElements: 1, totalPages: 1, hasNext: false };
let searchBodies: Record<string, unknown>[] = [];

beforeEach(() => {
  searchBodies = [];
  server.use(
    http.get('/admin/api/v1/alcohols/attribute-groups', () =>
      ok([{ id: 1, name: '바텐더 추천', description: null, displayOrder: 0 }])
    ),
    http.get(base, () =>
      ok(
        [
          {
            id: 11,
            key: 'bn_kind',
            displayName: '추천 종류',
            groupId: 1,
            type: 'KEYWORD',
            datatype: 'STRING',
            unit: null,
            description: null,
            allowedValues: null,
            pattern: null,
          },
        ],
        page
      )
    ),
    http.get(`${base}/alcohols`, () => ok([], { ...page, totalElements: 0 })),
    http.post(`${base}/alcohols/search`, async ({ request }) => {
      searchBodies.push((await request.json()) as Record<string, unknown>);
      return ok([], { ...page, totalElements: 0 });
    }),
    http.post(`${base}/alcohols/facets`, () => ok({ items: [], hasNext: false }))
  );
});

function Providers({ children }: { children: ReactNode }) {
  const toast = useToastState();
  return <ToastContext.Provider value={toast}>{children}</ToastContext.Provider>;
}

describe('관계 탭', () => {
  it('관계 탭 안에서 예전 관계 그래프를 URL의 그룹·조건으로 연다', async () => {
    const conditions = JSON.stringify([{ key: 'bn_kind', operator: 'EQ', value: '싱글 몰트' }]);
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}
      >
        <MemoryRouter
          initialEntries={[
            `/attributes/relations?graphgroupIds=1&graphconditions=${encodeURIComponent(conditions)}`,
          ]}
        >
          <Providers>
            <Routes>
              <Route path="/attributes/relations" element={<AttributeRelationsPage />} />
            </Routes>
          </Providers>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByRole('tab', { name: '관계' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await waitFor(() =>
      expect(searchBodies[0]).toMatchObject({
        groupIds: [1],
        conditions: [{ key: 'bn_kind', operator: 'EQ', value: '싱글 몰트' }],
      })
    );
  });
});
