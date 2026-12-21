import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import { render as rtlRender } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';

import { server } from '@/test/mocks/server';
import { ToastContext, useToastState } from '@/hooks/useToast';
import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';

import { AttributeListPage } from '../AttributeList';

const base = '/admin/api/v1/alcohols/attributes';
const audit = {
  createAt: '2026-11-05T10:27:00',
  lastModifyAt: '2026-11-05T10:27:00',
  createPrincipal: null,
  lastModifyPrincipal: null,
};
const groups = [
  { id: 1, name: '바텐더 추천', description: null, displayOrder: 0 },
  { id: 2, name: '바텐더 노트', description: null, displayOrder: 1 },
];
const kind: AlcoholAttribute = {
  ...audit,
  id: 15,
  key: 'bn_kind',
  displayName: '추천 종류',
  type: 'KEYWORD',
  datatype: 'STRING',
  unit: null,
  description: '추천용 카테고리',
  groupId: 2,
  allowMultipleValues: false,
  allowedValues: ['싱글 몰트', '라이'],
  pattern: '[가-힣 ]{1,20}',
};
const gift: AlcoholAttribute = {
  ...audit,
  id: 1,
  key: 'bartender_recommendable',
  displayName: '바텐더 추천 대상',
  type: 'FLAG',
  datatype: 'BOOLEAN',
  unit: null,
  description: null,
  groupId: 1,
  allowMultipleValues: false,
  allowedValues: null,
  pattern: null,
};

const enums = {
  types: [
    {
      code: 'KEYWORD',
      korName: '키워드',
      engName: 'keyword',
      description: '추천 필터와 키워드 그래프에 쓰는 라벨',
    },
    {
      code: 'FLAG',
      korName: '예/아니오 속성',
      engName: 'flag',
      description: '향 첨가 여부처럼 참·거짓으로 나뉘는 속성',
    },
  ],
  datatypes: [],
  providers: [],
  operators: [],
};
const wrap = (data: unknown, total = Array.isArray(data) ? data.length : 1) => ({
  success: true,
  code: 200,
  data,
  errors: [],
  meta: { page: 0, size: 20, totalElements: total, totalPages: 1, hasNext: false },
});

let createBody: Record<string, unknown> | null = null;
let updateBody: Record<string, unknown> | null = null;
let deleteBody: Record<string, unknown> | null = null;

beforeEach(() => {
  Element.prototype.hasPointerCapture = () => false;
  createBody = null;
  updateBody = null;
  deleteBody = null;
  server.use(
    http.get('/admin/api/v1/alcohols/attribute-groups', () => HttpResponse.json(wrap(groups))),
    http.get(base, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const groupIds = params.getAll('groupIds').map(Number);
      const items = [kind, gift].filter(
        (item) => !groupIds.length || groupIds.includes(item.groupId ?? -1)
      );
      return HttpResponse.json(wrap(items));
    }),
    http.get(`${base}/enums`, () => HttpResponse.json(wrap(enums))),
    http.get(`${base}/alcohols`, () => HttpResponse.json(wrap([], 411))),
    http.post(base, async ({ request }) => {
      createBody = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(wrap({ ...kind, ...createBody, id: 99 }));
    }),
    http.put(`${base}/:id`, async ({ request }) => {
      updateBody = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(wrap({ code: 'OK', message: '', targetId: 15, responseAt: '' }));
    }),
    http.post(`${base}/batch/delete`, async ({ request }) => {
      deleteBody = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json(wrap([kind]));
    })
  );
});

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function Providers({ children }: { children: ReactNode }) {
  const toast = useToastState();
  return <ToastContext.Provider value={toast}>{children}</ToastContext.Provider>;
}

