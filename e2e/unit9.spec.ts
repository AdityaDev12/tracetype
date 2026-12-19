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

test('a failing line jumps to the except that catches it', async ({ page }) => {
  await page.goto('#/lesson/py-51-try-except/examples')
  await stepForward(page, 4)
  const flow = page.locator('.viz-errorflow')
  await expect(flow.locator('.ef-clause.try')).toContainText('line 3 failed')
  await expect(flow.locator('.ef-clause.except')).toHaveClass(/caught/)
  await expect(flow.locator('.ef-clause.except')).toContainText('caught it here')
  await expect(flow.locator('.term-label')).toHaveText('ValueError caught')
})

test('asking again: each round of the loop starts a fresh try', async ({ page }) => {
  await openExample(page, 'py-51-try-except', 3)
  await stepForward(page, 5)
  await expect(page.locator('.viz-errorflow .ef-hop.caught')).toBeVisible()
  for (let i = 0; i < 13; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-errorflow .term-label')).toHaveText('no error yet')
  await expect(page.locator('.viz-errorflow .ef-clause.except')).toHaveClass(/skipped/)
})

test('the path map shows every part of try, except, else and finally', async ({ page }) => {
  await openExample(page, 'py-52-else-finally', 3)
  await stepForward(page, 7)
  const flow = page.locator('.viz-errorflow')
  await expect(flow.locator('.ef-clause.try')).toHaveClass(/failed/)
  await expect(flow.locator('.ef-clause.except')).toHaveClass(/ran/)
  await expect(flow.locator('.ef-clause.else')).toHaveClass(/skipped/)
  await expect(flow.locator('.ef-clause.finally')).toHaveClass(/now/)
})

test('make it fail or work: the knob switches between else and except', async ({ page }) => {
  test.setTimeout(150_000)
  await page.goto('#/lesson/py-52-else-finally/examples')
  await stepForward(page, 5)
  const flow = page.locator('.viz-errorflow')
  await expect(flow.locator('.ef-clause.else')).toHaveClass(/ran/)
  await expect(flow.locator('.ef-clause.except')).toHaveClass(/skipped/)
  await page.getByRole('radio', { name: '"4two"' }).click()
  await expect(flow.locator('.ef-clause.except')).toHaveClass(/caught/, { timeout: 120_000 })
  await expect(flow.locator('.ef-clause.else')).toHaveClass(/skipped/)
})

test('a raised error travels up two calls and the stack shows the frames it stopped', async ({ page }) => {
  await openExample(page, 'py-53-raise', 3)
  await stepForward(page, 13)
  const flow = page.locator('.viz-errorflow')
  await expect(flow.locator('.ef-hop')).toHaveText([
    /ValueError raised at line 3 in check_score\(\)/,
    /passed up to add_score\(\), line 6/,
    /passed up to the main program, line 10/,
  ])
  await expect(page.locator('.viz-stack .stack-popped.stopped')).toHaveCount(2)
  await page.keyboard.press('ArrowRight')
  await expect(flow.locator('.ef-hop.caught')).toContainText('caught by line 11')
})

test('the tests checklist turns each assert green or red with the values compared', async ({ page }) => {
  await openExample(page, 'py-54-assert-testing', 2)
  await stepForward(page, 5)
  const tests = page.locator('.viz-tests')
  await expect(tests.locator('.check-row.pass')).toHaveCount(2)
  await expect(tests.locator('.check-row.waiting')).toHaveCount(2)
  await expect(tests.locator('.check-row.pass').first()).toContainText('3 == 3')
  await openExample(page, 'py-54-assert-testing', 3)
  await stepForward(page, 29)
  await expect(tests.locator('.term-label')).toHaveText('2 passed, 1 failed')
  await expect(tests.locator('.check-row.fail')).toContainText('AssertionError: all negative')
  await expect(tests.locator('.check-row.fail .check-result')).toHaveText('False')
})

test('the safe calculator project opens', async ({ page }) => {
  await page.goto('#/project/py-u9-project')
  await expect(page.getByText('Safe calculator').first()).toBeVisible()
})

test('the unit review mixes items from the errors unit', async ({ page }) => {
  await page.goto('#/unit-review/py-u9')
  await expect(page.locator('.box-label').first()).toContainText('unit review: errors and exceptions')
})
