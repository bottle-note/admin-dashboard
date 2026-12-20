import { z } from 'zod';

export const scenarioCode = z
  .string()
  .trim()
  .min(1, '코드를 입력하세요.')
  .max(64, '코드는 64자 이하로 입력하세요.')
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, '영문 소문자, 숫자, 하이픈(-)만 사용할 수 있습니다.');

export const scenarioCreateSchema = z.object({
  groupId: z.string().min(1, '그룹을 선택하세요.'),
  title: z.string().trim().min(1, '이름을 입력하세요.').max(100, '이름은 100자 이하로 입력하세요.'),
  code: z
    .string()
    .trim()
    .pipe(z.union([z.literal(''), scenarioCode])),
});
