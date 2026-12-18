import { expect, test } from '@playwright/test'
import { openExample, stepForward } from './steps.ts'

// Unit 8: zip and enumerate move one pointer along both lists, and the
// pipeline panel (items through a filter gate and a transform into the
// result, keys and the new order, lazy map and filter, generators paused
// between values).

test('zip moves the pointer along both lists together', async ({ page }) => {
  await openExample(page, 'py-44-enumerate-zip', 2)
  await stepForward(page, 6)
  const rows = page.locator('.viz-cells .cell.at')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText("'Oslo'")
  await expect(rows.last()).toContainText('9')
})

test('a comprehension sends each item through the gate, and the knob moves the gate', async ({ page }) => {
  test.setTimeout(150_000)
  await openExample(page, 'py-45-list-comprehensions', 2)
  await stepForward(page, 2)
  await expect(page.locator('.viz-pipeline .pipe-station.gate')).toHaveText('if t > 20')
  await expect(page.locator('.viz-pipeline .pipe-row')).toHaveCount(5)
  await expect(page.locator('.viz-pipeline .pipe-row.dropped')).toHaveCount(3)
  await expect(page.locator('.viz-pipeline .pipe-result')).toContainText('[25, 30]')
  await page.locator('.knob-num').fill('10')
  await expect(page.locator('.tcode')).toContainText('if t > 10', { timeout: 120_000 })
  await expect(page.locator('.viz-pipeline .pipe-row.dropped')).toHaveCount(1, { timeout: 120_000 })
  await expect(page.locator('.viz-pipeline .pipe-result')).toContainText('[12, 25, 18, 30]')
})
