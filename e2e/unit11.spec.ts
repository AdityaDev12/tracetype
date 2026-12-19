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

test('the seed knob: the same seed gives the same rolls, a new seed new ones', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('#/lesson/py-62-handy-modules/examples')
  await stepForward(page, 3)
  const mods = page.locator('.viz-modules')
  await expect(mods.locator('.mod-chip.used')).toHaveText('randint')
  await expect(page.locator('.mem-box', { hasText: 'roll' }).first()).toContainText('5')
  await page.locator('.knob-num').fill('11')
  await expect(page.locator('.tcode')).toContainText('random.seed(11)', { timeout: 120_000 })
  await page.getByRole('button', { name: 'Next →' }).click()
  await expect(page.locator('.toutput')).toContainText('first roll: 4', { timeout: 120_000 })
})

test('your own module: the file runs on the first import only, and the box keeps changes', async ({ page }) => {
  await openExample(page, 'py-63-own-module', 2)
  await stepForward(page, 1)
  const mods = page.locator('.viz-modules')
  await expect(mods.locator('.mod-source')).toHaveText('your file settings.py')
  await expect(mods.locator('.mod-tab')).toHaveText('settings.py')
  await expect(mods.locator('.mod-src li')).toHaveCount(3)
  await expect(mods.locator('.mod-attr')).toHaveText([/volume\s*=\s*7/, /theme\s*=\s*'dark'/])
  await expect(mods.locator('.mod-dunder')).toContainText("'settings'")
  await expect(page.locator('.toutput')).toContainText('loading settings')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(mods.locator('.mod-box.reused')).toHaveCount(1)
  await expect(mods.locator('.mod-note')).toContainText('the file did not run again')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(mods.locator('.mod-attr').first()).toHaveText(/volume\s*=\s*9/)
  await expect(page.locator('.toutput')).toHaveText(/loading settings\s*dark\s*9/)
})

test('dir() lights the module box it lists, and help shows a function', async ({ page }) => {
  await openExample(page, 'py-64-dir-help', 2)
  await stepForward(page, 2)
  const mods = page.locator('.viz-modules')
  await expect(mods.locator('.mod-box.listed')).toHaveCount(1)
  await expect(mods.locator('.mod-listed')).toContainText('dir(random) lists the names in this box: 33')
  await page.keyboard.press('ArrowRight')
  await expect(mods.locator('.mod-box.listed')).toHaveCount(0)
  await openExample(page, 'py-64-dir-help', 4)
  await stepForward(page, 3)
  await expect(mods.locator('.mod-attr.used')).toHaveText(/tip/)
  await expect(page.locator('.toutput')).toContainText('tip(bill, percent=15)')
})