function renderAt(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  rtlRender(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Providers>
          <Routes>
            <Route path="/attributes" element={<AttributeListPage />} />
            <Route path="/attributes/values" element={<p>값 연결 탭</p>} />
          </Routes>
          <LocationProbe />
        </Providers>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return userEvent.setup();
}

const location = () => screen.getByTestId('location').textContent;

const sheet = () => screen.findByRole('dialog');

describe('위스키 속성 탭', () => {
  it('속성 탭이 선택돼 있고, 다른 탭을 누르면 그 주소로 이동한다', async () => {
    const user = renderAt('/attributes');
    expect(await screen.findByRole('tab', { name: '속성' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '속성',
      '값 연결',
      '관계',
      '시나리오',
    ]);

    await user.click(screen.getByRole('tab', { name: '값 연결' }));
    expect(location()).toBe('/attributes/values');
    expect(await screen.findByText('값 연결 탭')).toBeInTheDocument();
  });
});

describe('속성 목록', () => {
  it('왼쪽에서 그룹을 고르면 URL과 목록에 반영되고, 행을 누르면 그 속성 Sheet가 열린다', async () => {
    const user = renderAt('/attributes');
    expect(await screen.findByRole('cell', { name: '바텐더 추천 대상' })).toBeInTheDocument();
    expect(await screen.findByRole('cell', { name: '예/아니오 속성' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^바텐더 노트 ?1$/ }));

    await waitFor(() => expect(location()).toBe('/attributes?groupId=2'));
    await waitFor(() =>
      expect(screen.queryByRole('cell', { name: '바텐더 추천 대상' })).not.toBeInTheDocument()
    );

    const row = screen.getByRole('cell', { name: '추천 종류' }).closest('tr')!;
    expect(within(row).getByText('bn_kind')).toBeInTheDocument();
    await user.click(row);
    expect(location()).toBe('/attributes?groupId=2&attributeId=15');
    expect(within(await sheet()).getByRole('heading', { name: '추천 종류' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(location()).toBe('/attributes?groupId=2'));
  });
});

describe('속성 등록', () => {
  it('고른 그룹이 미리 선택된 Sheet에서 값 목록과 함께 생성하고, 만든 속성을 연다', async () => {
    const user = renderAt('/attributes?groupId=2');
    await user.click(await screen.findByRole('button', { name: '속성 추가' }));
    const panel = await sheet();
    expect(within(panel).getByRole('heading', { name: '속성 등록' })).toBeInTheDocument();
    await waitFor(() =>
      expect(within(panel).getByRole('combobox', { name: '그룹' })).toHaveTextContent('바텐더 노트')
    );

    await user.type(within(panel).getByLabelText(/^이름/), '세기');
    await user.type(within(panel).getByLabelText(/^키/), 'bn_strength');
    await user.type(within(panel).getByRole('textbox', { name: '값 추가' }), '저도수{Enter}');
    await user.type(within(panel).getByRole('textbox', { name: '값 추가' }), '고도수{Enter}');
    await user.click(within(panel).getByRole('button', { name: '등록' }));

    await waitFor(() => expect(createBody).not.toBeNull());
    expect(createBody).toMatchObject({
      key: 'bn_strength',
      displayName: '세기',
      groupId: 2,
      type: 'KEYWORD',
      datatype: 'STRING',
      allowedValues: ['저도수', '고도수'],
      allowMultipleValues: false,
      pattern: null,
    });
    await waitFor(() => expect(location()).toBe('/attributes?groupId=2&attributeId=99'));
  });

  it('값 목록을 비워 두면 allowedValues를 null로 보낸다', async () => {
    const user = renderAt('/attributes?attributeId=new');
    const panel = await sheet();
    await within(panel).findByRole('combobox', { name: '그룹' });

    await user.type(within(panel).getByLabelText(/^이름/), '브랜드');
    await user.type(within(panel).getByLabelText(/^키/), 'bn_brand');
    await user.click(within(panel).getByRole('button', { name: '등록' }));

    await waitFor(() => expect(createBody).not.toBeNull());
    expect(createBody).toMatchObject({ groupId: null, allowedValues: null });
  });
});

describe('속성 상세', () => {
  it('그룹만 바꿔 저장해도 기존 값 목록과 입력 규칙을 함께 보낸다', async () => {
    const user = renderAt('/attributes?attributeId=15');
    const panel = await sheet();
    expect(await within(panel).findByRole('heading', { name: '추천 종류' })).toBeInTheDocument();
    expect(await within(panel).findByText('411')).toBeInTheDocument();
    expect(within(panel).getByText('추천 필터와 키워드 그래프에 쓰는 라벨')).toBeInTheDocument();

    await user.click(within(panel).getByRole('combobox', { name: '그룹' }));
    await user.click(await screen.findByRole('option', { name: '바텐더 추천' }));
    await user.click(within(panel).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(updateBody).not.toBeNull());
    expect(updateBody).toEqual({
      displayName: '추천 종류',
      groupId: 1,
      type: 'KEYWORD',
      datatype: 'STRING',
      unit: null,
      description: '추천용 카테고리',
      allowMultipleValues: false,
      allowedValues: ['싱글 몰트', '라이'],
      pattern: '[가-힣 ]{1,20}',
    });
  });

  it('관계에서 보기를 누르면 관계 탭에서 그 그룹을 연다', async () => {
    const user = renderAt('/attributes?attributeId=15');
    const panel = await sheet();
    await within(panel).findByRole('heading', { name: '추천 종류' });
    await user.click(within(panel).getByRole('link', { name: '관계에서 보기' }));
    expect(location()).toBe('/attributes/relations?graphgroupIds=2');
  });

  it('삭제를 확인하면 삭제 요청을 보내고 Sheet를 닫는다', async () => {
    const user = renderAt('/attributes?attributeId=15');
    const panel = await sheet();
    await within(panel).findByRole('heading', { name: '추천 종류' });

    await user.click(within(panel).getByRole('button', { name: '삭제' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: '삭제' }));

    await waitFor(() => expect(deleteBody).toEqual({ ids: [15] }));
    await waitFor(() => expect(location()).toBe('/attributes'));
  });
});
