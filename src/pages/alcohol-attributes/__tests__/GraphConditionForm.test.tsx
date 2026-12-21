import { it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { render } from '@/test/test-utils';
import { emptyAttribute } from '../variants/a/attribute-model';

const attribute = {
  ...emptyAttribute,
  id: 1,
  key: 'taste',
  displayName: '맛 평가',
  allowedValues: ['좋음', '보통'],
  pattern: '.+',
};

it('그래프 조건은 허용값을 선택하고 포함 검색은 자유 입력한다', async () => {
  const { GraphConditionForm } = await import('../variants/a/GraphConditionForm');
  const add = vi.fn();
  render(
    <GraphConditionForm
      attributes={[
        {
          ...attribute,
          groupId: null,
          allowedValues: ['좋음', '보통'],
          pattern: '.+',
          createAt: '',
          lastModifyAt: '',
          createPrincipal: null,
          lastModifyPrincipal: null,
        },
      ]}
      onAdd={add}
      disabled={false}
      conditionCount={0}
    />
  );
  const user = userEvent.setup();
  await user.selectOptions(screen.getByLabelText('추가할 속성'), 'taste');
  await user.selectOptions(screen.getByRole('combobox', { name: '추가 조건 값' }), '좋음');
  await user.click(screen.getByRole('button', { name: '조건 추가' }));
  expect(add).toHaveBeenLastCalledWith([{ key: 'taste', operator: 'EQ', value: '좋음' }]);
  await user.selectOptions(screen.getByLabelText('추가 조건 연산자'), 'CONTAINS');
  const input = screen.getByRole('textbox', { name: '추가 조건 값' });
  await user.clear(input);
  await user.type(input, '좋');
  await user.click(screen.getByRole('button', { name: '조건 추가' }));
  expect(add).toHaveBeenLastCalledWith([{ key: 'taste', operator: 'CONTAINS', value: '좋' }]);
});
