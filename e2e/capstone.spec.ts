import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

// The core capstone with real Python (Pyodide from the CDN): the page opens
// from the track, a step's hidden tests fail and then pass, the three hints
// reveal one by one, and passing every step marks the capstone complete.

test.setTimeout(240_000)

const capstone = JSON.parse(readFileSync(new URL('../content/projects/py-capstone.json', import.meta.url), 'utf8')) as {
  starter: string[]
  solution: string[]
  steps: { code: string[] }[]
}
const source = (lines: string[]) => lines.join('\n') + '\n'

async function setCode(page: Page, code: string) {
  const content = page.locator('.code-editor .cm-content')
  await content.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.insertText(code)
}

test('the track page lists the core capstone after Unit 12', async ({ page }) => {
  await page.goto('#/track/python')
  const row = page.locator('.capstone-unit')
  await expect(row).toContainText('core capstone: Expense tracker')
  await expect(row).toContainText('0/8')
  await row.getByRole('link').click()
  await expect(page.locator('.page-title')).toContainText('Core capstone: Expense tracker')
  await expect(page.locator('.capstone-tab')).toHaveCount(8)
})

test('the hints reveal a nudge, a bigger hint, then the step code', async ({ page }) => {
  await page.goto('#/project/py-capstone')
  await page.getByRole('button', { name: 'nudge' }).click()
  await expect(page.locator('.hints .hint-tag')).toHaveText(['nudge'])
  await page.getByRole('button', { name: 'bigger hint' }).click()
  await expect(page.locator('.hints .hint-tag')).toHaveText(['nudge', 'bigger hint'])
  await page.getByRole('button', { name: "show the step's code" }).click()
  await expect(page.locator('.hint-code .tcode')).toContainText('class Expense:')
  await expect(page.getByRole('button', { name: 'nudge' })).toHaveCount(0)
})

test('a step fails, then passes, and run shows the objects, the file and the output', async ({ page }) => {
  await page.goto('#/project/py-capstone')
  const check = page.getByRole('button', { name: 'Check step 1' })
  await expect(check).toBeEnabled({ timeout: 120_000 })
  await check.click()
  await expect(page.locator('.tt-toast.err')).toContainText('not yet')
  await setCode(page, source([...capstone.starter, ...capstone.steps[0].code]))
  await check.click()
  await expect(page.locator('.tt-toast.ok')).toContainText('step 1 tests pass')
  await expect(page.getByRole('button', { name: 'Step 1, passed' })).toBeVisible()
  await expect(page.locator('.capstone-meter')).toContainText('1/8 steps pass')
  // The whole program runs with the sample file and typed answers.
  await setCode(page, source(capstone.solution))
  await page.getByRole('button', { name: 'run' }).click()
  await expect(page.locator('.visual-stack .toutput')).toContainText('total         491.20', { timeout: 60_000 })
  await expect(page.locator('.visual-stack')).toContainText('expenses.json')
})

test('passing every step marks the capstone complete', async ({ page }) => {
  await page.goto('#/project/py-capstone')
  await expect(page.getByRole('button', { name: 'Check step 1' })).toBeEnabled({ timeout: 120_000 })
  await setCode(page, source(capstone.solution))
  for (let k = 1; k <= 8; k++) {
    await page.locator('.capstone-tab').nth(k - 1).click()
    await page.getByRole('button', { name: `Check step ${k}` }).click()
    await expect(page.locator('.tt-toast.ok')).toContainText(`step ${k} tests pass`, { timeout: 30_000 })
  }
  await expect(page.locator('.capstone-complete')).toContainText('capstone complete')
  // The draft is kept: a reload still has the finished code and the complete mark.
  await page.reload()
  await expect(page.locator('.capstone-complete')).toBeVisible()
  await expect(page.locator('.code-editor .cm-content')).toContainText('class Ledger:')
  await page.goto('#/track/python')
  await expect(page.locator('.capstone-unit')).toContainText('8/8')
  await expect(page.locator('.capstone-unit .tree-tick')).toBeVisible()
})
