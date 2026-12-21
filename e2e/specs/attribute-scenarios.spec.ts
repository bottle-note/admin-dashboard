import { expect, test } from '@playwright/test';

test('시나리오를 고르면 상세가 바뀌고, 새로고침해도 같은 시나리오가 열린다', async ({ page }) => {
  await page.goto('/attributes/scenarios');
  const list = page.getByRole('navigation', { name: '시나리오 목록' });
  const scenarios = list.getByRole('button').filter({ hasNotText: /시나리오 만들기/ });
  await expect(scenarios.first()).toBeVisible();
  const target = scenarios.last();
  const title = await target.innerText();
  await target.click();
  await expect(page).toHaveURL(/\/attributes\/scenarios\?scenarioId=\d+$/);
  await expect(page.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: '버전' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 2, name: title, exact: true })).toBeVisible();
});

test('좁은 화면에서 생성창의 그룹별 등록 수와 선택 제한을 확인한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/attributes/scenarios');
  const list = page.getByRole('navigation', { name: '시나리오 목록' });
  const create = list
    .getByRole('button', { name: /시나리오 만들기/ })
    .and(page.locator(':enabled'));
  await expect(create.first()).toBeVisible();
  expect(await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await create.first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox').click();
  const options = page.getByRole('option');
  await expect(options.first()).toBeVisible();
  for (const option of await options.all()) {
    await expect(option).toHaveText(/ · [0-3] \/ 3$/);
    if ((await option.innerText()).endsWith('3 / 3'))
      await expect(option).toHaveAttribute('aria-disabled', 'true');
    else await expect(option).toBeEnabled();
  }
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: '취소' }).click();
  await expect(dialog).toBeHidden();
});
