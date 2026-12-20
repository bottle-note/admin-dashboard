import { beforeEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { wrapApiResponse, wrapApiError } from '@/test/mocks/data';
import { AttributeListPage } from '../AttributeList';

const groupsPath = '/admin/api/v1/alcohols/attribute-groups';
const attributesPath = '/admin/api/v1/alcohols/attributes';
type Group = { id: number; name: string; description: string | null; displayOrder: number };
let groups: Group[] = [];
let calls: { method: string; id?: number; body?: unknown }[] = [];

const attribute = (id: number, groupId: number | null) => ({
  id,
  key: `attr_${id}`,
  displayName: `속성 ${id}`,
  type: 'KEYWORD',
  datatype: 'STRING',
  unit: null,
  description: null,
  groupId,
});

beforeEach(() => {
  Element.prototype.hasPointerCapture = () => false;
  groups = [
    { id: 1, name: '바텐더 추천', description: '추천 화면용', displayOrder: 0 },
    { id: 2, name: '시리즈', description: null, displayOrder: 1 },
  ];
  calls = [];
  server.use(
    http.get(groupsPath, () => HttpResponse.json(wrapApiResponse(groups))),
    http.post(groupsPath, async ({ request }) => {
      const body = (await request.json()) as Omit<Group, 'id'>;
      calls.push({ method: 'POST', body });
      const group = { ...body, id: 3 };
      groups = [...groups, group];
      return HttpResponse.json(wrapApiResponse(group));
    }),
    http.put(`${groupsPath}/:id`, async ({ request, params }) => {
      const body = (await request.json()) as Omit<Group, 'id'>;
      calls.push({ method: 'PUT', id: Number(params.id), body });
      groups = groups.map((item) =>
        item.id === Number(params.id) ? { ...body, id: item.id } : item
      );
      return HttpResponse.json(wrapApiResponse({ ...body, id: Number(params.id) }));
    }),
    http.delete(`${groupsPath}/:id`, ({ params }) => {
      calls.push({ method: 'DELETE', id: Number(params.id) });
      if (Number(params.id) === 1)
        return HttpResponse.json(
          wrapApiError(409, 'GROUP_NOT_EMPTY', '속성이 남아 있는 그룹입니다.'),
          { status: 409 }
        );
      groups = groups.filter((item) => item.id !== Number(params.id));
      return HttpResponse.json(wrapApiResponse({ targetId: Number(params.id) }));
    }),
    http.get(`${attributesPath}/enums`, () =>
      HttpResponse.json(wrapApiResponse({ types: [], datatypes: [], providers: [], operators: [] }))
    ),
    http.get(attributesPath, () =>
      HttpResponse.json(
        wrapApiResponse([attribute(11, 1), attribute(12, 1), attribute(13, null)], {
          page: 0,
          size: 100,
          hasNext: false,
          totalElements: 3,
          totalPages: 1,
        })
      )
    )
  );
});

const groupButton = (name: RegExp) => screen.findByRole('button', { name });

describe('속성 탭 · 그룹 패널', () => {
  it('그룹마다 속성 수를 보여주고, 미분류를 고르면 그룹 없는 속성만 남긴다', async () => {
    const user = userEvent.setup();
    render(<AttributeListPage />);

    expect(await groupButton(/^전체 ?3$/)).toHaveAttribute('aria-current', 'true');
    expect(await groupButton(/^바텐더 추천 ?2$/)).toBeInTheDocument();
    expect(await groupButton(/^시리즈 ?0$/)).toBeInTheDocument();
    await screen.findByRole('cell', { name: '속성 11' });

    await user.click(await groupButton(/^미분류 ?1$/));
    await waitFor(() =>
      expect(screen.queryByRole('cell', { name: '속성 11' })).not.toBeInTheDocument()
    );
    expect(screen.getByRole('cell', { name: '속성 13' })).toBeInTheDocument();
  });

  it('그룹 추가 Dialog로 만들고, 수정 버튼으로 이름을 바꾼다', async () => {
    const user = userEvent.setup();
    render(<AttributeListPage />);
    await groupButton(/^바텐더 추천 ?2$/);

    await user.click(screen.getByRole('button', { name: '그룹 추가' }));
    let dialog = await screen.findByRole('dialog', { name: '그룹 추가' });
    await user.type(within(dialog).getByRole('textbox', { name: /^이름/ }), '바텐더 노트');
    await user.clear(within(dialog).getByRole('spinbutton', { name: '표시 순서' }));
    await user.type(within(dialog).getByRole('spinbutton', { name: '표시 순서' }), '2');
    await user.click(within(dialog).getByRole('button', { name: '저장' }));
    await waitFor(() =>
      expect(calls[0]).toEqual({
        method: 'POST',
        body: { name: '바텐더 노트', description: null, displayOrder: 2 },
      })
    );
    expect(await groupButton(/^바텐더 노트 ?0$/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '시리즈 수정' }));
    dialog = await screen.findByRole('dialog', { name: '그룹 수정' });
    const name = within(dialog).getByRole('textbox', { name: /^이름/ });
    expect(name).toHaveValue('시리즈');
    await user.clear(name);
    await user.type(name, '시리즈 묶음');
    await user.click(within(dialog).getByRole('button', { name: '저장' }));
    await waitFor(() =>
      expect(calls[1]).toEqual({
        method: 'PUT',
        id: 2,
        body: { name: '시리즈 묶음', description: null, displayOrder: 1 },
      })
    );
  });

  it('속성이 남아 있는 그룹은 삭제에 실패한 이유를 보여주고 남겨 둔다', async () => {
    const user = userEvent.setup();
    render(<AttributeListPage />);
    await user.click(await screen.findByRole('button', { name: '바텐더 추천 수정' }));

    const dialog = await screen.findByRole('dialog', { name: '그룹 수정' });
    await user.click(within(dialog).getByRole('button', { name: '삭제' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제' })
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      '속성이 남아 있는 그룹입니다.'
    );
    expect(calls).toEqual([{ method: 'DELETE', id: 1 }]);
    expect(
      screen.getByRole('button', { name: /^바텐더 추천 ?2$/, hidden: true })
    ).toBeInTheDocument();
  });
});
