import { expect, test } from '@playwright/test'
import { stepForward } from './steps.ts'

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
