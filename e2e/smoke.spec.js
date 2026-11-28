import { test, expect } from '@playwright/test';

test('landing page loads', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/.*/);
});

test('login page renders', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('input[type="email"], input[type="text"]').first()).toBeVisible();
});

test('public booking route exists', async ({ page }) => {
  await page.goto('/book/test-clinic');
  // Should not crash; either renders booking or redirects
  await expect(page.locator('body')).toBeVisible();
});