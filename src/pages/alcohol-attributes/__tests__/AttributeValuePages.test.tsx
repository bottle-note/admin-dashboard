import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { http, HttpResponse } from 'msw';
import type { ReactNode } from 'react';

import { server } from '@/test/mocks/server';
import { ToastContext, useToastState } from '@/hooks/useToast';
import type { AlcoholAttribute, AttributeMapping } from '@/types/api/alcohol-attribute.api';

import { AttributeValueListPage } from '../AttributeValueList';

const base = '/admin/api/v1/alcohols/attributes';
const audit = {
  createAt: '2026-11-05T10:27:00',
  lastModifyAt: '2026-11-05T10:27:00',
  createPrincipal: null,
  lastModifyPrincipal: null,
};
const groups = [
  { ...audit, id: 2, name: '바텐더 노트', description: null, displayOrder: 0 },
  { ...audit, id: 3, name: '시리즈', description: null, displayOrder: 1 },
];
const attribute = (value: Partial<AlcoholAttribute> & Pick<AlcoholAttribute, 'id'>) =>
  ({
    ...audit,
    key: `attr_${value.id}`,
    displayName: '',
    type: 'KEYWORD',
    datatype: 'STRING',
    unit: null,
    description: null,
    groupId: 2,
    allowMultipleValues: false,
    allowedValues: null,
    pattern: null,
    ...value,
  }) as AlcoholAttribute;

const kind = attribute({
  id: 11,
  displayName: '추천 종류',
  allowedValues: ['싱글 몰트', '아메리칸 위스키', '라이'],
});
const taste = attribute({
  id: 12,
  displayName: '맛',
  allowMultipleValues: true,
  allowedValues: ['달콤', '바닐라', '스파이시'],
});
const score = attribute({ id: 13, displayName: '추천 점수', datatype: 'DOUBLE', unit: '점' });
const flavored = attribute({
  id: 14,
  displayName: '향 첨가 여부',
  type: 'FLAG',
  datatype: 'BOOLEAN',
});
const batchCode = attribute({
  id: 21,
  displayName: '배치 코드',
  groupId: 3,
  type: 'IDENTITY',
  pattern: '[a-z0-9_]+',
});
const release = attribute({
  id: 22,
  displayName: '릴리즈 이름',
  groupId: 3,
  allowMultipleValues: true,
});
const memo = attribute({ id: 31, displayName: '메모 태그', groupId: null });
const attributes = [kind, taste, score, flavored, batchCode, release, memo];

const mapping = (id: number, attributeId: number, value: string): AttributeMapping => ({
  ...audit,
  id,
  alcoholId: 1031,
  attributeId,
  value,
});
const mappings = [mapping(501, 12, '달콤'), mapping(502, 13, '3.8'), mapping(503, 14, 'true')];

const wrap = (data: unknown, total = Array.isArray(data) ? data.length : 1) => ({
  success: true,
  code: 200,
  data,
  errors: [],
  meta: { page: 0, size: 20, totalElements: total, totalPages: 1, hasNext: false },
});

type Call = { method: string; path: string; body?: unknown };
let calls: Call[] = [];
let searchBodies: Record<string, unknown>[] = [];
let failUpdate = false;
let manyRows = false;

