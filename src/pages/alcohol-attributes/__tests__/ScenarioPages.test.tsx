import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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
let items: ReturnType<typeof item>[];
const versions: Record<number, ReturnType<typeof version>[]> = {
  10: [version(101, 6, 'PUBLISHED'), version(102, 7, 'PUBLISHED'), version(103, 8)],
  11: [version(111, 3, 'PUBLISHED')],
  20: [version(201, 1)],
};
let writes: unknown[];

beforeEach(() => {
  Element.prototype.hasPointerCapture = () => false;
  items = [
    item(10, 1, 1, '취향 추천', 102),
    { ...item(11, 1, 3, '선물 추천', 111), enabled: false },
    item(20, 3, 1, '새 노트'),
  ];
  writes = [];
  server.use(
    http.get('/admin/api/v1/alcohols/attribute-groups', () => ok(groups)),
    http.get('/admin/api/v1/alcohols/attributes', () => ok([])),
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
        definition: {
          definitionSchemaVersion: 1,
          startQuestionId: null,
          stages: [],
          questions: [],
          transitions: [],
        },
      })
    ),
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
const createButton = () => screen.findByRole('button', { name: '시나리오 만들기' });
const submit = () => screen.getByRole('button', { name: '만들기' });

it('그룹 안에서 시나리오마다 한 행에 적용 버전과 초안을 구분한다', async () => {
  open();
  await screen.findByText('v8');
  const row = within(screen.getByRole('row', { name: /취향 추천/ }));
  expect(row.getByText('v7')).toBeVisible();
  expect(row.getByText('v8')).toBeVisible();
  expect(await screen.findByText(/노출 꺼짐/)).toBeVisible();
  expect(screen.getByRole('row', { name: /선물 추천/ })).toHaveTextContent('v3');
  await screen.findByText('v1');
  expect(
    within(screen.getByRole('row', { name: /새 노트/ })).getAllByRole('cell')[3]
  ).toHaveTextContent('—');
  expect(screen.getAllByRole('row')).toHaveLength(4);
});

it('필터 URL로 다시 열면 빈 그룹에 가짜 행을 만들지 않는다', async () => {
  const user = userEvent.setup();
  const first = open();
  await screen.findByText('취향 추천');
  await user.click(screen.getByRole('combobox', { name: '그룹 필터' }));
  await user.click(screen.getByRole('option', { name: '시리즈' }));
  expect(address()).toBe(path + '?groupId=2');
  const url = address();
  first.unmount();
  open(url);
  expect(await screen.findByText('등록된 시나리오가 없습니다.')).toBeVisible();
  expect(screen.getByRole('combobox', { name: '그룹 필터' })).toHaveTextContent('시리즈');
  expect(screen.queryByText('취향 추천')).toBeNull();
});

it('편집기에서 버전을 바꿔도 전체 목록으로 돌아온다', async () => {
  const user = userEvent.setup();
  open();
  await user.click(await screen.findByText('취향 추천'));
  const select = await screen.findByLabelText('시나리오 버전');
  expect(select).toHaveValue('103');
  await user.selectOptions(select, '102');
  expect(address()).toBe(path + '/10?groupId=1&versionId=102');
  await user.click(screen.getByRole('button', { name: '뒤로가기' }));
  expect(address()).toBe(path);
  expect(await screen.findByText('새 노트')).toBeVisible();
});

it.each(['  new-code  ', '   '])(
  '비활성 시나리오도 자리를 차지하고 빈 번호에 한 번만 생성한다 (코드 "%s")',
  async (code) => {
    const user = userEvent.setup();
    open(path + '?groupId=3');
    await screen.findByText('새 노트');
    await user.click(await createButton());
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /추천.*2 \/ 3/ }));
    await user.type(dialog.getByLabelText(/이름/), '  입문 추천  ');
    await user.type(dialog.getByLabelText(/코드/), code);
    await user.click(submit());
    expect(await screen.findByLabelText('시나리오 버전')).toHaveValue('301');
    expect(writes).toEqual([
      {
        groupId: 1,
        body: { title: '입문 추천', slot: 2, ...(code.trim() ? { code: 'new-code' } : {}) },
      },
    ]);
    expect(address()).toBe(path + '/30?groupId=1&versionId=301');
    await user.click(screen.getByRole('button', { name: '뒤로가기' }));
    expect(address()).toBe(path + '?groupId=3');
  }
);

it('가득 차거나 조회에 실패한 그룹은 선택할 수 없다', async () => {
  items.push(item(12, 1, 2, '기타'));
  versions[12] = [version(121, 1)];
  server.use(
    http.get('/admin/api/v1/attribute/groups/3/scenarios', () =>
      HttpResponse.json({ code: 500, errors: [] }, { status: 500 })
    )
  );
  const user = userEvent.setup();
  open(path + '?groupId=1');
  await screen.findByText('기타');
  await user.click(await createButton());
  expect(submit()).toBeDisabled();
  await user.click(within(screen.getByRole('dialog')).getByRole('combobox'));
  expect(await screen.findByRole('option', { name: /추천.*3 \/ 3/ })).toHaveAttribute(
    'aria-disabled',
    'true'
  );
  expect(await screen.findByRole('option', { name: /노트.*조회 실패/ })).toHaveAttribute(
    'aria-disabled',
    'true'
  );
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
  open(path + '?groupId=1');
  await screen.findByText('취향 추천');
  await user.click(await createButton());
  const name = screen.getByLabelText(/이름/);
  await user.type(name, '보존할 이름');
  await user.click(submit());
  expect(await screen.findByText('이미 사용 중인 자리입니다.')).toBeVisible();
  expect(name).toHaveValue('보존할 이름');
  expect(await screen.findByText(/추천.*3 \/ 3/)).toBeVisible();
  expect(submit()).toBeDisabled();
  expect(writes).toHaveLength(1);
});

it.each([path, path + '/10?groupId=1'])('ROOT_ADMIN이 아니면 %s 접근을 차단한다', async (url) => {
  open(url, false);
  expect(await screen.findByText('대시보드')).toBeVisible();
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
  open(path + '?groupId=2');
  await screen.findByText('등록된 시나리오가 없습니다.');
  await user.click(await createButton());
  const dialog = within(screen.getByRole('dialog'));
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
  expect(await screen.findByLabelText('시나리오 버전')).toHaveValue('301');
  expect(writes[1]).toEqual({
    groupId: 2,
    body: { slot: 1, title: '새 시리즈', code: 'series-next' },
  });
  await user.click(screen.getByRole('button', { name: '뒤로가기' }));
  expect(await screen.findByRole('link', { name: '새 시리즈' })).toBeVisible();
});

it('버전 조회가 실패한 행에서 다시 시도하면 편집기로 이동하지 않고 버전을 복원한다', async () => {
  server.use(
    http.get(
      '/admin/api/v1/attribute/groups/1/scenarios/10',
      () => HttpResponse.json({ code: 500, errors: [] }, { status: 500 }),
      { once: true }
    )
  );
  const user = userEvent.setup();
  open();
  const retry = await screen.findByRole('button', { name: '다시 시도' });
  expect(screen.getByRole('row', { name: /취향 추천/ })).toHaveTextContent(
    '버전 조회에 실패했습니다.'
  );
  await user.click(retry);
  expect(await screen.findByText('v8')).toBeVisible();
  expect(address()).toBe(path);
});
