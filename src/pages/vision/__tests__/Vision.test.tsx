import { expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { render } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { wrapApiResponse } from '@/test/mocks/data';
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

it('사진을 올리면 후보를 보여주고 등록 요청을 남길 수 있다', async () => {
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
          stages: [{ stage: 'LABEL_READING', outcome: 'PASSED', elapsedMs: 4200 }],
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

  const result = await screen.findByRole('region', { name: '분석 결과' });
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

it('지원하지 않는 형식의 사진은 서버에 보내지 않는다', async () => {
  const user = userEvent.setup({ applyAccept: false });
  render(<VisionAnalyzePage />);

  await user.upload(
    screen.getByLabelText('라벨 사진'),
    new File(['png'], 'label.png', { type: 'image/png' })
  );

  expect(screen.getByText('JPEG 또는 HEIC 사진만 올릴 수 있습니다.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '분석하기' })).toBeDisabled();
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
