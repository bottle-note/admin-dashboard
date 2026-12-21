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
      sourceKind: 'ATTRIBUTE',
      attributeId: 6,
      inputConfig: { allowAny: true, choices: [{ id: 'bar', label: '바에서', value: '바에서' }] },
    }),
    question(2, 2, '피트 좋아하세요?', {
      sourceKind: 'ATTRIBUTE',
      attributeId: 5,
      inputConfig: { allowAny: true, choices: [{ id: 'weak', label: '약함', value: '약함' }] },
    }),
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

const attribute = (id: number, key: string, displayName: string, allowedValues: string[]) => ({
  id,
  key,
  displayName,
  groupId: 1,
  datatype: 'STRING',
  type: 'KEYWORD',
  allowedValues,
  allowMultipleValues: false,
  unit: null,
});
type SaveBody = {
  expectedLockVersion: number;
  definition: {
    startQuestionId: number | null;
    stages: { id: number; position: number }[];
    questions: {
      id: number;
      stageId: number;
      title: string;
      sourceKind: string;
      attributeId: number | null;
      inputConfig: { choices?: { id: string; label: string; value: unknown }[] };
    }[];
    transitions: {
      fromQuestionId: number;
      priority: number;
      predicate: { operator: string; value?: unknown };
      targetKind: string;
      targetQuestionId: number | null;
    }[];
  };
};

