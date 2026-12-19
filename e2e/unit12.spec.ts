import { expect, test } from '@playwright/test'
import { openExample, stepForward } from './steps.ts'

// Unit 12: the objects panel (values as objects with their type and methods,
// class boxes with their methods, objects with their attributes and an arrow
// to their class, self inside a method frame, the attribute lookup path).

test('a value is an object: its type, its methods, and the one the dot uses', async ({ page }) => {
  await page.goto('#/lesson/py-66-objects-everywhere/examples')
  await stepForward(page, 3)
  const objs = page.locator('.viz-objects')
  await expect(objs.locator('.obj-value')).toHaveCount(2)
  await expect(objs.locator('.obj-value').first().locator('.obj-type')).toHaveText('type: str')
  await expect(objs.locator('.obj-method.used')).toHaveText(['upper()'])
  await expect(objs.locator('.obj-note')).toContainText('upper is one of the 47 methods of a str')
  await openExample(page, 'py-66-objects-everywhere', 2)
  await stepForward(page, 3)
  await expect(objs.locator('.obj-value')).toHaveCount(1)
  await expect(objs.locator('.obj-value .obj-prog-name')).toHaveText(['scores', 'same'])
  await expect(objs.locator('.obj-method.used')).toHaveText(['append()'])
})
