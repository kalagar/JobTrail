import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

async function expectAccessible(page: Page, pageName: string) {
  const results = await new AxeBuilder({ page }).analyze()
  const serious = results.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact ?? ''))
  if (serious.length) {
    const report = serious.map((violation) => `${pageName} | ${violation.id} | ${violation.nodes.map((node) => node.target.join(', ')).join('; ')}`).join('\n')
    throw new Error(`Accessibility violations:\n${report}`)
  }
}

test('core flows pass axe and keyboard review', async ({ page }) => {
  await page.goto('/')
  await expectAccessible(page, 'home')

  await page.goto('/applications/new')
  await expectAccessible(page, 'new application')
  await page.goto('/applications/new?error=Company%20name%20is%20required')
  await expect(page.getByRole('alert')).toContainText('Company name is required')
  await expectAccessible(page, 'new application with form error')

  await page.getByLabel('Company').fill('Fake Accessibility Company')
  await page.getByRole('button', { name: 'Save application' }).press('Enter')
  await page.waitForURL(/\/applications\/\d+$/)
  await expectAccessible(page, 'application detail')

  await page.goto('/applications/new')
  const companyField = page.locator('#company_name')
  await companyField.evaluate((control) => control.removeAttribute('id'))
  const missingName = await new AxeBuilder({ page }).include('input[name="company_name"]').analyze()
  expect(missingName.violations.some((violation) => violation.id === 'label')).toBeTruthy()
  await page.locator('input[name="company_name"]').evaluate((control) => control.setAttribute('id', 'company_name'))

  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toHaveAttribute('href', '/')
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toHaveAttribute('id', 'company_name')
})
