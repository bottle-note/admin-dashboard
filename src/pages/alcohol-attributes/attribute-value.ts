/**
 * 위스키 한 개의 속성 값 폼과 저장 요청을 만드는 규칙
 * - 폼 값은 속성마다 문자열 배열이다(하나만 받는 속성은 길이 0~1)
 * - 저장할 때 원래 연결과 비교해 추가·수정·해제로 나눈다
 */

import type {
  AlcoholAttribute,
  AttributeMapping,
  AttributeMappingRequest,
} from '@/types/api/alcohol-attribute.api';

import { valueError } from './variants/a/attribute-model';
import { inputFormatLabel } from './variants/a/string-input-rules';

/** 그룹이 없는 속성을 고르는 URL 값(groupId=none) */
export const UNGROUPED = 'none';

/** 관계 탭(관계 그래프) 주소. 조건은 그래프가 읽는 속성 key 기준 EQ 조건이다 */
export function relationsPath(groupId: number, conditions: { key: string; value: string }[] = []) {
  const params = new URLSearchParams({ graphgroupIds: String(groupId) });
  if (conditions.length)
    params.set(
      'graphconditions',
      JSON.stringify(conditions.map(({ key, value }) => ({ key, operator: 'EQ', value })))
    );
  return `/attributes/relations?${params}`;
}

export type AttributeValueForm = Record<string, string[]>;

export const fieldName = (attributeId: number) => `a${attributeId}`;

export const isMultiple = (attribute: AlcoholAttribute) =>
  Boolean(attribute.allowMultipleValues) && attribute.datatype !== 'BOOLEAN';

/** 백엔드가 숫자를 정규화하므로(1.50 → 1.5) 비교도 같은 기준으로 한다. */
export function normalizeValue(attribute: AlcoholAttribute, raw: string) {
  const value = raw.trim();
  if (
    (attribute.datatype === 'INT' || attribute.datatype === 'DOUBLE') &&
    /^-?\d+\.\d+$/.test(value)
  ) {
    return value.replace(/0+$/, '').replace(/\.$/, '');
  }
  return value;
}

export function formatAttributeValue(attribute: AlcoholAttribute, raw: string) {
  const value =
    attribute.datatype === 'BOOLEAN'
      ? raw === 'true'
        ? '예'
        : '아니오'
      : attribute.datatype === 'STRING'
        ? raw
        : raw.replace(/^(-?\d+)/, (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  return attribute.unit ? `${value} ${attribute.unit}` : value;
}

export function uniqueValues(attribute: AlcoholAttribute, values: string[]) {
  return [...new Set(values.map((value) => normalizeValue(attribute, value)).filter(Boolean))];
}

export function attributeValueError(attribute: AlcoholAttribute, raw: string) {
  const value = raw.trim();
  const message = valueError(attribute.datatype, value);
  if (message) return message;
  if (attribute.datatype !== 'STRING') return undefined;
  if (attribute.allowedValues?.length) {
    return attribute.allowedValues.includes(value) ? undefined : '값 목록에서 선택하세요.';
  }
  if (!attribute.pattern) return undefined;
  let pattern: RegExp;
  try {
    pattern = new RegExp(`^(?:${attribute.pattern})$`);
  } catch {
    // 브라우저에서 해석할 수 없는 형식은 백엔드 검증에 맡긴다.
    return undefined;
  }
  return pattern.test(value)
    ? undefined
    : `입력 형식(${inputFormatLabel(attribute.pattern)})에 맞지 않습니다.`;
}

export function toFormValues(attributes: AlcoholAttribute[], mappings: AttributeMapping[]) {
  return Object.fromEntries(
    attributes.map((attribute) => [
      fieldName(attribute.id),
      mappings.filter((item) => item.attributeId === attribute.id).map((item) => item.value),
    ])
  ) as AttributeValueForm;
}

/** 원래 있던 값은 정의가 바뀌었어도 그대로 두고, 새로 넣은 값만 검사한다. */
export function formErrors(
  attributes: AlcoholAttribute[],
  mappings: AttributeMapping[],
  form: AttributeValueForm
) {
  const errors: Record<string, string> = {};
  attributes.forEach((attribute) => {
    const original = mappings
      .filter((item) => item.attributeId === attribute.id)
      .map((item) => normalizeValue(attribute, item.value));
    const message = uniqueValues(attribute, form[fieldName(attribute.id)] ?? [])
      .filter((value) => !original.includes(value))
      .map((value) => attributeValueError(attribute, value))
      .find(Boolean);
    if (message) errors[fieldName(attribute.id)] = message;
  });
  return errors;
}

export type AttributeValueChange = {
  attribute: AlcoholAttribute;
  before: string;
  after: string;
};

export function buildChanges(
  alcoholId: number,
  attributes: AlcoholAttribute[],
  mappings: AttributeMapping[],
  form: AttributeValueForm
) {
  const adds: AttributeMappingRequest[] = [];
  const updates: { id: number; value: string }[] = [];
  const unlinks: number[] = [];
  const changes: AttributeValueChange[] = [];

  attributes.forEach((attribute) => {
    const before = mappings.filter((item) => item.attributeId === attribute.id);
    const beforeValues = before.map((item) => normalizeValue(attribute, item.value));
    const after = uniqueValues(attribute, form[fieldName(attribute.id)] ?? []);
    const add = (value: string) => adds.push({ alcoholId, attributeId: attribute.id, value });

    if (isMultiple(attribute)) {
      before.forEach((item) => {
        if (!after.includes(normalizeValue(attribute, item.value))) unlinks.push(item.id);
      });
      after.filter((value) => !beforeValues.includes(value)).forEach(add);
    } else {
      const previous = before[0];
      const next = after[0] ?? '';
      if (previous && next && beforeValues[0] !== next)
        updates.push({ id: previous.id, value: next });
      else if (previous && !next) unlinks.push(previous.id);
      else if (!previous && next) add(next);
    }

    const changed =
      after.length !== beforeValues.length || after.some((value) => !beforeValues.includes(value));
    if (changed) {
      const label = (values: string[]) =>
        values.length
          ? values.map((value) => formatAttributeValue(attribute, value)).join(', ')
          : '없음';
      changes.push({ attribute, before: label(beforeValues), after: label(after) });
    }
  });

  return { adds, updates, unlinks, changes };
}
