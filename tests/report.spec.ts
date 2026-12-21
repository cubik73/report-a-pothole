import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const next = (page: Page) => page.getByRole('button', { name: 'Continue' }).click()

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
}

async function fillLocation(page: Page) {
  await page.getByLabel('Road name or number').fill('Park Row')
  await page.getByLabel('Town, city or village').fill('Leeds')
}

async function answerEverything(page: Page) {
  await page.goto('/location')
  await fillLocation(page)
  await next(page)
  await page.getByLabel('Between 30cm and 1 metre').check()
  await next(page)
  await page.getByLabel('Day').fill('4')
  await page.getByLabel('Month').fill('12')
  await page.getByLabel('Year').fill('2025')
  await next(page)
  await next(page)
  await expect(page).toHaveURL('/check-answers')
}

test('completes a report, with every page accessible', async ({ page }) => {
  await page.goto('/')
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Start now' }).click()

  await fillLocation(page)
  await page.getByLabel('Latitude').fill('53.79648')
  await page.getByLabel('Longitude').fill('-1.54785')
  await expectAccessible(page)
  await next(page)

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('How wide is the pothole?')
  await expectAccessible(page)
  await page.getByLabel('More than 1 metre').check()
  await next(page)

  await expectAccessible(page)
  await page.getByLabel('Day').fill('4')
  await page.getByLabel('Month').fill('12')
  await page.getByLabel('Year').fill('2025')
  await next(page)

  await page.getByLabel('What is your email address?').fill('name@example.com')
  await expectAccessible(page)
  await next(page)

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Check your answers before sending your report')
  for (const answer of ['Park Row', 'Leeds', '53.79648, -1.54785', 'More than 1 metre', '4 December 2025', 'name@example.com']) {
    await expect(page.getByRole('definition').filter({ hasText: answer })).toBeVisible()
  }
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Send report' }).click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Report complete')
  await expect(page.getByText(/PH-\d{6}/)).toBeVisible()
  await expectAccessible(page)
})

for (const [slug, link, field] of [
  ['location', 'Enter a road name or number', 'Road name or number'],
  ['size', 'Select how wide the pothole is', 'Up to 30cm'],
  ['noticed', 'Enter the date you first noticed the pothole', 'Day'],
  ['email', 'Enter an email address in the correct format, like name@example.com', 'What is your email address? (optional)'],
] as const) {
  test(`${slug}: error summary is announced, linked and accessible`, async ({ page }) => {
    await page.goto('/location')
    if (slug !== 'location') {
      await fillLocation(page)
      await next(page)
    }
    if (slug === 'noticed' || slug === 'email') {
      await page.getByLabel('Up to 30cm').check()
      await next(page)
    }
    if (slug === 'email') {
      await page.getByLabel('Day').fill('4')
      await page.getByLabel('Month').fill('12')
      await page.getByLabel('Year').fill('2025')
      await next(page)
    }
    await expect(page).toHaveURL(`/${slug}`)
    if (slug === 'email') await page.getByLabel(field).fill('nope')
    await next(page)

    await expect(page).toHaveTitle(/^Error: /)
    await expect(page.locator('.govuk-error-summary')).toBeFocused()
    await expectAccessible(page)
    await page.getByRole('link', { name: link }).click()
    await expect(page.getByLabel(field, { exact: true })).toBeFocused()
  })
}

test('changing an answer goes straight back to the check page', async ({ page }) => {
  await answerEverything(page)
  await page.getByRole('link', { name: 'Change width' }).click()
  await expect(page.getByLabel('Between 30cm and 1 metre')).toBeChecked()
  await page.getByLabel('Up to 30cm').check()
  await next(page)
  await expect(page).toHaveURL('/check-answers')
  await expect(page.getByText('Up to 30cm')).toBeVisible()
})

test('skipping ahead goes to the first unanswered question', async ({ page }) => {
  await page.goto('/check-answers')
  await expect(page).toHaveURL('/location')
  await fillLocation(page)
  await next(page)
  await page.goto('/email')
  await expect(page).toHaveURL('/size')
})

test('sending twice keeps the same reference', async ({ page }) => {
  await answerEverything(page)
  await page.getByRole('button', { name: 'Send report' }).click()
  const reference = await page.getByText(/PH-\d{6}/).textContent()
  await page.request.post('/check-answers')
  await page.reload()
  await expect(page.getByText(/PH-\d{6}/)).toHaveText(reference!)
})

test('HTML in an answer is shown as text', async ({ page }) => {
  await answerEverything(page)
  await page.getByRole('link', { name: 'Change road' }).click()
  await page.getByLabel('Road name or number').fill('<b id="injected">x</b>')
  await next(page)
  await expect(page.getByText('<b id="injected">x</b>')).toBeVisible()
  await expect(page.locator('#injected')).toHaveCount(0)
})

test('fills the coordinates from the device', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 53.7964812, longitude: -1.5478511 })
  await page.goto('/location')
  await page.getByRole('button', { name: 'Use my current location' }).click()
  await expect(page.getByLabel('Latitude')).toHaveValue('53.79648')
  await expect(page.getByLabel('Longitude')).toHaveValue('-1.54785')
  await expect(page.getByRole('status')).toContainText('Coordinates added from your device')
})

test('explains when location access is blocked', async ({ page, context }) => {
  await context.clearPermissions()
  await page.goto('/location')
  await page.getByRole('button', { name: 'Use my current location' }).click()
  await expect(page.getByRole('status')).toContainText('Location access is blocked')
})

test('fills the coordinates from a photo without uploading it', async ({ page }) => {
  await page.goto('/location')
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  await page.getByLabel('Or get the location from a photo').setInputFiles('tests/fixtures/leeds.jpg')
  await expect(page.getByLabel('Latitude')).toHaveValue('53.79648')
  await expect(page.getByLabel('Longitude')).toHaveValue('-1.54785')
  expect(requests.filter((url) => url.startsWith('http'))).toEqual([])
})

test('explains when a file has no location', async ({ page }) => {
  await page.goto('/location')
  for (const file of ['tests/fixtures/no-location.jpg', 'package.json']) {
    await page.getByLabel('Or get the location from a photo').setInputFiles(file)
    await expect(page.getByRole('status')).toContainText('no location saved')
  }
  await expect(page.getByLabel('Latitude')).toHaveValue('')
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('the form still works', async ({ page }) => {
    await page.goto('/location')
    await expect(page.getByRole('button', { name: 'Use my current location' })).toBeHidden()
    await answerEverything(page)
  })
})

test('unknown pages return an accessible 404', async ({ page }) => {
  const response = await page.goto('/nope')
  expect(response!.status()).toBe(404)
  await expectAccessible(page)
})
