import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { wrapApiError } from '@/test/mocks/data';
import { isApiError, normalizeError } from '../api-error';

const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;

function rejected(status: number, data: unknown, contentType: string) {
  return new AxiosError(
    `Request failed with status code ${status}`,
    status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
    config,
    undefined,
    { status, statusText: '', config, headers: { 'content-type': contentType }, data }
  );
}

function normalized(error: AxiosError) {
  const result = normalizeError(error);
  if (!isApiError(result)) throw new Error(`ApiError로 정규화되지 않았습니다: ${result.message}`);
  return { code: result.code, primaryCode: result.primaryCode, message: result.message };
}

describe('JSON이 아닌 오류 응답', () => {
  it('nginx가 HTML로 돌려준 413은 보낸 파일이 너무 크다고 알린다', () => {
    const html =
      '<html><head><title>413 Request Entity Too Large</title></head><body><center><h1>413 Request Entity Too Large</h1></center><hr><center>nginx</center></body></html>';

    expect(normalized(rejected(413, html, 'text/html'))).toEqual({
      code: 413,
      primaryCode: 'PAYLOAD_TOO_LARGE',
      message: '보낸 파일이 너무 큽니다.',
    });
  });

  it('게이트웨이가 text로 돌려준 504는 서버 응답 시간 초과로 알린다', () => {
    expect(normalized(rejected(504, 'upstream request timeout', 'text/plain'))).toEqual({
      code: 504,
      primaryCode: 'GATEWAY_TIMEOUT',
      message: '서버 응답 시간이 초과되었습니다.',
    });
  });

  it.each([
    [429, 'TOO_MANY_REQUESTS', '요청이 너무 많습니다.'],
    [502, 'BAD_GATEWAY', '서버에서 올바른 응답을 받지 못했습니다.'],
    [503, 'SERVICE_UNAVAILABLE', '서버를 일시적으로 사용할 수 없습니다.'],
  ])('%i 응답은 %s 코드와 상태에 맞는 문구로 바꾼다', (status, primaryCode, message) => {
    expect(normalized(rejected(status, 'upstream connect error', 'text/plain'))).toEqual({
      code: status,
      primaryCode,
      message,
    });
  });
});

describe('서버 JSON 오류 응답', () => {
  it('상태가 413이어도 서버가 보낸 오류 코드와 문구를 그대로 쓴다', () => {
    const body = wrapApiError(413, 'PHOTO_TOO_LARGE', '사진은 4MB 이하여야 합니다.');

    expect(normalized(rejected(413, body, 'application/json'))).toEqual({
      code: 413,
      primaryCode: 'PHOTO_TOO_LARGE',
      message: '사진은 4MB 이하여야 합니다.',
    });
  });
});
