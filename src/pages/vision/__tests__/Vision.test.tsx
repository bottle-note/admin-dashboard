import { expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { wrapApiError, wrapApiResponse } from '@/test/mocks/data';
import { VisionAnalyzePage } from '../VisionAnalyze';
import { VisionAnalysisListPage } from '../VisionAnalysisList';
import { VisionRegistrationRequestListPage } from '../VisionRegistrationRequestList';

const base = '/admin/api/v1/vision';
const label = {
  bottle: true,
  labelLegible: true,
  englishName: 'Talisker 10 Year Old',
  koreanName: '탈리스커 10년',
  visibleText: 'TALISKER SINGLE MALT SCOTCH WHISKY AGED 10 YEARS',
  caskText: null,
  editionText: null,
  vintageText: null,
};
const candidates = [
  { alcoholId: 6273, korName: '탈리스커 10년', engName: 'Talisker 10 Year Old' },
  { alcoholId: 37, korName: '탈리스커 스톰', engName: 'Talisker Storm' },
];
const pageMeta = { page: 0, size: 20, totalPages: 1, totalElements: 1, hasNext: false };
const RETRY_LATER = /잠시 뒤 다시 분석해 주세요/;
const RETRY_OTHER_PHOTO = /다른 사진으로 다시 시도해 주세요/;

it('사진을 올리면 단계별 진행을 보여 준 뒤 후보를 보여주고 등록 요청을 남길 수 있다', async () => {
  const user = userEvent.setup();
  let contentType: string | null = null;
  let registrationBody: unknown;
  server.use(
    http.post(`${base}/analyses`, ({ request }) => {
      // jsdom에서는 본문 파싱이 불안정해 multipart 경계가 붙었는지만 확인한다
      contentType = request.headers.get('content-type');
      return HttpResponse.json(
        wrapApiResponse({
          analysisId: 14,
          outcome: 'CANDIDATES',
          alcohol: null,
          candidates,
          label,
          labelCacheHit: false,
          stages: [
            { stage: 'ADMISSION', outcome: 'COMPLETED', elapsedMs: 3 },
            { stage: 'PREPROCESS', outcome: 'COMPLETED', elapsedMs: 40 },
            { stage: 'LABEL_CACHE', outcome: 'MISS', elapsedMs: 2 },
            { stage: 'PHOTO_GATE', outcome: 'COMPLETED', elapsedMs: 900 },
            { stage: 'LABEL_READING', outcome: 'COMPLETED', elapsedMs: 4200 },
            { stage: 'EVIDENCE', outcome: 'COMPLETED', elapsedMs: 1 },
            { stage: 'CANDIDATE_LOOKUP', outcome: 'COMPLETED', elapsedMs: 60 },
            { stage: 'SCORING', outcome: 'COMPLETED', elapsedMs: 5 },
          ],
          elapsedMs: 5100,
        })
      );
    }),
    http.post(`${base}/registration-requests`, async ({ request }) => {
      registrationBody = await request.json();
      return HttpResponse.json(
        wrapApiResponse({
          id: 3,
          analysisId: 14,
          label,
          photoUrl: 'https://example.com/photo.jpg',
          createAt: '2026-12-18T10:00:00',
        })
      );
    })
  );

  render(<VisionAnalyzePage />);

  await user.upload(
    screen.getByLabelText('라벨 사진'),
    new File(['jpeg'], 'talisker.jpg', { type: 'image/jpeg' })
  );
  await user.click(screen.getByRole('button', { name: '분석하기' }));

  const progress = await screen.findByRole('region', { name: '분석 진행 상황' });
  const result = await screen.findByRole('region', { name: '분석 결과' }, { timeout: 3000 });
  const steps = within(progress).getAllByRole('listitem');
  expect(steps).toHaveLength(6);
  expect(within(steps[2]!).getByText('Decision LLM')).toBeInTheDocument();
  expect(within(steps[3]!).getByText('라벨 글자 읽기')).toBeInTheDocument();
  expect(within(steps[3]!).getByText('Vision LLM')).toBeInTheDocument();
  expect(within(steps[3]!).getByText('4.2초')).toBeInTheDocument();
  expect(contentType).toMatch(/^multipart\/form-data; boundary=/);
  expect(within(result).getByText('후보 있음')).toBeInTheDocument();
  expect(within(result).getByRole('link', { name: /탈리스커 스톰/ })).toHaveAttribute(
    'href',
    '/whisky/37'
  );

  await user.click(within(result).getByRole('button', { name: '등록 요청' }));

  await waitFor(() => expect(registrationBody).toEqual({ analysisId: 14 }));
  expect(await screen.findByRole('link', { name: '등록 요청 #3 보기' })).toHaveAttribute(
    'href',
    '/vision/registration-requests?open=3'
  );
});

it('이미지가 아닌 파일은 서버에 보내지 않는다', async () => {
  const user = userEvent.setup({ applyAccept: false });
  render(<VisionAnalyzePage />);

  await user.upload(
    screen.getByLabelText('라벨 사진'),
    new File(['text'], 'label.txt', { type: 'text/plain' })
  );

  expect(await screen.findByText('이미지 파일만 올릴 수 있습니다.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '분석하기' })).toBeDisabled();
});

it('사진을 고르면 바로 미리보기를 보여 준다', async () => {
  const user = userEvent.setup();
  render(<VisionAnalyzePage />);

  await user.upload(
    screen.getByLabelText('라벨 사진'),
    new File(['jpeg'], 'talisker.jpg', { type: 'image/jpeg' })
  );

  expect(screen.getByRole('img', { name: '올린 라벨 사진 미리보기' })).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: '분석하기' })).toBeEnabled();
});

