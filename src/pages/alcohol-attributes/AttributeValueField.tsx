/**
 * 속성 하나의 값 입력
 * - 값 형식·값 목록·복수 선택 조합에 따라 입력 모양을 고른다
 * - 값은 항상 문자열 배열로 주고받는다
 */

import { useState } from 'react';
import { X } from 'lucide-react';

import { ChipButton } from '@/components/common/ChipButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { isNonComposingEnterKey } from '@/lib/keyboard';
import { cn } from '@/lib/utils';
import type { AlcoholAttribute } from '@/types/api/alcohol-attribute.api';

import { isMultiple, normalizeValue } from './attribute-value';

const NONE = '__none__';

interface AttributeValueFieldProps {
  attribute: AlcoholAttribute;
  value: string[];
  onChange: (value: string[]) => void;
  disabled?: boolean;
}

export function AttributeValueField({
  attribute,
  value,
  onChange,
  disabled,
}: AttributeValueFieldProps) {
  const name = attribute.displayName;
  const options = attribute.datatype === 'STRING' ? (attribute.allowedValues ?? []) : [];

  if (attribute.datatype === 'BOOLEAN') {
    return (
      <div className="flex items-center gap-4">
        <RadioGroup
          aria-label={name}
          value={value[0] ?? ''}
          onValueChange={(next) => onChange([next])}
          className="flex gap-4"
          disabled={disabled}
        >
          {(
            [
              ['true', '예'],
              ['false', '아니오'],
            ] as const
          ).map(([option, label]) => (
            <div key={option} className="flex items-center gap-2">
              <RadioGroupItem id={`${attribute.id}-${option}`} value={option} />
              <Label htmlFor={`${attribute.id}-${option}`} className="font-normal">
                {label}
              </Label>
            </div>
          ))}
        </RadioGroup>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`${name} 값 지우기`}
          disabled={disabled || !value.length}
          onClick={() => onChange([])}
        >
          값 지우기
        </Button>
      </div>
    );
  }

  if (options.length && !isMultiple(attribute)) {
    const current = value[0];
    const outside = current && !options.includes(current) ? current : null;
    return (
      <Select
        value={current || NONE}
        onValueChange={(next) => onChange(next === NONE ? [] : [next])}
        disabled={disabled}
      >
        <SelectTrigger aria-label={name} className="w-full sm:w-[280px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>값 없음</SelectItem>
          {outside && <SelectItem value={outside}>{outside} (목록에 없는 값)</SelectItem>}
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (options.length) {
    const outside = value.filter((item) => !options.includes(item));
    return (
      <div className="flex flex-wrap gap-2">
        {[...outside, ...options].map((option) => {
          const selected = value.includes(option);
          return (
            <ChipButton
              key={option}
              aria-pressed={selected}
              disabled={disabled}
              className={cn(
                'h-7 px-3 text-xs',
                selected && 'border-primary bg-primary/10 text-primary'
              )}
              onClick={() =>
                onChange(selected ? value.filter((item) => item !== option) : [...value, option])
              }
            >
              {option}
              {!options.includes(option) && (
                <span className="ml-1 text-muted-foreground">(목록에 없는 값)</span>
              )}
            </ChipButton>
          );
        })}
      </div>
    );
  }

  if (isMultiple(attribute)) {
    return (
      <MultiValueInput
        attribute={attribute}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    );
  }

  const numeric = attribute.datatype === 'INT' || attribute.datatype === 'DOUBLE';
  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label={name}
        value={value[0] ?? ''}
        inputMode={numeric ? 'decimal' : undefined}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value ? [event.target.value] : [])}
        className="w-full sm:w-[280px]"
      />
      {attribute.unit && <span className="text-sm text-muted-foreground">{attribute.unit}</span>}
    </div>
  );
}

function MultiValueInput({ attribute, value, onChange, disabled }: AttributeValueFieldProps) {
  const [draft, setDraft] = useState('');
  const name = attribute.displayName;
  const add = () => {
    const next = normalizeValue(attribute, draft);
    if (!next) return;
    if (!value.some((item) => normalizeValue(attribute, item) === next)) onChange([...value, next]);
    setDraft('');
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`${name} 새 값`}
          value={draft}
          inputMode={attribute.datatype === 'STRING' ? undefined : 'decimal'}
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (!isNonComposingEnterKey(event)) return;
            event.preventDefault();
            add();
          }}
          className="w-full sm:w-[280px]"
        />
        {attribute.unit && <span className="text-sm text-muted-foreground">{attribute.unit}</span>}
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${name} 값 추가`}
          disabled={disabled || !draft.trim()}
          onClick={add}
        >
          추가
        </Button>
      </div>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((item) => (
            <Badge key={item} variant="secondary" className="gap-1 pr-1">
              {item}
              <button
                type="button"
                aria-label={`${item} 삭제`}
                disabled={disabled}
                onClick={() => onChange(value.filter((current) => current !== item))}
                className="rounded-full p-0.5 hover:bg-muted"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