let items: ReturnType<typeof item>[];
let versions: Record<number, ReturnType<typeof version>[]>;
let definitions: Record<number, unknown>;
let writes: unknown[];
let calls: { method: string; url: string; body?: unknown }[];
let saves: { url: string; body: SaveBody }[];
let previews: { answers: unknown[] }[];
let saveConflict = false;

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
  saves = [];
  previews = [];
  saveConflict = false;
  server.use(
    http.get('/admin/api/v1/alcohols/attribute-groups', () => ok(groups)),
    http.get('/admin/api/v1/alcohols/attributes', () =>
      HttpResponse.json({
        success: true,
        code: 200,
        data: [
          attribute(5, 'peat', '피트 정도', ['약함', '강함']),
          attribute(6, 'place', '마시는 곳', ['바에서', '집에서']),
        ],
        errors: [],
        meta: { page: 0, size: 100, totalElements: 2, totalPages: 1, hasNext: false },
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
    http.put(`${base}/:id/versions/:version`, async ({ params, request }) => {
      const body = (await request.json()) as SaveBody;
      saves.push({ url: `/${params.id}/versions/${params.version}`, body });
      if (saveConflict)
        return HttpResponse.json(
          { success: false, code: 409, errors: [{ message: '다른 곳에서 먼저 바뀌었습니다.' }] },
          { status: 409 }
        );
      const id = Number(params.id);
      const versionId = Number(params.version);
      definitions[versionId] = body.definition;
      versions[id] = versions[id]!.map((v) =>
        v.id === versionId ? { ...v, lockVersion: v.lockVersion + 1 } : v
      );
      return ok({
        version: versions[id]!.find((v) => v.id === versionId),
        definition: body.definition,
      });
    }),
    http.post(`${base}/:id/versions/:version/preview`, async ({ request }) => {
      const body = (await request.json()) as { answers: { questionId: number }[] };
      previews.push({ answers: body.answers });
      const answered = new Set(body.answers.map((a) => a.questionId));
      const items = answered.has(2)
        ? []
        : [
            {
              alcoholId: 7,
              korName: '글렌피딕 12년',
              engName: null,
              categoryGroup: 'SINGLE_MALT',
              korCategory: '싱글 몰트',
              abv: 40,
              abvRaw: null,
              attributes: [],
            },
          ];
      return HttpResponse.json({
        success: true,
        code: 200,
        errors: [],
        data: {
          path: answered.has(1) ? [1, 2] : [1],
          nextQuestionId: null,
          completed: false,
          answers: body.answers,
          discardedQuestionIds: [],
          contributions: [],
          viewedQuestionId: null,
          candidates: { items, totalCount: items.length, attributeDefinitions: [] },
        },
        meta: { page: 0, size: 25, totalElements: items.length, totalPages: 1, hasNext: false },
      });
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
    expect(first).toHaveTextContent('마시는 곳');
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

describe('시나리오 탭 · 질문 편집', () => {
  const editDraft = async () => {
    definitions[103] = appliedDefinition;
    const user = userEvent.setup();
    open(path + '?scenarioId=10&versionId=103');
    await screen.findByRole('row', { name: /어디서 드세요/ });
    return user;
  };
  const openQuestion = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
    await user.click(screen.getByRole('row', { name }));
    return within(await screen.findByRole('dialog'));
  };
  const pick = async (
    user: ReturnType<typeof userEvent.setup>,
    dialog: ReturnType<typeof within>,
    label: string,
    option: string | RegExp
  ) => {
    await user.click(dialog.getByRole('combobox', { name: label }));
    await user.click(await screen.findByRole('option', { name: option }));
  };
  const lastSave = () => saves[saves.length - 1]!.body;

  it('질문 문구를 바꿔 저장하면 그 질문만 바뀐 정의를 바로 저장한다', async () => {
    const user = await editDraft();
    const dialog = await openQuestion(user, /어디서 드세요/);
    const title = dialog.getByRole('textbox', { name: '질문 문구' });
    await user.clear(title);
    await user.type(title, '어디서 마셔요?');
    await user.click(dialog.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]!.url).toBe('/10/versions/103');
    expect(lastSave().expectedLockVersion).toBe(0);
    expect(lastSave().definition.questions.map((q) => q.title)).toEqual([
      '어디서 마셔요?',
      '피트 좋아하세요?',
    ]);
    expect(
      lastSave()
        .definition.transitions.filter((t) => t.fromQuestionId === 1)
        .map((t) => [t.predicate.operator, t.targetQuestionId])
    ).toEqual([
      ['EQ', 2],
      ['ALWAYS', null],
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByRole('row', { name: /어디서 마셔요/ })).toBeVisible();
  });

  it('질문을 추가하면 속성 값 목록으로 보기를 채우고, 사용을 끈 보기는 빼고 새 단계에 저장한다', async () => {
    const user = await editDraft();
    await user.click(screen.getByRole('button', { name: '질문 추가' }));
    const dialog = within(await screen.findByRole('dialog', { name: '새 질문' }));
    await user.type(dialog.getByRole('textbox', { name: '질문 문구' }), '피트는 얼마나?');
    await pick(user, dialog, '묻는 것', '피트 정도');
    expect(dialog.getByRole('checkbox', { name: '약함 사용' })).toBeChecked();
    await user.click(dialog.getByRole('checkbox', { name: '강함 사용' }));
    await user.click(dialog.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(saves).toHaveLength(1));
    const { questions, stages } = lastSave().definition;
    expect(stages).toHaveLength(3);
    const added = questions[2]!;
    expect(added).toMatchObject({
      title: '피트는 얼마나?',
      sourceKind: 'ATTRIBUTE',
      attributeId: 5,
      stageId: stages[2]!.id,
    });
    expect(added.id).toBeLessThan(0);
    expect(added.inputConfig.choices).toEqual([
      { id: expect.any(String), label: '약함', value: '약함' },
    ]);
  });

  it('질문이 없는 시나리오에 첫 질문을 추가하면 시작 질문이 된다', async () => {
    const user = userEvent.setup();
    open(path + '?scenarioId=20');
    await user.click(await screen.findByRole('button', { name: '질문 추가' }));
    const dialog = within(await screen.findByRole('dialog', { name: '새 질문' }));
    await user.type(dialog.getByRole('textbox', { name: '질문 문구' }), '어떤 종류?');
    await pick(user, dialog, '묻는 것', '위스키 종류');
    await user.click(dialog.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(lastSave().definition.startQuestionId).toBe(lastSave().definition.questions[0]!.id);
  });

  it('분기를 추가하면 조건 규칙 뒤에 그 외 규칙을 마지막으로 저장한다', async () => {
    const user = await editDraft();
    const dialog = await openQuestion(user, /어디서 드세요/);
    await user.click(dialog.getByRole('checkbox', { name: '집에서 사용' }));
    await user.click(dialog.getByRole('button', { name: '분기 추가' }));
    await pick(user, dialog, '분기 2 조건', '집에서');
    await pick(user, dialog, '분기 2 다음', /피트 좋아하세요/);
    await user.click(dialog.getByRole('button', { name: '저장' }));

    await waitFor(() => expect(saves).toHaveLength(1));
    const rules = lastSave()
      .definition.transitions.filter((t) => t.fromQuestionId === 1)
      .sort((a, b) => a.priority - b.priority);
    expect(rules.map((t) => [t.predicate.operator, t.targetKind, t.targetQuestionId])).toEqual([
      ['EQ', 'QUESTION', 2],
      ['EQ', 'QUESTION', 2],
      ['ALWAYS', 'END', null],
    ]);
    const home = lastSave().definition.questions[0]!.inputConfig.choices!.find(
      (c) => c.label === '집에서'
    );
    expect(rules[1]!.predicate.value).toBe(home!.id);
  });

  it('다음 질문은 뒤 단계 질문과 끝만 고를 수 있고, 그 외 행은 지울 수 없다', async () => {
    const user = await editDraft();
    let dialog = await openQuestion(user, /피트 좋아하세요/);
    await user.click(dialog.getByRole('combobox', { name: '다음 질문' }));
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      '다음 단계로',
      '끝',
    ]);
    await user.keyboard('{Escape}');
    await user.click(dialog.getByRole('button', { name: '취소' }));

    dialog = await openQuestion(user, /어디서 드세요/);
    expect(dialog.getByRole('button', { name: '분기 1 삭제' })).toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: /그 외.*삭제/ })).toBeNull();
    await user.click(dialog.getByRole('combobox', { name: '분기 1 다음' }));
    expect((await screen.findAllByRole('option')).map((o) => o.textContent)).toEqual([
      '2. 피트 좋아하세요?',
      '끝',
    ]);
  });

  it('질문을 삭제하면 그 질문을 가리키던 분기와 빈 단계도 함께 지운다', async () => {
    const user = await editDraft();
    const dialog = await openQuestion(user, /피트 좋아하세요/);
    await user.click(dialog.getByRole('button', { name: '질문 삭제' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제' })
    );
    await waitFor(() => expect(saves).toHaveLength(1));
    const { questions, stages, transitions, startQuestionId } = lastSave().definition;
    expect(questions.map((q) => q.id)).toEqual([1]);
    expect(stages).toEqual([{ id: 1, position: 1 }]);
    expect(transitions.map((t) => [t.predicate.operator, t.targetQuestionId])).toEqual([
      ['ALWAYS', null],
    ]);
    expect(startQuestionId).toBe(1);
  });

  it('분기에 쓰인 보기는 사용을 끌 수 없다', async () => {
    const user = await editDraft();
    const dialog = await openQuestion(user, /어디서 드세요/);
    await user.click(dialog.getByRole('checkbox', { name: '바에서 사용' }));
    await user.click(dialog.getByRole('button', { name: '저장' }));
    expect(await dialog.findByText('분기에 쓰인 보기는 끌 수 없어요.')).toBeVisible();
    expect(saves).toEqual([]);
  });

  it('저장이 충돌하면 안내하고 입력을 남긴 채 Dialog를 유지한다', async () => {
    saveConflict = true;
    const user = await editDraft();
    const dialog = await openQuestion(user, /어디서 드세요/);
    const title = dialog.getByRole('textbox', { name: '질문 문구' });
    await user.clear(title);
    await user.type(title, '보존할 문구');
    await user.click(dialog.getByRole('button', { name: '저장' }));
    expect(await dialog.findByText('다른 곳에서 먼저 바뀌었습니다.')).toBeVisible();
    expect(title).toHaveValue('보존할 문구');
  });

  it('게시된 버전은 질문을 고칠 수 없다', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('row', { name: /어디서 드세요/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('시나리오 탭 · 미리보기', () => {
  it('답을 고르면 후보를 다시 찾고, 0개가 되면 값 연결로 보낸다', async () => {
    const user = userEvent.setup();
    open();
    await screen.findByRole('row', { name: /어디서 드세요/ });
    await user.click(screen.getByRole('tab', { name: '미리보기' }));

    await user.click(await screen.findByRole('combobox', { name: '1. 어디서 드세요?' }));
    await user.click(await screen.findByRole('option', { name: '바에서' }));
    await waitFor(() =>
      expect(previews[previews.length - 1]!.answers).toEqual([
        { questionId: 1, kind: 'CHOICE', choiceId: 'bar' },
      ])
    );
    expect(await screen.findByText('후보 1개')).toBeVisible();
    expect(screen.getByRole('row', { name: /글렌피딕 12년/ })).toBeVisible();

    await user.click(await screen.findByRole('combobox', { name: '2. 피트 좋아하세요?' }));
    await user.click(await screen.findByRole('option', { name: '약함' }));
    expect(await screen.findByText(/2\. 피트 좋아하세요\?에서 후보가 0개가 됐어요/)).toBeVisible();
    expect(screen.getByRole('link', { name: '값 연결에서 피트 정도 채우기' })).toHaveAttribute(
      'href',
      '/attributes/values?groupId=1&attributeId=5'
    );
  });

  it('이 답변으로 관계 보기를 누르면 속성 질문의 답을 조건으로 관계 탭을 연다', async () => {
    server.use(
      http.post('/admin/api/v1/alcohols/attributes/alcohols/facets', () =>
        ok({ items: [], hasNext: false })
      ),
      http.post('/admin/api/v1/alcohols/attributes/alcohols/search', () =>
        HttpResponse.json({
          success: true,
          code: 200,
          data: [],
          errors: [],
          meta: { page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
        })
      )
    );
    const user = userEvent.setup();
    open();
    await screen.findByRole('row', { name: /어디서 드세요/ });
    await user.click(screen.getByRole('tab', { name: '미리보기' }));
    await user.click(await screen.findByRole('combobox', { name: '1. 어디서 드세요?' }));
    await user.click(await screen.findByRole('option', { name: '바에서' }));
    await screen.findByText('후보 1개');
    await user.click(screen.getByRole('link', { name: '이 답변으로 관계 보기' }));
    expect(address()).toBe(
      `/attributes/relations?${new URLSearchParams({
        graphgroupIds: '1',
        graphconditions: JSON.stringify([{ key: 'place', operator: 'EQ', value: '바에서' }]),
      })}`
    );
  });
});