it('분석 기록을 누르면 아래로 상세가 펼쳐지고 그 자리에서 삭제할 수 있다', async () => {
  const user = userEvent.setup();
  let deleted = false;
  const summary = {
    id: 14,
    outcome: 'MATCHED',
    failureStage: null,
    failureReason: null,
    label,
    alcohol: candidates[0],
    candidates,
    elapsedMs: 5100,
    createAt: '2026-12-18T10:00:00',
  };
  server.use(
    http.get(`${base}/analyses`, () =>
      HttpResponse.json(wrapApiResponse(deleted ? [] : [summary], pageMeta))
    ),
    http.get(`${base}/analyses/14`, () =>
      HttpResponse.json(
        wrapApiResponse({
          ...summary,
          photoUrl: 'https://example.com/photo.jpg',
          photoFingerprint: 'abc',
          photoBytes: 204800,
          photoWidth: 1024,
          photoHeight: 1536,
          gateChoice: 'BOTTLE',
          gateConfidence: 0.98,
          labelCacheHit: false,
          stages: [{ stage: 'LABEL_READING', outcome: 'PASSED', elapsedMs: 4200 }],
          model: 'gpt-6-luna',
          inputTokens: 1200,
          outputTokens: 80,
        })
      )
    ),
    http.delete(`${base}/analyses/14`, () => {
      deleted = true;
      return HttpResponse.json(wrapApiResponse(null));
    })
  );

  render(<VisionAnalysisListPage />);

  const toggle = await screen.findByRole('button', { name: /Talisker 10 Year Old/ });
  expect(within(toggle).getByText('확정')).toBeInTheDocument();
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await user.click(toggle);

  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(await screen.findByRole('img', { name: '분석한 라벨 사진' })).toHaveAttribute(
    'src',
    'https://example.com/photo.jpg'
  );
  expect(screen.getByText('gpt-6-luna')).toBeInTheDocument();

  // 확인창에서 Esc를 누르면 확인창만 닫고 펼친 상세는 그대로 둔다
  await user.click(screen.getByRole('button', { name: '삭제' }));
  await screen.findByRole('alertdialog');
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  expect(toggle).toHaveAttribute('aria-expanded', 'true');

  await user.click(screen.getByRole('button', { name: '삭제' }));
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: '삭제' })
  );

  expect(await screen.findByText('분석 기록이 없습니다.')).toBeInTheDocument();
  expect(deleted).toBe(true);
});

