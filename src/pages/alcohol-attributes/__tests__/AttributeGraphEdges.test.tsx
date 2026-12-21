import { useState, type ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { GraphData } from '@antv/g6';
import { render } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { AttributeRelationshipGraph } from '../variants/a/AttributeRelationshipGraph';
import { displayValue, type Attribute } from '../variants/a/attribute-model';
import { initialAttributes, alcohols } from './fixtures';

// Inspect the actual canvas input without requiring a browser or a rendering engine.
const canvas = vi.hoisted(() => ({ data: null as GraphData | null }));
vi.mock('../variants/a/RelationshipCanvas', async () => {
  const { RelationshipCanvas: Canvas } = await import('@/test/mocks/relationship-canvas');
  return {
    RelationshipCanvas: (props: {
      data: GraphData;
      selectedId?: string | null;
      onSelect: (id: string | null) => void;
    }) => {
      canvas.data = props.data;
      return <Canvas {...props} />;
    },
  };
});

const base = '/admin/api/v1/alcohols/attributes';
const wrap = (data: unknown, page = 0, hasNext = false) => ({
  success: true,
  data,
  meta: {
    page,
    size: 20,
    totalElements: hasNext || page > 0 ? 2 : Array.isArray(data) ? data.length : 0,
    totalPages: hasNext || page > 0 ? 2 : 1,
    hasNext,
  },
});
let attributes: Attribute[];
let mappings: { id: number; alcoholId: number; attributeId: number; value: string }[];

beforeEach(() => {
  attributes = structuredClone(initialAttributes.slice(0, 3));
  mappings = [
    { id: 1, alcoholId: alcohols[0]!.id, attributeId: 101, value: 'smoky' },
    { id: 2, alcoholId: alcohols[1]!.id, attributeId: 101, value: 'smoky' },
    { id: 3, alcoholId: alcohols[1]!.id, attributeId: 103, value: 'smoky' },
  ];
  canvas.data = null;
  server.use(
    http.get(base, ({ request }) => {
      const keyword = new URL(request.url).searchParams.get('keyword') ?? '';
      return HttpResponse.json(wrap(attributes.filter((a) => a.displayName.includes(keyword))));
    }),
    http.get(`${base}/summary`, ({ request }) => {
      const ids = new URL(request.url).searchParams.getAll('alcoholIds').map(Number);
      const selected = mappings.filter((m) => ids.includes(m.alcoholId));
      return HttpResponse.json(
        wrap(
          attributes.map((attribute) => ({
            attribute,
            mappings: selected.filter((m) => m.attributeId === attribute.id),
            alcoholIds: selected
              .filter((m) => m.attributeId === attribute.id)
              .map((m) => m.alcoholId),
            mappingIds: selected.filter((m) => m.attributeId === attribute.id).map((m) => m.id),
            registeredCount: selected.filter((m) => m.attributeId === attribute.id).length,
            selectedCount: ids.length,
          }))
        )
      );
    }),
    http.get(`${base}/alcohols`, () =>
      HttpResponse.json(
        wrap(
          alcohols.slice(0, 2).map((a) => ({
            alcoholId: a.id,
            korName: a.name,
            engName: a.english,
            korCategory: a.category,
            imageUrl: null,
            attributes: mappings
              .filter((m) => m.alcoholId === a.id)
              .map((m) => ({
                mappingId: m.id,
                value: m.value,
                attribute: attributes.find((t) => t.id === m.attributeId)!,
              })),
          }))
        )
      )
    ),
    http.get('/admin/api/v1/alcohols/lookup', ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page') ?? 0);
      const a = alcohols[page]!;
      return HttpResponse.json(
        wrap(
          [{ alcoholId: a.id, korName: a.name, engName: a.english, imageUrl: null }],
          page,
          page === 0
        )
      );
    })
  );
});

describe('속성 값 표시', () => {
  it('숫자 표시에서 18자리 정수와 소수 여섯 자리를 보존한다', () => {
    expect(displayValue({ ...initialAttributes[0]!, datatype: 'INT' }, '9007199254740993')).toBe(
      '9,007,199,254,740,993'
    );
    expect(displayValue({ ...initialAttributes[0]!, datatype: 'DOUBLE' }, '1.123456')).toBe(
      '1.123456'
    );
  });
});

type GraphProps = ComponentProps<typeof AttributeRelationshipGraph>;
function GraphView({
  onFilterChange,
  ...props
}: Omit<GraphProps, 'serverFilter'> & {
  onFilterChange?: (filters: { keyword: string; key: string; value: string }) => void;
}) {
  const [filters, setFilters] = useState({ keyword: '', key: '', value: '' });
  return (
    <AttributeRelationshipGraph
      {...props}
      serverFilter={{
        ...filters,
        loading: false,
        total: props.alcohols.length,
        onChange: (next) => {
          setFilters(next);
          onFilterChange?.({ keyword: next.keyword, key: next.key, value: next.value });
        },
      }}
    />
  );
}

