import { expect, test } from '@playwright/test'
import { openExample, stepForward } from './steps.ts'

// Unit 7: the call stack (frames push and pop, the calling line waits,
// arguments flow into parameters, defaults, return values) and the scope
// rings (where each name is found, locals gone after a call, UnboundLocalError).

test('a call pushes a frame, the calling line waits, and the frame pops at the end', async ({ page }) => {
  await page.goto('#/lesson/py-37-defining-functions/examples')
  await stepForward(page, 3)
  await expect(page.locator('.viz-stack .stack-frame.top')).toContainText('greet()')
  await expect(page.locator('.viz-stack .stack-frame.main')).toContainText('waiting at line 5')
  await expect(page.locator('.tline.calling')).toContainText('waiting for greet()')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-stack .stack-frame')).toHaveCount(1)
  await expect(page.locator('.viz-stack .stack-popped')).toContainText('greet() finished')
  await expect(page.locator('.tline.calling')).toHaveCount(0)
})

test('arguments flow into parameters in order, and the knob reruns the call', async ({ page }) => {
  test.setTimeout(150_000)
  await openExample(page, 'py-38-parameters', 2)
  await stepForward(page, 2)
  await expect(page.locator('.viz-stack .frame-arg')).toHaveText([/5\s*→\s*price\s*by position/, /2\s*→\s*qty\s*by position/])
  await expect(page.locator('.viz-stack .stack-frame.top')).toContainText('called from line 4')
  await page.locator('.knob-num').fill('7')
  await expect(page.locator('.tcode')).toContainText('total_cost(7, 2)', { timeout: 120_000 })
  await expect(page.locator('.viz-stack .frame-arg').first()).toContainText('7', { timeout: 120_000 })
})

test('return sends a value back in a bubble, and the calling line carries on with it', async ({ page }) => {
  await page.goto('#/lesson/py-39-return-values/examples')
  await stepForward(page, 2)
  await expect(page.locator('.viz-stack .frame-return')).toContainText('back to line 3')
  await expect(page.locator('.viz-stack .frame-return .frame-bubble')).toHaveText('5')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-stack .stack-popped')).toContainText('gave back 5 to line 3')
  await expect(page.locator('.viz-expr .expr-step')).toHaveCount(3)
  await expect(page.locator('.viz-expr .expr-step').nth(1)).toContainText('total = 5 * 10')
})

test('the stack marks which parameters came by position, by name or from a default', async ({ page }) => {
  await openExample(page, 'py-40-default-keyword-args', 2)
  await stepForward(page, 4)
  await expect(page.locator('.viz-stack .frame-arg.position')).toContainText('guest')
  await expect(page.locator('.viz-stack .frame-arg.default')).toContainText('nights')
  await expect(page.locator('.viz-stack .frame-arg.keyword')).toContainText('view')
})

test('the list default trap: three arrows to one list', async ({ page }) => {
  await openExample(page, 'py-40-default-keyword-args', 3)
  await stepForward(page, 5)
  await expect(page.locator('.viz-stack .frame-arg.default')).toContainText("['red']")
  const shared = page.locator('.viz-refs .ref-row').filter({ hasText: 'first' })
  await expect(shared.locator('.ref-name')).toHaveCount(3)
  await expect(shared).toContainText('add_tag() default tags')
  await expect(shared).toContainText('changed in place')
})

test('the scope rings show where each name on the line was found', async ({ page }) => {
  await openExample(page, 'py-41-local-global', 2)
  await stepForward(page, 3)
  await expect(page.locator('.viz-scope .ring-local')).toContainText('inside with_tax()')
  await expect(page.locator('.viz-scope .lookup.local')).toContainText('price')
  await expect(page.locator('.viz-scope .lookup.global')).toContainText('tax')
  await expect(page.locator('.viz-scope .lookup.global .lookup-try.no')).toContainText('local')
  await expect(page.locator('.viz-scope .ring-global > .scope-chips .scope-chip.hit')).toContainText('tax')
})

test('after a call ends its local ring is gone', async ({ page }) => {
  await page.goto('#/lesson/py-41-local-global/examples')
  await stepForward(page, 4)
  await expect(page.locator('.viz-scope .ring-local.gone')).toContainText('its local names are gone: w, h, a')
  await expect(page.locator('.viz-scope .lookup.global')).toContainText('area')
})

test('the stack grows three frames deep, newest on top, and every caller line waits', async ({ page }) => {
  await openExample(page, 'py-42-functions-calling-functions', 2)
  await stepForward(page, 5)
  await expect(page.locator('.viz-stack .stack-frame')).toHaveCount(4)
  await expect(page.locator('.viz-stack .frame-head code')).toHaveText(['shout()', 'greet()', 'welcome()'])
  await expect(page.locator('.tline.calling')).toHaveCount(3)
  await expect(page.locator('.viz-stack .stack-frame.top .frame-bubble')).toHaveText("'HI ANA!'")
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-stack .stack-popped')).toContainText('shout() finished')
  await expect(page.locator('.viz-stack .stack-frame')).toHaveCount(3)
})

test('several values come back as one tuple bubble and unpack into names', async ({ page }) => {
  await page.goto('#/lesson/py-43-several-returns-docstrings/examples')
  await stepForward(page, 3)
  await expect(page.locator('.viz-stack .stack-frame.top .frame-bubble')).toHaveText('(9, 18)')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.viz-stack .stack-popped .frame-bubble')).toHaveText('(9, 18)')
  await expect(page.locator('.unpack .unpack-item')).toHaveCount(2)
  await expect(page.locator('.unpack .unpack-item').last()).toContainText('high')
})

test('the text statistics project opens', async ({ page }) => {
  await page.goto('#/project/py-u7-project')
  await expect(page.getByText('Text statistics').first()).toBeVisible()
})

test('the unit review mixes items from the functions unit', async ({ page }) => {
  await page.goto('#/unit-review/py-u7')
  await expect(page.locator('.box-label').first()).toContainText('unit review: functions')
})
