import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/mocks/server';
import { useAuthStore } from '@/stores/auth';
import { ToastContext, useToastState } from '@/hooks/useToast';
import { AppRoutes } from '@/routes';

vi.mock('@/components/layout/AdminLayout', async () => ({
  AdminLayout: (await import('react-router')).Outlet,
}));
vi.mock('@/pages/Dashboard', () => ({ DashboardPage: () => <p>대시보드</p> }));

const path = '/attributes/scenarios';
const base = '/admin/api/v1/attribute/groups/:groupId/scenarios';
const ok = (data: unknown) => HttpResponse.json({ success: true, code: 200, data, errors: [] });
const groups = ['추천', '시리즈', '노트'].map((name, index) => ({
  name,
  id: index + 1,
  displayOrder: index,
}));
const item = (
  id: number,
  groupId: number,
  slot: number,
  title: string,
  activeVersionId: number | null = null
) => ({
  id,
  groupId,
  slot,
  title,
  activeVersionId,
  enabled: true,
  code: null,
  lockVersion: 0,
});
const version = (id: number, versionNo: number, status = 'DRAFT') => ({
  id,
  versionNo,
  status,
  lockVersion: 0,
});
const emptyDefinition = {
  definitionSchemaVersion: 1,
  startQuestionId: null,
  stages: [],
  questions: [],
  transitions: [],
};
const question = (id: number, stageId: number, title: string, extra: object = {}) => ({
  id,
  stageId,
  branchOrder: 0,
  title,
  sourceKind: 'CATEGORY',
  attributeId: null,
  inputKind: 'SINGLE_CHOICE',
  inputConfig: { allowAny: true, choices: [] },
  ...extra,
});
// v7(적용 중): 1단계 "어디서 드세요?" → 바에서면 질문 2, 그 외는 끝 / 2단계 "피트 좋아하세요?"
const appliedDefinition = {
  definitionSchemaVersion: 1,
  startQuestionId: 1,
  stages: [
    { id: 1, position: 1 },
    { id: 2, position: 2 },
  ],
  questions: [
    question(1, 1, '어디서 드세요?', {
      inputConfig: { allowAny: true, choices: [{ id: 'bar', label: '바에서', value: 'bar' }] },
    }),
    question(2, 2, '피트 좋아하세요?', { sourceKind: 'ATTRIBUTE', attributeId: 5 }),
  ],
  transitions: [
    {
      id: 1,
      fromQuestionId: 1,
      priority: 0,
      predicate: { operator: 'EQ', value: 'bar' },
      targetKind: 'QUESTION',
      targetQuestionId: 2,
    },
    {
      id: 2,
      fromQuestionId: 1,
      priority: 1,
      predicate: { operator: 'ALWAYS' },
      targetKind: 'END',
      targetQuestionId: null,
    },
  ],
};

let items: ReturnType<typeof item>[];
let versions: Record<number, ReturnType<typeof version>[]>;
let definitions: Record<number, unknown>;
let writes: unknown[];
let calls: { method: string; url: string; body?: unknown }[];