describe('그래프 관계 데이터', () => {
  const graphAlcohols = () => alcohols.slice(0, 2);
  const nodeIds = () => canvas.data?.nodes?.map((node) => node.id);

  it('미연결 속성 노드는 제외하고 모든 간선의 양 끝을 제공한다', () => {
    render(<GraphView attributes={attributes} alcohols={graphAlcohols()} mappings={mappings} />);
    expect(canvas.data?.nodes?.some((n) => n.style?.labelText?.toString().includes('스모키'))).toBe(
      false
    );
    expect(canvas.data?.edges).toHaveLength(3);
    for (const edge of canvas.data?.edges ?? []) {
      expect(nodeIds()).toContain(edge.source);
      expect(nodeIds()).toContain(edge.target);
    }
  });

  it('위스키 상세에서 속성을 따라가면 그 속성에 연결된 다른 위스키도 그래프에 표시한다', async () => {
    const user = userEvent.setup();
    render(<GraphView attributes={attributes} alcohols={graphAlcohols()} mappings={mappings} />);
    await user.click(screen.getByRole('button', { name: `위스키: ${alcohols[0]!.name}` }));
    const details = within(screen.getByRole('complementary', { name: '그래프 상세' }));
    await user.click(details.getByRole('button', { name: '선물용' }));
    expect(details.getByRole('button', { name: alcohols[1]!.name })).toBeInTheDocument();
    expect(nodeIds()).toContain(`alcohol-${alcohols[1]!.id}`);
  });

  it('중심 위스키의 마지막 연결이 사라지면 남아 있는 관계를 계속 표시한다', () => {
    const { rerender } = render(
      <GraphView attributes={attributes} alcohols={graphAlcohols()} mappings={mappings} />
    );
    const remaining = mappings.filter((m) => m.alcoholId !== alcohols[0]!.id);
    rerender(<GraphView attributes={attributes} alcohols={graphAlcohols()} mappings={remaining} />);
    expect(screen.queryByText('표시할 연결이 없습니다.')).not.toBeInTheDocument();
    expect(nodeIds()).toContain(`alcohol-${alcohols[1]!.id}`);
  });
});

