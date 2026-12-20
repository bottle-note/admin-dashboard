import { expect, test } from '@playwright/test';

test('그룹으로 거른 시나리오 목록에서 편집기를 열고 돌아온다', async ({ page }) => {
  await page.goto('/attributes/scenarios');
  const firstRow = page
    .locator('tbody tr')
    .filter({ has: page.getByRole('link') })
    .first();
  await expect(firstRow).toBeVisible();
  const name = await firstRow.getByRole('cell').first().innerText();
  const filter = page.getByRole('combobox', { name: '그룹 필터' });
  await filter.click();
  await page.getByRole('option', { name, exact: true }).click();
  await expect(page).toHaveURL(/\/attributes\/scenarios\?groupId=\d+$/);
  const filtered = page.url();
  await page.reload();
  await expect(filter).toHaveText(name);
  const scenario = firstRow.getByRole('link');
  const title = await scenario.innerText();
  await scenario.click();
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
  await expect(page.getByLabel('시나리오 버전')).toBeVisible();
  await page.getByRole('button', { name: '뒤로가기' }).click();
  await expect(page).toHaveURL(filtered);
  await expect(filter).toHaveText(name);
});

test('좁은 화면에서 생성창의 그룹별 등록 수와 선택 제한을 확인한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/attributes/scenarios');
  await expect(page.locator('tbody a').first()).toBeVisible();
  expect(await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.getByRole('button', { name: '시나리오 만들기' }).click();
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
  await expect(dialog.getByRole('button', { name: '만들기' })).toBeDisabled();
  await dialog.getByRole('button', { name: '취소' }).click();
  await expect(dialog).toBeHidden();
});