beforeEach(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
  calls = [];
  searchBodies = [];
  failUpdate = false;
  manyRows = false;
  server.use(
    http.get('/admin/api/v1/alcohols/attribute-groups', () => HttpResponse.json(wrap(groups))),
    http.get(base, () => HttpResponse.json(wrap(attributes))),
    http.get(`${base}/summary`, () =>
      HttpResponse.json(
        wrap(
          attributes.map((item) => {
            const linked = mappings.filter((m) => m.attributeId === item.id);
            return {
              attribute: item,
              alcoholIds: linked.map((m) => m.alcoholId),
              mappingIds: linked.map((m) => m.id),
              mappings: linked,
              registeredCount: linked.length,
              selectedCount: linked.length,
            };
          })
        )
      )
    ),
    http.post(`${base}/alcohols/search`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      searchBodies.push(body);
      const page = Number(body.page ?? 0);
      if (body.size === 1) return HttpResponse.json(wrap([], 7));
      if (manyRows) {
        const items = Array.from({ length: 100 }, (_, index) => ({
          alcoholId: 5000 + page * 100 + index,
          korName: `항목 ${page * 100 + index}`,
          engName: null,
          korCategory: null,
          imageUrl: null,
          attributes: [],
        }));
        return HttpResponse.json({
          ...wrap(items, 1000),
          meta: { page, size: 100, totalElements: 1000, totalPages: 10, hasNext: page < 9 },
        });
      }
      return HttpResponse.json(
        wrap(
          [
            {
              alcoholId: 1031,
              korName: '버팔로 트레이스',
              engName: 'Buffalo Trace',
              korCategory: '버번',
              imageUrl: null,
              attributes: mappings.map((m) => ({
                mappingId: m.id,
                value: m.value,
                attribute: attributes.find((item) => item.id === m.attributeId),
              })),
            },
            {
              alcoholId: 1045,
              korName: '메이커스 마크',
              engName: "Maker's Mark",
              korCategory: '버번',
              imageUrl: null,
              attributes: [],
            },
          ],
          3210
        )
      );
    }),
    http.post(`${base}/mappings/batch`, async ({ request }) => {
      const body = await request.json();
      calls.push({ method: 'POST', path: 'batch', body });
      return HttpResponse.json(wrap({ added: 1, skipped: 0, createdIds: [900] }));
    }),
    http.put(`${base}/mappings/:id`, async ({ request, params }) => {
      const body = await request.json();
      calls.push({ method: 'PUT', path: String(params.id), body });
      if (failUpdate)
        return HttpResponse.json(
          {
            success: false,
            code: 400,
            data: null,
            errors: [{ message: '값이 올바르지 않습니다.' }],
          },
          { status: 400 }
        );
      return HttpResponse.json(wrap(mapping(Number(params.id), 13, '4.2')));
    }),
    http.delete(`${base}/mappings/:id`, ({ params }) => {
      calls.push({ method: 'DELETE', path: String(params.id) });
      return HttpResponse.json(wrap({ code: 'OK', message: '', targetId: 0, responseAt: '' }));
    }),
    http.get('/admin/api/v1/alcohols/:alcoholId', () =>
      HttpResponse.json(
        wrap({
          alcoholId: 1031,
          korName: '버팔로 트레이스',
          engName: 'Buffalo Trace',
          korCategory: '버번',
          engCategory: 'Bourbon',
          categoryGroup: 'BOURBON',
          imageUrl: null,
        })
      )
    )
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
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Providers>
          <Routes>
            <Route path="/attributes/values" element={<AttributeValueListPage />} />
            <Route path="/attributes" element={<p>속성 탭</p>} />
            <Route path="/attributes/relations" element={<p>관계 탭</p>} />
          </Routes>
          <LocationProbe />
        </Providers>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const location = () => screen.getByTestId('location').textContent;

// 값 분포·연결 수를 세는 요청(size 1)을 뺀 목록 조회 요청
const listBodies = () => searchBodies.filter((body) => body.size !== 1);
const lastListBody = () => listBodies()[listBodies().length - 1];

describe('값 연결 · 속성 기준 목록', () => {
  it('처음 들어오면 첫 그룹의 첫 속성을 열고, 그 속성 값이 없는 항목을 조회한다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values');

    const row = await screen.findByRole('row', { name: /버팔로 트레이스/ });
    expect(screen.getByRole('heading', { name: '추천 종류' })).toBeInTheDocument();
    expect(lastListBody()).toEqual({
      conditions: [{ key: 'attr_11', operator: 'NOT_EXISTS' }],
      linkedOnly: false,
      page: 0,
      size: 20,
    });
    expect(screen.getByRole('columnheader', { name: '추천 종류' })).toBeInTheDocument();
    expect(within(row).getAllByRole('cell')[5]).toHaveTextContent('-');
    expect(screen.getByRole('button', { name: /맛/ })).toHaveTextContent('여러 개');
    expect(screen.queryByRole('button', { name: /배치 코드/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: '속성 그룹' }));
    expect(await screen.findByRole('option', { name: '미분류' })).toBeInTheDocument();
  });

  it('값 분포 칩을 누르면 값 있음 + 그 값으로 다시 조회하고 URL에 남긴다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values');
    await screen.findByRole('row', { name: /버팔로 트레이스/ });

    await user.click(await screen.findByRole('button', { name: /^싱글 몰트/ }));

    await waitFor(() =>
      expect(lastListBody()).toMatchObject({
        conditions: [{ key: 'attr_11', operator: 'EQ', value: '싱글 몰트' }],
      })
    );
    const params = new URLSearchParams(location()?.split('?')[1]);
    expect(params.get('state')).toBe('linked');
    expect(params.get('value')).toBe('싱글 몰트');
    expect(screen.getByRole('combobox', { name: '연결 상태' })).toHaveTextContent('값 있음');
    expect(screen.getByRole('combobox', { name: '값' })).toHaveTextContent('싱글 몰트');
    expect(screen.getByRole('combobox', { name: '값' })).toBeEnabled();
  });

  it('URL의 그룹·속성·검색어·상태·페이지로 같은 조회를 복원한다', async () => {
    renderAt('/attributes/values?groupId=3&attributeId=22&q=버번&state=linked&page=1');

    await screen.findByRole('heading', { name: '릴리즈 이름' });
    await waitFor(() =>
      expect(lastListBody()).toEqual({
        keyword: '버번',
        conditions: [{ key: 'attr_22', operator: 'EXISTS' }],
        linkedOnly: false,
        page: 1,
        size: 20,
      })
    );
    expect(screen.getByRole('combobox', { name: '속성 그룹' })).toHaveTextContent('시리즈');
  });

  it('선택한 항목에 같은 값을 넣으면 한 번에 연결하고 선택을 푼다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values');
    await screen.findByRole('row', { name: /버팔로 트레이스/ });

    await user.click(screen.getByRole('checkbox', { name: '버팔로 트레이스 선택' }));
    await user.click(screen.getByRole('checkbox', { name: '메이커스 마크 선택' }));
    expect(screen.getByText('2 / 500 선택')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '선택 항목에 값 설정' }));

    const dialog = await screen.findByRole('dialog', { name: '선택 항목에 값 설정' });
    expect(dialog).toHaveTextContent('선택한 2개의 추천 종류에 같은 값을 넣어요.');
    await user.click(within(dialog).getByRole('combobox', { name: '추천 종류' }));
    await user.click(await screen.findByRole('option', { name: '라이' }));
    await user.click(within(dialog).getByRole('button', { name: '2개 연결' }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: 'POST',
      path: 'batch',
      body: {
        items: [
          { alcoholId: 1031, attributeId: 11, value: '라이' },
          { alcoholId: 1045, attributeId: 11, value: '라이' },
        ],
      },
    });
    await waitFor(() => expect(screen.getByText('0 / 500 선택')).toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('행을 누르면 목록 위에 그 그룹 값 설정 Sheet가 열리고, 닫으면 같은 목록으로 돌아온다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values?groupId=3&q=버번');

    const row = await screen.findByRole('row', { name: /버팔로 트레이스/ });
    await user.click(row);
    expect(location()).toBe('/attributes/values?groupId=3&q=%EB%B2%84%EB%B2%88&alcoholId=1031');
    const sheet = await screen.findByRole('dialog');
    await within(sheet).findByRole('textbox', { name: '배치 코드' });
    expect(within(sheet).getByText('시리즈')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(location()).toBe('/attributes/values?groupId=3&q=%EB%B2%84%EB%B2%88')
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('속성 상세를 누르면 속성 탭에서 그 속성을 연다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values');
    await screen.findByRole('heading', { name: '추천 종류' });

    await user.click(screen.getByRole('button', { name: '속성 상세' }));
    expect(location()).toBe('/attributes?attributeId=11');
  });

  it('관계에서 보기는 고른 값이 없으면 그 그룹만 골라 관계 탭을 연다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values');
    await screen.findByRole('heading', { name: '추천 종류' });
    await user.click(screen.getByRole('button', { name: '관계에서 보기' }));
    expect(location()).toBe('/attributes/relations?graphgroupIds=2');
  });

  it('값 칩을 고른 뒤 관계에서 보기를 누르면 그 값이 조건이 된다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values');
    await user.click(await screen.findByRole('button', { name: /^싱글 몰트/ }));
    await user.click(screen.getByRole('button', { name: '관계에서 보기' }));
    expect(location()).toBe(
      `/attributes/relations?${new URLSearchParams({
        graphgroupIds: '2',
        graphconditions: JSON.stringify([{ key: 'attr_11', operator: 'EQ', value: '싱글 몰트' }]),
      })}`
    );
  });

  it('체크박스는 행 이동을 하지 않고, 속성을 바꾸면 선택이 풀린다', async () => {
    const user = userEvent.setup();
    renderAt('/attributes/values');
    await screen.findByRole('row', { name: /버팔로 트레이스/ });

    await user.click(screen.getByRole('checkbox', { name: '버팔로 트레이스 선택' }));
    expect(location()).toBe('/attributes/values');
    expect(screen.getByText('1 / 500 선택')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /맛/ }));
    expect(await screen.findByText('0 / 500 선택')).toBeInTheDocument();
  });

  it('선택은 페이지를 넘어도 유지되고 500개에서 더 고를 수 없다', async () => {
    manyRows = true;
    const user = userEvent.setup();
    renderAt('/attributes/values?size=100');

    for (let page = 0; page < 5; page += 1) {
      await screen.findByRole('row', { name: new RegExp(`항목 ${page * 100}\\b`) });
      await user.click(screen.getByRole('checkbox', { name: '현재 페이지 전체 선택' }));
      await user.click(screen.getByRole('button', { name: /다음/ }));
    }
    await screen.findByRole('row', { name: /항목 500\b/ });
    expect(screen.getByText('500 / 500 선택')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '항목 500 선택' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: '현재 페이지 전체 선택' })).toBeDisabled();
  }, 20000);
});

