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

test('a dict comprehension makes key: value pairs, and the dict panel shows the result', async ({ page }) => {
  await openExample(page, 'py-46-dict-set-comprehensions', 3)
  await stepForward(page, 2)
  await expect(page.locator('.viz-pipeline .pipe-station.source')).toHaveText('for k, v in stock.items()')
  await expect(page.locator('.viz-pipeline .pipe-row')).toHaveCount(3)
  await expect(page.locator('.viz-pipeline .pipe-row.dropped')).toContainText("('ink', 0)")
  await expect(page.locator('.viz-pipeline .pipe-out').first()).toContainText("'pen': 12")
  await expect(page.locator('.viz-dict')).toContainText('in_stock')
})

test('on a phone a long line keeps its note on the page', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 })
  await openExample(page, 'py-45-list-comprehensions', 3)
  await stepForward(page, 2)
  await expect(page.locator('.anno-note')).toContainText('gate, then change')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
})

test('a lambda key is called once per item, then the items line up by key', async ({ page }) => {
  await openExample(page, 'py-47-sorting-with-key', 2)
  await stepForward(page, 5)
  await expect(page.locator('.viz-stack .stack-frame.top')).toContainText('<lambda>()')
  await expect(page.locator('.viz-pipeline .pipe-row')).toHaveCount(1)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-pipeline .pipe-order-item')).toHaveCount(3)
  await expect(page.locator('.viz-pipeline .pipe-order-item').first()).toContainText("'Tom'")
  await expect(page.locator('.viz-pipeline .pipe-order-item').first()).toContainText('was at 1')
})

test('max with a key marks the row it picked', async ({ page }) => {
  await openExample(page, 'py-47-sorting-with-key', 3)
  await stepForward(page, 4 + 3 + 3)
  await expect(page.locator('.viz-pipeline .pipe-station.result')).toHaveText('max()')
  await expect(page.locator('.viz-pipeline .pipe-row.picked')).toContainText("('Sam', 95)")
  await expect(page.locator('.viz-pipeline .pipe-row.picked')).toContainText('largest key')
})

test('two names point at one function object', async ({ page }) => {
  await page.goto('#/lesson/py-48-functions-are-values/examples')
  await stepForward(page, 4)
  const row = page.locator('.viz-refs .ref-row').filter({ hasText: '<function double>' })
  await expect(row.locator('.ref-name')).toHaveCount(2)
})

test('a map makes nothing until list() asks, then each item goes through', async ({ page }) => {
  await openExample(page, 'py-48-functions-are-values', 3)
  await stepForward(page, 4)
  await expect(page.locator('.viz-pipeline .pipe-lazy')).toContainText('Nothing made yet')
  await expect(page.locator('.viz-pipeline .pipe-row')).toHaveCount(0)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-pipeline .pipe-row')).toHaveCount(3)
  await expect(page.locator('.viz-pipeline .pipe-out')).toHaveText(['7', '14', '10'])
})

test('a generator expression hands sum one value per step', async ({ page }) => {
  await page.goto('#/lesson/py-49-generators/examples')
  await stepForward(page, 2)
  await expect(page.locator('.viz-pipeline .pipe-row')).toHaveCount(1)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-pipeline .pipe-row')).toHaveCount(2)
  await expect(page.locator('.viz-pipeline .pipe-station.result')).toHaveText('sum()')
})

test('a generator starts on next(), pauses at its yield, and is used up after one pass', async ({ page }) => {
  await openExample(page, 'py-49-generators', 2)
  await stepForward(page, 2)
  await expect(page.locator('.viz-pipeline .gen-card')).toContainText('not started')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-pipeline .gen-state')).toHaveText('paused at line 3')
  await expect(page.locator('.viz-pipeline .gen-value.fresh')).toHaveText('3')
  await expect(page.locator('.viz-stack .stack-frame.top')).toContainText('countdown()')
  await openExample(page, 'py-49-generators', 3)
  await stepForward(page, 30)
  await expect(page.locator('.viz-pipeline .gen-state')).toHaveText('used up: it has nothing more to give')
  await expect(page.locator('.viz-pipeline .gen-value')).toHaveText(['0', '2', '4', '6'])
})

test('the word frequency project opens', async ({ page }) => {
  await page.goto('#/project/py-u8-project')
  await expect(page.getByText('Word frequency counter').first()).toBeVisible()
})

test('the unit review mixes items from the collections unit', async ({ page }) => {
  await page.goto('#/unit-review/py-u8')
  await expect(page.locator('.box-label').first()).toContainText('unit review: working with collections')
})
