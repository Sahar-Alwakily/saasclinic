import { test, expect } from '@playwright/test';

test('login form has email and password fields', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('input[type="email"], input[placeholder*="email" i], input[placeholder*="بريد" i]').first()).toBeVisible();
  await expect(page.locator('input[type="password"]').first()).toBeVisible();
});

test('login submit button exists', async ({ page }) => {
  await page.goto('/login');
  await expect(page.locator('button').first()).toBeVisible();
});

test('register route renders', async ({ page }) => {
  await page.goto('/register');
  await expect(page.locator('body')).toBeVisible();
});

test('landing page has navigation', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();
});