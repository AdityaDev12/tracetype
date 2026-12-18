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

test('the dict table lights the key a line looks up', async ({ page }) => {
  await page.goto('#/lesson/py-33-dictionaries/examples')
  await stepForward(page, 2)
  await expect(page.locator('.viz-dict .dict-row')).toHaveCount(3)
  await expect(page.locator('.viz-dict .dict-row.hit')).toContainText("'tea'")
  await expect(page.locator('.viz-dict')).toContainText("looked up: 'tea'")
})

test('a new key slides in as a new row, an old key changes its value', async ({ page }) => {
  await openExample(page, 'py-33-dictionaries', 2)
  await stepForward(page, 2)
  await expect(page.locator('.viz-dict .dict-row.new')).toContainText("'clips'")
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-dict .dict-row.changed')).toContainText('was 10')
})

test('the key knob reruns the code and a missing key shows the KeyError', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('#/lesson/py-33-dictionaries/examples')
  await stepForward(page, 2)
  await page.locator('.knob-text').fill('pie')
  await expect(page.locator('.tcode')).toContainText('menu["pie"]', { timeout: 120_000 })
  await expect(page.locator('.viz-dict .dict-missing')).toContainText('KeyError', { timeout: 120_000 })
})

test('a loop over items points at the pair it is on', async ({ page }) => {
  await openExample(page, 'py-34-working-with-dicts', 2)
  await stepForward(page, 6)
  await expect(page.locator('.viz-dict .dict-row.at')).toContainText("'Tue'")
  await expect(page.locator('.viz-loop')).toContainText('round 2')
})

test('counting with get: a seen letter goes up, the trace table grows', async ({ page }) => {
  await openExample(page, 'py-34-working-with-dicts', 3)
  await stepForward(page, 10)
  await expect(page.locator('.viz-dict .dict-row.changed')).toContainText("'a'")
  await expect(page.locator('.viz-dict .dict-row.changed')).toContainText('was 1')
  await expect(page.locator('.viz-tracetable tbody tr')).toHaveCount(4)
})

test('set bubbles: duplicates dropped, and an add of an item already in changes nothing', async ({ page }) => {
  await page.goto('#/lesson/py-35-sets/examples')
  await stepForward(page, 2)
  await expect(page.locator('.viz-venn')).toContainText('5 items in visits, 3 unique kept')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-venn')).toContainText("'Rome' was already in, so nothing changed")
})

test('the venn shades the result of &, | and -, and the operator knob swaps it', async ({ page }) => {
  test.setTimeout(150_000)
  await openExample(page, 'py-35-sets', 2)
  await stepForward(page, 3)
  await expect(page.locator('.viz-venn .venn.op-and')).toBeVisible()
  await expect(page.locator('.viz-venn .venn-region.mid .venn-chip')).toHaveText(["'Bo'", "'Cy'"])
  await expect(page.locator('.viz-venn .venn-region.left')).toHaveText("'Ann'")
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-venn .venn.op-minus')).toContainText("only_mon = {'Ann'}")
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.getByRole('radio', { name: '|' }).click()
  await expect(page.locator('.tcode')).toContainText('both = mon | tue', { timeout: 120_000 })
  await expect(page.locator('.viz-venn .venn.op-or')).toBeVisible({ timeout: 120_000 })
})

test('the nested data tree lights an access path one step at a time', async ({ page }) => {
  await page.goto('#/lesson/py-36-nested-data/examples')
  await stepForward(page, 4)
  await expect(page.locator('.viz-tree .tree-step')).toHaveCount(3)
  await expect(page.locator('.viz-tree .tree-step').last()).toContainText(`people[1]["name"]`)
  await expect(page.locator('.viz-tree .tree-node.lit')).toHaveCount(3)
  await expect(page.locator('.viz-tree .tree-tag')).toHaveCount(2)
})

test('a list of lists shows as a grid, and the * 3 trap shows one shared row', async ({ page }) => {
  await openExample(page, 'py-36-nested-data', 3)
  await stepForward(page, 9)
  await expect(page.locator('.viz-grid .mgrid td.now')).toHaveText('5')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-grid .mgrid-note')).toHaveCount(3)
  await expect(page.locator('.viz-grid')).toContainText('same list as row 0')
  await expect(page.locator('.viz-refs .ref-row').filter({ hasText: 'bad[1]' }).locator('.ref-name')).toHaveCount(3)
})

test('the contact book project opens', async ({ page }) => {
  await page.goto('#/project/py-u6-project')
  await expect(page.getByText('Contact book').first()).toBeVisible()
})

test('the unit review mixes items from the tuples, dictionaries and sets unit', async ({ page }) => {
  await page.goto('#/unit-review/py-u6')
  await expect(page.locator('.box-label').first()).toContainText('unit review: tuples, dictionaries and sets')
})
