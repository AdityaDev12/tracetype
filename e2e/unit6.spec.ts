import { expect, test } from '@playwright/test'
import { openExample, stepForward } from './steps.ts'

// Unit 6: locked tuple cells and unpacking arrows, the dict table (lookup lit,
// new key, missing key), set bubbles and the venn, the nested data tree with
// its access path, a list of lists as a grid, and the [[0] * 3] * 3 trap.

test('a tuple shows as locked cells', async ({ page }) => {
  await page.goto('#/lesson/py-32-tuples/examples')
  await stepForward(page, 2)
  await expect(page.locator('.viz-cells .cells-lock')).toHaveText('tuple: locked')
  await expect(page.locator('.viz-cells .cell.pick .cell-val')).toHaveText('255')
})

test('unpacking shows which value went into which name, and a swap crosses over', async ({ page }) => {
  await openExample(page, 'py-32-tuples', 2)
  await expect(page.getByRole('heading', { name: 'Unpacking and swapping' })).toBeVisible()
  await stepForward(page, 2)
  await expect(page.locator('.unpack .unpack-item')).toHaveCount(2)
  await expect(page.locator('.unpack .unpack-item').first()).toContainText("'Mia'")
  await expect(page.locator('.unpack .unpack-item').first()).toContainText('name')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('.unpack')).toContainText('the values cross over')
  await expect(page.locator('.unpack .unpack-item').first()).toContainText("'pen'")
})