describe('값 기준 그래프와 서버 검색 조건', () => {
  it('같은 속성과 값만 공유하고 노드 선택으로 표시 범위를 바꾸지 않는다', async () => {
    const user = userEvent.setup();
    const price = { ...initialAttributes[2]!, displayName: '병 참고 가격' };
    render(
      <GraphView
        attributes={[price, { ...price, id: 104, displayName: '잔 가격' }]}
        alcohols={alcohols.slice(0, 3)}
        mappings={[
          { id: 1, alcoholId: alcohols[0]!.id, attributeId: price.id, value: '33000' },
          { id: 2, alcoholId: alcohols[1]!.id, attributeId: price.id, value: '33000' },
          { id: 3, alcoholId: alcohols[2]!.id, attributeId: price.id, value: '55000' },
          { id: 4, alcoholId: alcohols[2]!.id, attributeId: 104, value: '33000' },
        ]}
      />
    );
    expect(screen.queryByRole('combobox', { name: '중심 위스키' })).not.toBeInTheDocument();
    const edges = canvas.data!.edges!;
    expect(edges[0]!.target).toBe(edges[1]!.target);
    expect(edges[0]!.target).not.toBe(edges[2]!.target);
    expect(edges[0]!.target).not.toBe(edges[3]!.target);
    expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: '속성: 병 참고 가격 · 33,000 원' }));
    const panel = within(screen.getByRole('complementary', { name: '그래프 상세' }));
    expect(panel.getByRole('button', { name: alcohols[0]!.name })).toBeInTheDocument();
    expect(panel.queryByRole('button', { name: alcohols[2]!.name })).not.toBeInTheDocument();
    expect(canvas.data!.edges).toHaveLength(4);
    expect(screen.getByRole('button', { name: '속성: 병 참고 가격 · 33,000 원' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await user.click(screen.getByRole('button', { name: '속성: 병 참고 가격 · 55,000 원' }));
    expect(screen.getByRole('button', { name: '속성: 병 참고 가격 · 33,000 원' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('button', { name: '속성: 병 참고 가격 · 55,000 원' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('검색 조건을 상위로 전달하고 서버 응답에 로컬 이름 검색을 중복 적용하지 않는다', async () => {
    const user = userEvent.setup();
    const onFilterChange = vi.fn();
    const page = Array.from({ length: 100 }, (_, i) => ({
      ...alcohols[0]!,
      id: i + 1,
      name: `제품 ${i + 1}`,
    }));
    render(
      <GraphView
        attributes={[initialAttributes[0]!]}
        alcohols={page}
        mappings={page.map((a) => ({
          id: a.id,
          alcoholId: a.id,
          attributeId: 101,
          value: String(a.id),
        }))}
        onFilterChange={onFilterChange}
      />
    );
    await user.type(screen.getByRole('textbox', { name: '그래프 검색' }), '서버 검색');
    expect(onFilterChange).toHaveBeenLastCalledWith({ keyword: '서버 검색', key: '', value: '' });
    expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(25);
    expect(canvas.data!.edges).toHaveLength(25);
    await user.clear(screen.getByRole('textbox', { name: '그래프 검색' }));
    expect(onFilterChange).toHaveBeenLastCalledWith({ keyword: '', key: '', value: '' });
    expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(25);
    for (const edge of canvas.data!.edges!) {
      expect(canvas.data!.nodes!.some((n) => n.id === edge.source)).toBe(true);
      expect(canvas.data!.nodes!.some((n) => n.id === edge.target)).toBe(true);
    }
  });
});

it('간선을 800개로 제한하고 서버 검색 결과와 미연결 위스키를 표시한다', async () => {
  const definitions = Array.from({ length: 10 }, (_, i) => ({
    ...initialAttributes[0]!,
    id: i + 1,
    displayName: `속성 ${i + 1}`,
    key: `attribute_${i + 1}`,
  }));
  const products = Array.from({ length: 100 }, (_, i) => ({ ...alcohols[0]!, id: i + 1 }));
  const links = products.flatMap((a) =>
    definitions.map((d) => ({
      id: a.id * 10 + d.id,
      alcoholId: a.id,
      attributeId: d.id,
      value: 'same',
    }))
  );
  const { rerender } = render(
    <GraphView attributes={definitions} alcohols={products} mappings={links} />
  );
  for (let i = 0; i < 3; i++)
    await userEvent.click(screen.getByRole('button', { name: '25개 더 보기' }));
  expect(canvas.data!.edges).toHaveLength(800);
  expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(100);
  expect(new Set(canvas.data!.edges!.map((edge) => edge.source)).size).toBe(100);
  rerender(
    <GraphView
      attributes={definitions}
      alcohols={products.slice(0, 10)}
      mappings={links.filter((link) => link.alcoholId <= 10)}
    />
  );
  expect(canvas.data!.edges).toHaveLength(100);
  expect(canvas.data!.nodes!.filter((n) => n.type === 'rect')).toHaveLength(10);
  rerender(<GraphView attributes={definitions} alcohols={products.slice(0, 2)} mappings={[]} />);
  expect(canvas.data!.edges).toHaveLength(0);
  expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(2);
  expect(screen.queryByText('표시할 연결이 없습니다.')).not.toBeInTheDocument();
});

it('25개씩 기존 노드를 유지하며 최대 100개까지 열고 검색 결과 변경 시 초기화한다', async () => {
  const products = Array.from({ length: 337 }, (_, i) => ({ ...alcohols[0]!, id: i + 1 }));
  const definition = initialAttributes[0]!;
  const links = products.map((a) => ({
    id: a.id,
    alcoholId: a.id,
    attributeId: definition.id,
    value: 'same',
  }));
  const { rerender } = render(
    <GraphView attributes={[definition]} alcohols={products} mappings={links} />
  );
  for (const count of [25, 50, 75]) {
    const before = canvas.data!.nodes!.map((node) => node.id);
    expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(count);
    await userEvent.click(screen.getByRole('button', { name: '25개 더 보기' }));
    expect(canvas.data!.nodes!.map((node) => node.id)).toEqual(expect.arrayContaining(before));
  }
  expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(100);
  expect(canvas.data!.edges).toHaveLength(100);
  expect(screen.queryByRole('button', { name: '25개 더 보기' })).not.toBeInTheDocument();
  expect(screen.getByText('전체 결과 337개')).toBeInTheDocument();
  expect(screen.getByText(/샘플 표시/)).toBeInTheDocument();
  rerender(
    <GraphView
      attributes={[definition]}
      alcohols={products.slice(0, 4)}
      mappings={links.slice(0, 4)}
    />
  );
  expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(4);
  expect(canvas.data!.edges).toHaveLength(4);
  expect(screen.getByText(/모든 결과 표시/)).toBeInTheDocument();
  rerender(
    <GraphView
      attributes={[definition]}
      alcohols={products.slice(0, 60)}
      mappings={links.slice(0, 60)}
    />
  );
  expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(25);
  await userEvent.click(screen.getByRole('button', { name: '25개 더 보기' }));
  await userEvent.click(screen.getByRole('button', { name: '10개 더 보기' }));
  expect(canvas.data!.nodes!.filter((n) => n.type === 'image')).toHaveLength(60);
  expect(screen.getByText(/모든 결과 표시/)).toBeInTheDocument();
});
