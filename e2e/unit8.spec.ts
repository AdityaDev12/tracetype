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
