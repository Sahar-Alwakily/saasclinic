import { test, expect } from '@playwright/test';

test('public booking page renders without crash', async ({ page }) => {
  await page.goto('/book/test-clinic');
  await expect(page.locator('body')).toBeVisible();
});

test('public booking with service route renders', async ({ page }) => {
  await page.goto('/book/test-clinic/service/test-service');
  await expect(page.locator('body')).toBeVisible();
});

test('manage appointment route renders', async ({ page }) => {
  await page.goto('/book/test-clinic/manage/test-token');
  await expect(page.locator('body')).toBeVisible();
});