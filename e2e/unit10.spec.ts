import { expect, test } from '@playwright/test'
import { openExample, stepForward } from './steps.ts'

// Unit 10: the files panel (the virtual folder as a tree, the read cursor,
// text just written, the open or closed light and the mode badge, paths built
// piece by piece) and with blocks outlined in the code.

test('the read cursor moves one line per round of the for loop', async ({ page }) => {
  await openExample(page, 'py-55-reading-files', 3)
  await stepForward(page, 3)
  const files = page.locator('.viz-files')
  await expect(files.locator('.file-light')).toHaveText('open')
  await expect(files.locator('.file-mode')).toHaveText('r')
  await expect(files.locator('.file-line.justread')).toHaveText(/apples/)
  await expect(files.locator('.file-cursor-note')).toHaveText('next read starts at line 2')
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight')
  await expect(files.locator('.file-line.justread')).toHaveText(/bread/)
  await expect(files.locator('.file-line.read')).toHaveCount(2)
})

test('the light goes off when the file is closed', async ({ page }) => {
  await page.goto('#/lesson/py-55-reading-files/examples')
  await stepForward(page, 2)
  const files = page.locator('.viz-files')
  await expect(files.locator('.file-cursor-note')).toHaveText('cursor at the end: nothing left to read')
  await page.keyboard.press('ArrowRight')
  await expect(files.locator('.file-light')).toHaveText('closed')
})

test('write adds no newline, and the text waits in memory until close', async ({ page }) => {
  await page.goto('#/lesson/py-56-writing-files/examples')
  await stepForward(page, 3)
  const files = page.locator('.viz-files')
  await expect(files.locator('.file-mode')).toHaveText('w')
  await expect(files.locator('.file-line')).toHaveCount(1)
  await expect(files.locator('.file-line')).toContainText('HelloWorld')
  await expect(files.locator('.fseg.fresh')).toHaveText('World')
  await expect(files.locator('.fseg.unsaved').first()).toBeVisible()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(files.locator('.fseg.unsaved')).toHaveCount(0)
  await expect(files.locator('.file-light')).toHaveText('closed')
})

test('the mode knob: "w" empties the diary, "a" keeps the old line', async ({ page }) => {
  test.setTimeout(150_000)
  await openExample(page, 'py-56-writing-files', 2)
  await stepForward(page, 1)
  const files = page.locator('.viz-files')
  await expect(files.locator('.file-note')).toHaveText('"w" emptied it')
  await expect(files.locator('.file-empty')).toBeVisible()
  await page.getByRole('radio', { name: '"a"' }).click()
  await expect(files.locator('.file-mode')).toHaveText('a', { timeout: 120_000 })
  await expect(files.locator('.file-line')).toContainText('Day 1: rain')
  await page.keyboard.press('ArrowRight')
  await expect(files.locator('.file-line')).toHaveText([/Day 1: rain/, /Day 2: sun/])
})

test('the with block is outlined, and leaving it closes the file', async ({ page }) => {
  await page.goto('#/lesson/py-57-with-blocks/examples')
  await stepForward(page, 2)
  await expect(page.locator('.tline.with-block')).toHaveCount(3)
  await expect(page.locator('.tline.with-live')).toHaveCount(3)
  await expect(page.locator('.viz-files .file-light')).toHaveText('open')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.with-left-note')).toHaveText('↳ left the with block: the file is closed')
  await expect(page.locator('.tline.with-live')).toHaveCount(0)
  await expect(page.locator('.viz-files .file-light')).toHaveText('closed')
})

test('an error inside the with block still closes the file before except runs', async ({ page }) => {
  await openExample(page, 'py-57-with-blocks', 3)
  await stepForward(page, 7)
  await expect(page.locator('.viz-files .file-light')).toHaveText('open')
  await expect(page.locator('.viz-errorflow .ef-clause.try')).toContainText('line 5 failed')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.with-left-note')).toBeVisible()
  await expect(page.locator('.viz-files .file-light')).toHaveText('closed')
  await expect(page.locator('.viz-errorflow .ef-hop')).toHaveText([/ValueError raised at line 5/, /left the with block at line 3, which closed its file/])
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-errorflow .term-label')).toHaveText('ValueError caught')
  await expect(page.locator('.viz-errorflow .ef-hop.caught')).toContainText('caught by line 6')
})

test('the folder is a tree and the path is built piece by piece', async ({ page }) => {
  test.setTimeout(150_000)
  await openExample(page, 'py-58-pathlib', 2)
  await stepForward(page, 4)
  const files = page.locator('.viz-files')
  await expect(files.locator('.folder-row')).toHaveText('▾data/')
  await expect(files.locator('.file-card')).toHaveCount(3)
  const path = files.locator('.path-row', { hasText: 'path' }).first()
  await expect(path.locator('.path-part')).toHaveText(['data', '/feb.csv'])
  await expect(path.locator('.path-target')).toHaveText('→ a file')
  await expect(files.locator('.file-card.pointed .file-name')).toHaveText('feb.csv')
  await page.getByRole('textbox', { name: 'the month' }).fill('mar')
  await expect(path.locator('.path-part')).toHaveText(['data', '/mar.csv'], { timeout: 120_000 })
  await expect(path.locator('.path-target')).toHaveText('→ nothing there yet')
})

test('csv lines turn into rows of the grid', async ({ page }) => {
  await page.goto('#/lesson/py-59-csv/examples')
  await stepForward(page, 6)
  await expect(page.locator('.viz-files .file-line.justread')).toHaveText(/Ava,7,9/)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-grid .mgrid tbody tr')).toHaveCount(2)
  await expect(page.locator('.viz-grid .mgrid')).toContainText('Ava')
})

test('json: the data as a tree and the JSON text in the file', async ({ page }) => {
  await openExample(page, 'py-60-json', 2)
  await stepForward(page, 4)
  await expect(page.locator('.viz-tree')).toContainText('pen')
  const files = page.locator('.viz-files')
  await expect(files.locator('.file-name')).toHaveText('shop.json')
  await expect(files.locator('.file-lines')).toContainText('"open": true')
  await expect(files.locator('.file-lines')).toContainText('"owner": null')
})

test('the grade report project opens', async ({ page }) => {
  await page.goto('#/project/py-u10-project')
  await expect(page.getByText('Grade report').first()).toBeVisible()
})

test('the unit review mixes items from the files unit', async ({ page }) => {
  await page.goto('#/unit-review/py-u10')
  await expect(page.locator('.box-label').first()).toContainText('unit review: files')
})