beforeEach(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
  items = [
    item(10, 1, 1, '취향 추천', 102),
    { ...item(11, 1, 3, '선물 추천', 111), enabled: false },
    item(20, 3, 1, '새 노트'),
  ];
  versions = {
    10: [version(101, 6, 'PUBLISHED'), version(102, 7, 'PUBLISHED'), version(103, 8)],
    11: [version(111, 3, 'PUBLISHED')],
    20: [version(201, 1)],
  };
  definitions = { 102: appliedDefinition };
  writes = [];
  calls = [];
  server.use(
    http.get('/admin/api/v1/alcohols/attribute-groups', () => ok(groups)),
    http.get('/admin/api/v1/alcohols/attributes', () =>
      HttpResponse.json({
        success: true,
        code: 200,
        data: [{ id: 5, key: 'peat', displayName: '피트 정도', groupId: 1, datatype: 'STRING' }],
        errors: [],
        meta: { page: 0, size: 100, totalElements: 1, totalPages: 1, hasNext: false },
      })
    ),
    http.get('/admin/api/v1/tasting/groups', () => ok({ groups: [], families: [] })),
    http.get(base, ({ params }) => ok(items.filter((s) => s.groupId === Number(params.groupId)))),
    http.get(`${base}/:id`, ({ params }) =>
      ok({
        scenario: items.find((s) => s.id === Number(params.id)),
        versions: versions[Number(params.id)],
      })
    ),
    http.get(`${base}/:id/versions/:version`, ({ params }) =>
      ok({
        version: versions[Number(params.id)]?.find((v) => v.id === Number(params.version)),
        definition: definitions[Number(params.version)] ?? emptyDefinition,
      })
    ),
    http.put(`${base}/:id`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      calls.push({ method: 'PUT', url: `/${params.id}`, body });
      return ok({ ...items.find((s) => s.id === Number(params.id))!, ...body });
    }),
    http.post(`${base}/:id/versions/:version/publish`, async ({ params, request }) => {
      const id = Number(params.id);
      const versionId = Number(params.version);
      calls.push({
        method: 'POST',
        url: `/${id}/versions/${versionId}/publish`,
        body: await request.json(),
      });
      items = items.map((s) => (s.id === id ? { ...s, activeVersionId: versionId } : s));
      versions[id] = versions[id]!.map((v) =>
        v.id === versionId ? { ...v, status: 'PUBLISHED' } : v
      );
      return ok({ scenario: items.find((s) => s.id === id), versions: versions[id] });
    }),
    http.post(`${base}/:id/versions`, async ({ params, request }) => {
      const id = Number(params.id);
      calls.push({ method: 'POST', url: `/${id}/versions`, body: await request.json() });
      const draft = version(999, 9);
      versions[id] = [...versions[id]!, draft];
      return ok({ version: draft, definition: emptyDefinition });
    }),
    http.delete(`${base}/:id/versions/:version`, ({ params, request }) => {
      const id = Number(params.id);
      calls.push({
        method: 'DELETE',
        url: `/${id}/versions/${params.version}${new URL(request.url).search}`,
      });
      versions[id] = versions[id]!.filter((v) => v.id !== Number(params.version));
      return ok({ id: Number(params.version) });
    }),
    http.post(base, async ({ params, request }) => {
      const body = (await request.json()) as { slot: number; title: string };
      const groupId = Number(params.groupId);
      writes.push({ groupId, body });
      const scenario = item(30, groupId, body.slot, body.title);
      items.push(scenario);
      versions[30] = [version(301, 1)];
      return ok({ scenario, versions: versions[30] });
    })
  );
});

function TestApp() {
  const location = useLocation();
  const toast = useToastState();
  return (
    <ToastContext.Provider value={toast}>
      <AppRoutes />
      <output data-testid="url">
        {location.pathname}
        {location.search}
      </output>
    </ToastContext.Provider>
  );
}
function open(url = path, root = true) {
  useAuthStore.setState({
    isAuthenticated: true,
    user: { adminId: 1, email: 'admin@example.test', roles: [root ? 'ROOT_ADMIN' : 'BAR_OWNER'] },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <TestApp />
      </MemoryRouter>
    </QueryClientProvider>
  );
}
const address = () => screen.getByTestId('url').textContent!;
const submit = () => screen.getByRole('button', { name: '만들기' });
const scenarioList = () => within(screen.getByRole('navigation', { name: '시나리오 목록' }));
const heading = (name: string) => screen.findByRole('heading', { level: 2, name });
const primary = (name: string) => screen.findByRole('button', { name });
const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole('button', { name: '시나리오 메뉴' }));
  return within(await screen.findByRole('menu'));
};

