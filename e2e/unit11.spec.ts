import { expect, test } from '@playwright/test'
import { openExample, stepForward } from './steps.ts'

// Unit 11: the modules panel (a box per module with its names and where it
// comes from, import making a name that points at it, from copying names
// out, a second import reusing the box).

test('import makes a module box, and the dot lights the name it reads', async ({ page }) => {
  await page.goto('#/lesson/py-61-import/examples')
  await stepForward(page, 1)
  const mods = page.locator('.viz-modules')
  await expect(mods.locator('.mod-box')).toHaveCount(1)
  await expect(mods.locator('.mod-box .mod-name')).toHaveText('math')
  await expect(mods.locator('.mod-source')).toHaveText('comes with Python')
  await expect(mods.locator('.mod-box.fresh')).toHaveCount(1)
  await expect(mods.locator('.mod-prog-row')).toHaveText(/math→ the math module/)
  await page.keyboard.press('ArrowRight')
  await expect(mods.locator('.mod-chip.used')).toHaveText('sqrt')
  await expect(mods.locator('.mod-box.fresh')).toHaveCount(0)
})

test('from copies names into the program, and as reuses the box', async ({ page }) => {
  await openExample(page, 'py-61-import', 2)
  await stepForward(page, 1)
  const mods = page.locator('.viz-modules')
  await expect(mods.locator('.mod-chip.copied')).toHaveCount(2)
  await expect(mods.locator('.mod-prog-row')).toHaveText([/sqrt\s*copied from math\.sqrt/, /pi\s*copied from math\.pi/])
  await expect(mods.locator('.mod-note')).toContainText('There is no name math')
  await openExample(page, 'py-61-import', 3)
  await stepForward(page, 2)
  await expect(mods.locator('.mod-box.reused')).toHaveCount(1)
  await expect(mods.locator('.mod-note')).toContainText('reused the same module and called it m')
  await expect(mods.locator('.mod-prog-row')).toHaveCount(2)
})