it('검색어와 결과 필터를 서버에 보내고 조건에 맞는 기록이 없으면 안내한다', async () => {
  const user = userEvent.setup();
  const requested: string[] = [];
  server.use(
    http.get(`${base}/analyses`, ({ request }) => {
      requested.push(new URL(request.url).search);
      return HttpResponse.json(wrapApiResponse([], { ...pageMeta, totalElements: 0 }));
    })
  );

  render(<VisionAnalysisListPage />);

  await user.type(screen.getByRole('searchbox', { name: '라벨 이름 검색' }), '탈리스커{Enter}');

  expect(await screen.findByText('검색 결과가 없습니다.')).toBeInTheDocument();
  expect(new URLSearchParams(requested[requested.length - 1]).get('keyword')).toBe('탈리스커');
});

it('등록 요청 목록에 라벨에서 읽은 이름을 보여준다', async () => {
  server.use(
    http.get(`${base}/registration-requests`, () =>
      HttpResponse.json(
        wrapApiResponse(
          [
            {
              id: 3,
              analysisId: 14,
              label,
              photoUrl: 'https://example.com/photo.jpg',
              createAt: '2026-12-18T10:00:00',
            },
          ],
          pageMeta
        )
      )
    )
  );

  render(<VisionRegistrationRequestListPage />);

  const toggle = await screen.findByRole('button', { name: /Talisker 10 Year Old/ });
  expect(within(toggle).getByText('탈리스커 10년')).toBeInTheDocument();
});

it('등록 요청을 누르면 아래로 사진과 위스키 추가 버튼이 펼쳐진다', async () => {
  const user = userEvent.setup();
  const request = {
    id: 3,
    analysisId: 14,
    label,
    photoUrl: 'https://example.com/photo.jpg',
    createAt: '2026-12-18T10:00:00',
  };
  server.use(
    http.get(`${base}/registration-requests`, () =>
      HttpResponse.json(wrapApiResponse([request], pageMeta))
    ),
    http.get(`${base}/registration-requests/3`, () => HttpResponse.json(wrapApiResponse(request)))
  );

  render(<VisionRegistrationRequestListPage />);
  await user.click(await screen.findByRole('button', { name: /Talisker 10 Year Old/ }));

  expect(await screen.findByRole('img', { name: '등록을 요청한 라벨 사진' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '위스키 추가' })).toHaveAttribute('href', '/whisky/new');
});

it('판독 캐시를 쓴 분석은 술병 확인과 라벨 읽기를 건너뛴 것으로 보여 준다', async () => {
  const user = userEvent.setup();
  server.use(
    http.post(`${base}/analyses`, () =>
      HttpResponse.json(
        wrapApiResponse({
          analysisId: 15,
          outcome: 'MATCHED',
          alcohol: candidates[0],
          candidates: [],
          label,
          labelCacheHit: true,
          stages: [
            { stage: 'PREPROCESS', outcome: 'COMPLETED', elapsedMs: 30 },
            { stage: 'LABEL_CACHE', outcome: 'HIT', elapsedMs: 2 },
            { stage: 'CANDIDATE_LOOKUP', outcome: 'COMPLETED', elapsedMs: 40 },
          ],
          elapsedMs: 80,
        })
      )
    )
  );

  render(<VisionAnalyzePage />);
  await user.upload(
    screen.getByLabelText('라벨 사진'),
    new File(['jpeg'], 'talisker.jpg', { type: 'image/jpeg' })
  );
  await user.click(screen.getByRole('button', { name: '분석하기' }));

  await screen.findByRole('region', { name: '분석 결과' }, { timeout: 3000 });
  const steps = within(screen.getByRole('region', { name: '분석 진행 상황' })).getAllByRole(
    'listitem'
  );
  expect(within(steps[1]!).getByText(/예전 결과 사용/)).toBeInTheDocument();
  expect(within(steps[2]!).getByText('건너뜀')).toBeInTheDocument();
  expect(within(steps[3]!).getByText('건너뜀')).toBeInTheDocument();
});