describe('시나리오 탭 · 목록과 상세', () => {
  it('그룹별 이름 목록과 첫 시나리오의 적용 중 버전을 보여준다', async () => {
    open();
    await heading('취향 추천');
    ['취향 추천', '선물 추천', '새 노트'].forEach((name) =>
      expect(scenarioList().getByRole('button', { name })).toBeInTheDocument()
    );
    expect(scenarioList().getByRole('button', { name: '취향 추천' })).toHaveAttribute(
      'aria-current',
      'true'
    );
    expect(screen.getByText('앱 적용 중')).toBeVisible();
    expect(screen.getByRole('combobox', { name: '버전' })).toHaveTextContent('v7 · 앱 적용 중');
    expect(await primary('새 버전 이어서 편집')).toBeVisible();

    const first = await screen.findByRole('row', { name: /어디서 드세요/ });
    expect(first).toHaveTextContent('위스키 종류');
    expect(first).toHaveTextContent('바에서 → 2 · 그 외 → 끝');
    const second = screen.getByRole('row', { name: /피트 좋아하세요/ });
    expect(second).toHaveTextContent('피트 정도');
    expect(second).toHaveTextContent('다음 단계로');
    expect(screen.queryByRole('button', { name: /질문 추가/ })).toBeNull();
  });

  it('버전 드롭다운으로 이전 버전을 읽기 전용으로 본다', async () => {
    const user = userEvent.setup();
    open();
    await heading('취향 추천');
    await user.click(screen.getByRole('combobox', { name: '버전' }));
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'v8 · 새 버전',
      'v7 · 앱 적용 중',
      'v6',
    ]);
    await user.click(screen.getByRole('option', { name: 'v6' }));
    expect(address()).toBe(path + '?scenarioId=10&versionId=101');
    expect(await screen.findByText('이전 버전')).toBeVisible();
    expect(await primary('새 버전 이어서 편집')).toBeVisible();
  });

  it('새 버전이 없으면 보고 있는 버전으로 새 버전을 만들고 편집 상태로 바꾼다', async () => {
    const user = userEvent.setup();
    open();
    await heading('취향 추천');
    await user.click(scenarioList().getByRole('button', { name: '선물 추천' }));
    expect(address()).toBe(path + '?scenarioId=11');
    await user.click(await primary('새 버전 만들기'));
    await waitFor(() =>
      expect(calls).toEqual([
        {
          method: 'POST',
          url: '/11/versions',
          body: { expectedScenarioLockVersion: 0, sourceVersionId: 111 },
        },
      ])
    );
    await waitFor(() => expect(address()).toBe(path + '?scenarioId=11&versionId=999'));
    expect(await screen.findByText('새 버전 편집 중')).toBeVisible();
    expect(await primary('게시')).toBeVisible();
  });

  it('새 버전 이어서 편집을 누르면 그 새 버전으로 바뀐다', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await primary('새 버전 이어서 편집'));
    expect(address()).toBe(path + '?scenarioId=10&versionId=103');
    expect(await screen.findByText('새 버전 편집 중')).toBeVisible();
  });

  it('질문이 있는 새 버전을 게시하면 확인 후 게시하고 적용 중 버전으로 돌아온다', async () => {
    definitions[103] = appliedDefinition;
    const user = userEvent.setup();
    open(path + '?scenarioId=10&versionId=103');
    await screen.findByRole('row', { name: /어디서 드세요/ });
    await user.click(await primary('게시'));
    const confirm = within(await screen.findByRole('alertdialog'));
    expect(confirm.getByText(/앱에 바로 반영/)).toBeVisible();
    await user.click(confirm.getByRole('button', { name: '게시' }));
    await waitFor(() =>
      expect(calls).toEqual([
        {
          method: 'POST',
          url: '/10/versions/103/publish',
          body: { expectedScenarioLockVersion: 0, expectedLockVersion: 0 },
        },
      ])
    );
    await waitFor(() => expect(address()).toBe(path + '?scenarioId=10'));
    expect(await primary('새 버전 만들기')).toBeVisible();
    expect(screen.getByRole('combobox', { name: '버전' })).toHaveTextContent('v8 · 앱 적용 중');
  });

  it('한 번도 게시하지 않은 시나리오는 게시 전으로 보이고, 질문이 없으면 게시할 수 없다', async () => {
    open(path + '?scenarioId=20');
    await heading('새 노트');
    expect(screen.getByText('게시 전')).toBeVisible();
    await waitFor(async () => expect(await primary('게시')).toBeDisabled());
  });

  it('메뉴에서 앱 노출을 끄고, 이름을 바꾸고, 새 버전을 삭제한다', async () => {
    const user = userEvent.setup();
    open();
    await heading('취향 추천');

    await user.click((await openMenu(user)).getByRole('menuitem', { name: '앱 노출 끄기' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '끄기' })
    );
    await waitFor(() =>
      expect(calls[0]).toEqual({
        method: 'PUT',
        url: '/10',
        body: { expectedLockVersion: 0, title: '취향 추천', enabled: false },
      })
    );

    await user.click((await openMenu(user)).getByRole('menuitem', { name: '설정' }));
    const settings = within(await screen.findByRole('dialog', { name: '시나리오 설정' }));
    const name = settings.getByRole('textbox', { name: '이름' });
    await user.clear(name);
    await user.type(name, '입문 추천');
    await user.click(settings.getByRole('button', { name: '저장' }));
    await waitFor(() =>
      expect(calls[1]).toEqual({
        method: 'PUT',
        url: '/10',
        body: { expectedLockVersion: 0, title: '입문 추천', enabled: true },
      })
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(await primary('새 버전 이어서 편집'));
    await user.click((await openMenu(user)).getByRole('menuitem', { name: '새 버전 삭제' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제' })
    );
    await waitFor(() =>
      expect(calls[2]).toEqual({
        method: 'DELETE',
        url: '/10/versions/103?expectedScenarioLockVersion=0&expectedLockVersion=0',
      })
    );
    await waitFor(() => expect(address()).toBe(path + '?scenarioId=10'));
  });

  it('URL로 같은 시나리오·버전을 다시 열고, 예전 편집 주소는 탭 주소로 넘긴다', async () => {
    const first = open(path + '?scenarioId=20');
    expect(await heading('새 노트')).toBeVisible();
    first.unmount();
    open(path + '/10?groupId=1&versionId=101');
    await waitFor(() => expect(address()).toBe(path + '?scenarioId=10&versionId=101'));
    expect(await screen.findByText('이전 버전')).toBeVisible();
  });

  it('상세 조회에 실패하면 다시 시도로 복원한다', async () => {
    server.use(
      http.get(
        '/admin/api/v1/attribute/groups/1/scenarios/10',
        () => HttpResponse.json({ code: 500, errors: [] }, { status: 500 }),
        { once: true }
      )
    );
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: '다시 시도' }));
    expect(await heading('취향 추천')).toBeVisible();
  });

  it.each([path, path + '/10?groupId=1'])('ROOT_ADMIN이 아니면 %s 접근을 차단한다', async (url) => {
    open(url, false);
    expect(await screen.findByText('대시보드')).toBeVisible();
  });
});