describe('값 연결 · 그룹별 값 설정', () => {
  async function openDetail(groupId = 2) {
    const user = userEvent.setup();
    renderAt(`/attributes/values?groupId=${groupId}&alcoholId=1031`);
    await screen.findByRole('heading', { name: '버팔로 트레이스' });
    await screen.findByRole('textbox', { name: groupId === 2 ? '추천 점수' : '배치 코드' });
    return user;
  }

  it('빈 값을 채우고 복수 값을 더하면 확인 후 새 값만 한 번에 연결한다', async () => {
    const user = await openDetail();

    await user.click(screen.getByRole('combobox', { name: '추천 종류' }));
    await user.click(await screen.findByRole('option', { name: '아메리칸 위스키' }));
    await user.click(screen.getByRole('button', { name: '스파이시' }));
    await user.click(screen.getByRole('button', { name: '저장' }));

    const dialog = await screen.findByRole('alertdialog', { name: '변경한 값을 저장할까요?' });
    expect(
      within(dialog).getByRole('row', { name: /추천 종류 없음 아메리칸 위스키/ })
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('row', { name: /맛 달콤 달콤, 스파이시/ })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: 'POST',
      path: 'batch',
      body: {
        items: [
          { alcoholId: 1031, attributeId: 11, value: '아메리칸 위스키' },
          { alcoholId: 1031, attributeId: 12, value: '스파이시' },
        ],
      },
    });
  });

  it('값 수정과 지우기를 함께 저장하면 수정 후 해제한다', async () => {
    const user = await openDetail();

    const scoreInput = screen.getByRole('textbox', { name: '추천 점수' });
    await user.clear(scoreInput);
    await user.type(scoreInput, '4.2');
    await user.click(screen.getByRole('button', { name: '향 첨가 여부 값 지우기' }));
    await user.click(screen.getByRole('button', { name: '저장' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(
      within(dialog).getByRole('row', { name: /추천 점수 3.8 점 4.2 점/ })
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('row', { name: /향 첨가 여부 예 없음/ })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls).toEqual([
      { method: 'PUT', path: '502', body: { value: '4.2' } },
      { method: 'DELETE', path: '503' },
    ]);
  });

  it('형식에 맞지 않는 값은 오류를 보여주고 저장하지 않는다', async () => {
    const user = await openDetail(3);

    await user.type(screen.getByRole('textbox', { name: '배치 코드' }), 'Buffalo');
    await user.click(screen.getByRole('button', { name: '저장' }));

    expect(await screen.findByText(/영문 소문자·숫자·밑줄\(_\)/)).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('복수 값은 Enter나 추가 버튼으로 넣고 중복은 한 번만 보낸다', async () => {
    const user = await openDetail(3);

    const input = screen.getByRole('textbox', { name: '릴리즈 이름 새 값' });
    await user.type(input, '2024 에디션{Enter}');
    await user.type(input, ' 2024 에디션 ');
    await user.click(screen.getByRole('button', { name: '릴리즈 이름 값 추가' }));
    await user.click(screen.getByRole('button', { name: '저장' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '저장' })
    );

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toEqual({
      items: [{ alcoholId: 1031, attributeId: 22, value: '2024 에디션' }],
    });
  });

  it('수정 요청이 실패하면 남은 해제 요청을 보내지 않는다', async () => {
    failUpdate = true;
    const user = await openDetail();

    const scoreInput = screen.getByRole('textbox', { name: '추천 점수' });
    await user.clear(scoreInput);
    await user.type(scoreInput, '4.2');
    await user.click(screen.getByRole('button', { name: '향 첨가 여부 값 지우기' }));
    await user.click(screen.getByRole('button', { name: '저장' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '저장' })
    );

    await waitFor(() => expect(calls).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(calls).toEqual([{ method: 'PUT', path: '502', body: { value: '4.2' } }]);
  });
});
