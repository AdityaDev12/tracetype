import { expect, test } from '@playwright/test'
import { openExample, stepForward } from './steps.ts'

// Unit 9: the error flow panel (the path an error takes, the try path map,
// the annotated traceback) and the tests checklist.

test('an error deep in two calls gets an annotated traceback, read from the bottom up', async ({ page }) => {
  await openExample(page, 'py-50-reading-errors', 2)
  await stepForward(page, 8)
  const flow = page.locator('.viz-errorflow')
  await expect(flow.locator('.term-label')).toHaveText('ZeroDivisionError not caught')
  await expect(flow.locator('.ef-hop')).toHaveText([
    /ZeroDivisionError raised at line 3 in average\(\)/,
    /passed up to report\(\), line 5/,
    /passed up to the main program, line 8/,
    /nothing caught it/,
  ])
  await expect(flow.locator('.tb-file')).toHaveCount(3)
  await expect(flow.locator('.tb-file.where')).toContainText('line 3, in average')
  await expect(flow.locator('.tb-type')).toHaveText('ZeroDivisionError')
  await expect(page.locator('.tline.never')).toHaveCount(0)
})

test('the knob makes the traceback go away', async ({ page }) => {
  test.setTimeout(150_000)
  await openExample(page, 'py-50-reading-errors', 1)
  await stepForward(page, 3)
  await expect(page.locator('.viz-errorflow .tb-type')).toHaveText('TypeError')
  await page.getByRole('radio', { name: 'str(price)' }).click()
  await expect(page.locator('.viz-errorflow .tb-type')).toHaveCount(0, { timeout: 120_000 })
})
