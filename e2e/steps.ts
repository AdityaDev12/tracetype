import { expect, type Page } from '@playwright/test'

const START = 'Press Next or → to run the first line'

/** Step an example forward n times. Waits until the first press has landed,
 * so presses sent while the example is still mounting are not lost. */
export async function stepForward(page: Page, n: number) {
  await expect(page.locator('.tcode')).toBeVisible()
  await expect(async () => {
    if (await page.getByText(START).count()) await page.keyboard.press('ArrowRight')
    await expect(page.getByText(START)).toHaveCount(0, { timeout: 500 })
  }).toPass()
  for (let i = 1; i < n; i++) await page.keyboard.press('ArrowRight')
}

/** Open worked example n (1-based) of a lesson by setting the saved resume
 * position, the way it is left after the earlier examples are done. */
export async function openExample(page: Page, lessonId: string, n: number) {
  await page.goto(`#/lesson/${lessonId}/examples`)
  await expect(page.locator('.tcode')).toBeVisible()
  await page.evaluate(
    ([id, item]) => {
      const key = 'tracetype:progress:v2'
      const p = JSON.parse(window.localStorage.getItem(key) ?? '{}')
      p.lessons = p.lessons ?? {}
      const s = p.lessons[id] ?? { step: 0, item: {}, done: {} }
      s.item = { ...(s.item ?? {}), examples: item }
      p.lessons[id] = s
      window.localStorage.setItem(key, JSON.stringify(p))
    },
    [lessonId, (n - 1) * 2] as const,
  )
  await page.reload()
  await expect(page.locator('.tcode')).toBeVisible()
}