it('분석이 끝난 뒤 LLM 단계를 누르면 보낸 요청과 받은 응답을 모달로 보여 준다', async () => {
  const user = userEvent.setup();
  server.use(
    http.post(`${base}/analyses`, () =>
      HttpResponse.json(
        wrapApiResponse({
          analysisId: 21,
          outcome: 'CANDIDATES',
          alcohol: null,
          candidates,
          label,
          labelCacheHit: false,
          stages: [
            { stage: 'PHOTO_GATE', outcome: 'COMPLETED', elapsedMs: 480 },
            { stage: 'LABEL_READING', outcome: 'COMPLETED', elapsedMs: 1700 },
            { stage: 'CANDIDATE_LOOKUP', outcome: 'COMPLETED', elapsedMs: 40 },
          ],
          elapsedMs: 2300,
        })
      )
    ),
    http.get(`${base}/analyses/21/llm-calls`, () =>
      HttpResponse.json(
        wrapApiResponse([
          {
            stage: 'PHOTO_GATE',
            model: 'gpt-6-luna',
            promptVersion: '101ee4ac809d7a8f',
            instructions:
              '사진 속 주류 병에서 제품 검색에 사용할 라벨 단서를 읽을 수 있는지 판정합니다.',
            options: { READY: 'READY', NO_BOTTLE: 'NO_BOTTLE' },
            choice: 'READY',
            probabilities: { READY: 0.99, NO_BOTTLE: 0.01 },
            confidence: 0.99,
            output: null,
            failure: null,
            inputTokens: 900,
            outputTokens: 4,
            elapsedMs: 480,
          },
          {
            stage: 'LABEL_READING',
            model: 'gpt-6-luna',
            promptVersion: '1f86b23bf9c66204',
            instructions: '사진 속 주류 병의 라벨을 판독합니다.',
            options: null,
            choice: null,
            probabilities: null,
            confidence: null,
            output: '{"englishName":"Talisker 10 Year Old"}',
            failure: null,
            inputTokens: 1100,
            outputTokens: 80,
            elapsedMs: 1700,
          },
        ])
      )
    )
  );

  render(<VisionAnalyzePage />);
  await user.upload(
    screen.getByLabelText('라벨 사진'),
    new File(['jpeg'], 'talisker.jpg', { type: 'image/jpeg' })
  );
  await user.click(screen.getByRole('button', { name: '분석하기' }));
  await screen.findByRole('region', { name: '분석 결과' }, { timeout: 3000 });

  await user.click(screen.getByRole('button', { name: '라벨 글자 읽기 요청과 응답 보기' }));
  const dialog = await screen.findByRole('dialog');
  expect(
    await within(dialog).findByText(/"englishName": "Talisker 10 Year Old"/)
  ).toBeInTheDocument();

  await user.click(within(dialog).getByRole('tab', { name: '요청' }));
  expect(within(dialog).getByText('사진 속 주류 병의 라벨을 판독합니다.')).toBeInTheDocument();

  await user.keyboard('{ArrowLeft}');
  expect(within(dialog).getByRole('tab', { name: '응답' })).toHaveAttribute(
    'aria-selected',
    'true'
  );
  expect(within(dialog).getByRole('tab', { name: '응답' })).toHaveFocus();

  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByRole('button', { name: '라벨 글자 읽기 요청과 응답 보기' })).toHaveFocus();
});