describe('시나리오 탭 · 만들기', () => {
  it.each(['  new-code  ', '   '])(
    '그룹 ＋에서 그 그룹의 빈 번호에 한 번만 만들고 새 시나리오를 연다 (코드 "%s")',
    async (code) => {
      const user = userEvent.setup();
      open();
      await heading('취향 추천');
      await user.click(scenarioList().getByRole('button', { name: '추천에 시나리오 만들기' }));
      const dialog = within(await screen.findByRole('dialog'));
      await waitFor(() => expect(dialog.getByRole('combobox')).toHaveTextContent(/추천.*2 \/ 3/));
      await user.type(dialog.getByLabelText(/이름/), '  입문 추천  ');
      await user.type(dialog.getByLabelText(/코드/), code);
      await user.click(submit());
      await waitFor(() => expect(address()).toBe(path + '?scenarioId=30'));
      expect(writes).toEqual([
        {
          groupId: 1,
          body: { title: '입문 추천', slot: 2, ...(code.trim() ? { code: 'new-code' } : {}) },
        },
      ]);
      expect(await heading('입문 추천')).toBeVisible();
      expect(screen.getByText('게시 전')).toBeVisible();
    }
  );

  it('가득 찬 그룹은 ＋가 비활성이고, 목록 조회에 실패한 그룹은 다시 시도를 보여준다', async () => {
    items.push(item(12, 1, 2, '기타'));
    versions[12] = [version(121, 1)];
    server.use(
      http.get('/admin/api/v1/attribute/groups/3/scenarios', () =>
        HttpResponse.json({ code: 500, errors: [] }, { status: 500 })
      )
    );
    open();
    await heading('취향 추천');
    expect(scenarioList().getByRole('button', { name: '추천에 시나리오 만들기' })).toBeDisabled();
    expect(scenarioList().getByRole('button', { name: '노트에 시나리오 만들기' })).toBeDisabled();
    expect(await scenarioList().findByText(/조회에 실패했습니다/)).toBeVisible();
    expect(writes).toEqual([]);
  });

  it('동시 생성 충돌 시 사용 현황을 갱신하고 입력을 유지하며 자동으로 재전송하지 않는다', async () => {
    server.use(
      http.post(base, async ({ request }) => {
        writes.push(await request.json());
        items.push(item(12, 1, 2, '다른 시나리오'));
        versions[12] = [version(121, 1)];
        return HttpResponse.json(
          { success: false, code: 409, errors: [{ message: '이미 사용 중인 자리입니다.' }] },
          { status: 409 }
        );
      })
    );
    const user = userEvent.setup();
    open();
    await heading('취향 추천');
    await user.click(scenarioList().getByRole('button', { name: '추천에 시나리오 만들기' }));
    const name = await screen.findByLabelText(/이름/);
    await user.type(name, '보존할 이름');
    await user.click(submit());
    expect(await screen.findByText('이미 사용 중인 자리입니다.')).toBeVisible();
    expect(name).toHaveValue('보존할 이름');
    expect(await screen.findByText(/추천.*3 \/ 3/)).toBeVisible();
    expect(submit()).toBeDisabled();
    expect(writes).toHaveLength(1);
  });

  it('코드가 중복되면 이름과 코드를 유지하고 사용자가 수정한 뒤 다시 제출할 수 있다', async () => {
    server.use(
      http.post(
        base,
        async ({ request }) => {
          writes.push(await request.json());
          return HttpResponse.json(
            {
              success: false,
              code: 409,
              errors: [{ message: '시나리오 코드가 이미 사용 중입니다.' }],
            },
            { status: 409 }
          );
        },
        { once: true }
      )
    );
    const user = userEvent.setup();
    open();
    await heading('취향 추천');
    await user.click(scenarioList().getByRole('button', { name: '시리즈에 시나리오 만들기' }));
    const dialog = within(await screen.findByRole('dialog'));
    const title = dialog.getByLabelText(/이름/);
    const code = dialog.getByLabelText(/코드/);
    await user.type(title, '새 시리즈');
    await user.type(code, 'series');
    await user.click(submit());
    expect(await screen.findByText('시나리오 코드가 이미 사용 중입니다.')).toBeVisible();
    expect(title).toHaveValue('새 시리즈');
    expect(code).toHaveValue('series');
    expect(writes).toHaveLength(1);
    await user.type(code, '-next');
    await user.click(submit());
    await waitFor(() => expect(address()).toBe(path + '?scenarioId=30'));
    expect(writes[1]).toEqual({
      groupId: 2,
      body: { slot: 1, title: '새 시리즈', code: 'series-next' },
    });
    expect(await scenarioList().findByRole('button', { name: '새 시리즈' })).toBeVisible();
  });
});
