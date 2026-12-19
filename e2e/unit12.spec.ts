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

test('a class box, a new object filled in through self, and a second object', async ({ page }) => {
  await page.goto('#/lesson/py-67-first-class/examples')
  await stepForward(page, 1)
  const objs = page.locator('.viz-objects')
  await expect(objs.locator('.obj-class .obj-name')).toHaveText('Robot')
  await expect(objs.locator('.obj-class.fresh')).toHaveCount(1)
  await expect(objs.locator('.obj-inst')).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(objs.locator('.obj-inst.self')).toHaveCount(1)
  await expect(objs.locator('.obj-self')).toHaveText('self in __init__()')
  await expect(objs.locator('.obj-attr')).toHaveText([/name\s*=\s*'Zed'/])
  await expect(objs.locator('.obj-method.running')).toContainText('__init__()')
  await expect(page.locator('.frame-arg.new')).toContainText('the new object')
  await page.keyboard.press('ArrowRight')
  await expect(objs.locator('.obj-names .obj-prog-name')).toHaveText('bot')
  await openExample(page, 'py-67-first-class', 2)
  await stepForward(page, 6)
  await expect(objs.locator('.obj-inst .obj-name')).toHaveText(['Pen 1', 'Pen 2'])
  await expect(objs.locator('.obj-count')).toHaveText('2 objects')
})

test('a method runs with self as the object before the dot, and the lookup finds it in the class', async ({ page }) => {
  await openExample(page, 'py-68-methods', 3)
  await stepForward(page, 8)
  const objs = page.locator('.viz-objects')
  // a.click(): self is the door counter (Counter 1)
  await expect(objs.locator('.obj-inst.self .obj-name')).toHaveText('Counter 1')
  await expect(objs.locator('.obj-method.running')).toContainText('click()')
  await page.keyboard.press('ArrowRight')
  await expect(objs.locator('.obj-lookup-code')).toHaveText('a.click')
  await expect(objs.locator('.obj-stop')).toHaveText([/Counter 1\s*no/, /class Counter\s*has click/])
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(objs.locator('.obj-inst.self .obj-name')).toHaveText('Counter 2')
  await openExample(page, 'py-68-methods', 4)
  await stepForward(page, 4)
  await expect(page.locator('.stack-frame:not(.main)')).toHaveCount(2)
  await expect(objs.locator('.obj-method.running')).toHaveText([/add\(\)\s*running/, /add_two\(\)\s*waiting/])
  await page.keyboard.press('ArrowRight')
  await expect(objs.locator('.obj-note').first()).toHaveText('self.add: not in the Basket object, found in class Basket.')
})