it('분석 요청이 서버에 닿지 못하면 특정 단계를 실패로 표시하지 않고 안내한다', async () => {
  const user = userEvent.setup();
  server.use(http.post(`${base}/analyses`, () => HttpResponse.error()));

  render(<VisionAnalyzePage />);
  await user.upload(
    screen.getByLabelText('라벨 사진'),
    new File(['jpeg'], 'talisker.jpg', { type: 'image/jpeg' })
  );
  await user.click(screen.getByRole('button', { name: '분석하기' }));

  const progress = await screen.findByRole('region', { name: '분석 진행 상황' });
  expect(await within(progress).findByText('네트워크 연결을 확인해주세요.')).toBeInTheDocument();
  expect(within(progress).getByText(/어느 단계에서 멈췄는지 알 수 없습니다/)).toBeInTheDocument();
  expect(within(progress).getByText(RETRY_LATER)).toBeInTheDocument();
  // 기다리는 동안의 단계 이동 시간이 지나도 완료나 실패로 바뀌지 않는다
  await new Promise((resolve) => setTimeout(resolve, 1300));
  expect(within(progress).queryByText('실패', { exact: false, selector: 'li *' })).toBeNull();
  expect(screen.queryByRole('region', { name: '분석 결과' })).not.toBeInTheDocument();
});

it.each([
  {
    name: '서버가 사진 크기를 거절하면',
    response: () =>
      HttpResponse.json(wrapApiError(413, 'PHOTO_TOO_LARGE', '사진은 4MB 이하여야 합니다.'), {
        status: 413,
      }),
    message: '사진은 4MB 이하여야 합니다.',
    retryLater: false,
  },
  {
    name: 'nginx가 HTML로 413을 돌려주면',
    response: () =>
      HttpResponse.html('<html><body><h1>413 Request Entity Too Large</h1></body></html>', {
        status: 413,
      }),
    message: '보낸 파일이 너무 큽니다.',
    retryLater: false,
  },
  {
    name: '서버가 사진을 읽지 못하면',
    response: () =>
      HttpResponse.json(wrapApiError(422, 'PHOTO_DECODE_FAILED', '사진을 읽을 수 없습니다.'), {
        status: 422,
      }),
    message: '사진을 읽을 수 없습니다.',
    retryLater: false,
  },
  {
    name: '분석 호출 한도를 넘으면',
    response: () =>
      HttpResponse.json(
        wrapApiError(429, 'ANALYSIS_CALL_LIMIT_EXCEEDED', '관리자별 분석 호출 한도를 넘었습니다.'),
        { status: 429 }
      ),
    message: '관리자별 분석 호출 한도를 넘었습니다.',
    retryLater: true,
  },
  {
    name: '사진 저장소가 잠시 응답하지 않으면',
    response: () =>
      HttpResponse.json(
        wrapApiError(503, 'PHOTO_STORAGE_FAILED', '분석 사진을 저장하지 못했습니다.'),
        { status: 503 }
      ),
    message: '분석 사진을 저장하지 못했습니다.',
    retryLater: true,
  },
  {
    name: '게이트웨이가 text로 504를 돌려주면',
    response: () => HttpResponse.text('upstream request timeout', { status: 504 }),
    message: '서버 응답 시간이 초과되었습니다.',
    retryLater: true,
  },
])(
  '$name 진행 표시에 실패 이유와 다시 시도할 방법을 보여 준다',
  async ({ response, message, retryLater }) => {
    const user = userEvent.setup();
    server.use(http.post(`${base}/analyses`, response));

    render(<VisionAnalyzePage />);
    await user.upload(
      screen.getByLabelText('라벨 사진'),
      new File(['jpeg'], 'talisker.jpg', { type: 'image/jpeg' })
    );
    await user.click(screen.getByRole('button', { name: '분석하기' }));

    const progress = await screen.findByRole('region', { name: '분석 진행 상황' });
    expect(await within(progress).findByText(message)).toBeInTheDocument();
    expect(
      within(progress).getByText(retryLater ? RETRY_LATER : RETRY_OTHER_PHOTO)
    ).toBeInTheDocument();
    expect(within(progress).queryByText(retryLater ? RETRY_OTHER_PHOTO : RETRY_LATER)).toBeNull();
  }
);
