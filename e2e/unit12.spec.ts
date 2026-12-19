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

test('print runs __str__ on the object, and a list uses __repr__', async ({ page }) => {
  await page.goto('#/lesson/py-69-str-repr/examples')
  await stepForward(page, 5)
  const objs = page.locator('.viz-objects')
  await expect(objs.locator('.obj-method.running')).toContainText('__str__()')
  await expect(objs.locator('.obj-note').first()).toContainText('Line 8: print() and str() need text for it, so Python runs __str__() with self = the Point object')
  await expect(page.locator('.stack-frame:not(.main) .frame-head')).toContainText('called from line 8')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.toutput')).toContainText('(2, 5)')
  await openExample(page, 'py-69-str-repr', 2)
  await stepForward(page, 11)
  await expect(page.locator('.toutput')).toContainText("[Card(7, 'hearts'), Card(2, 'clubs')]")
})

test('inheritance: the lookup path climbs to the parent, super() runs the parent part, isinstance', async ({ page }) => {
  await page.goto('#/lesson/py-70-inheritance/examples')
  await stepForward(page, 6)
  const objs = page.locator('.viz-objects')
  await expect(objs.locator('.obj-class[data-class="Bird"] .obj-parent')).toHaveText('parent: Animal')
  await expect(objs.locator('.obj-stop')).toHaveText([/Bird object\s*no/, /class Bird\s*no/, /class Animal\s*has describe/])
  await expect(objs.locator('.obj-class[data-class="Animal"] .obj-method.used')).toHaveText('describe()')
  await openExample(page, 'py-70-inheritance', 3)
  await stepForward(page, 3)
  await expect(objs.locator('.obj-class[data-class="Employee"] .obj-method.running')).toHaveText(/__init__\(\)\s*running/)
  await expect(objs.locator('.obj-class[data-class="Manager"] .obj-method.running')).toHaveText(/__init__\(\)\s*waiting/)
  await expect(objs.locator('.obj-self')).toHaveText('self in __init__()')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(objs.locator('.obj-note').first()).toContainText('super() starts the search in the parent class, and found __init__ in class Employee')
  await openExample(page, 'py-70-inheritance', 4)
  await stepForward(page, 5)
  await expect(objs.locator('.obj-note')).toHaveText([
    'isinstance(t, Triangle): True, Triangle is the class of the Triangle object.',
    'isinstance(t, Shape): True, the Triangle object is a Triangle, and Shape is a parent of Triangle.',
  ])
})

test('objects inside objects: what holds each object, and a change seen through the cart', async ({ page }) => {
  await page.goto('#/lesson/py-71-composition/examples')
  await stepForward(page, 5)
  const objs = page.locator('.viz-objects')
  await expect(objs.locator('.obj-inst[data-object="Car object"] .obj-attr')).toHaveText([/model\s*=\s*'Mini'/, /engine\s*=\s*→ Engine object/])
  await expect(objs.locator('.obj-inst[data-object="Engine object"] .obj-held')).toHaveText('Car object.engine')
  await openExample(page, 'py-71-composition', 2)
  await stepForward(page, 15)
  await expect(objs.locator('.obj-inst[data-object="Team object"] .obj-points')).toHaveText('→ Player 1, Player 2')
  await expect(objs.locator('.obj-inst[data-object="Player 1"] .obj-names')).toContainText('ana')
  await expect(objs.locator('.obj-inst[data-object="Player 2"] .obj-held')).toHaveText('Team object.players[1]')
  await openExample(page, 'py-71-composition', 4)
  await stepForward(page, 10)
  await expect(objs.locator('.obj-inst[data-object="Item object"] .obj-names')).toContainText('pen')
  await expect(objs.locator('.obj-inst[data-object="Item object"] .obj-held')).toHaveText('Cart object.items[0]')
  await expect(page.locator('.toutput')).toContainText('3')
})

test('the library system project opens', async ({ page }) => {
  await page.goto('#/project/py-u12-project')
  await expect(page.getByText('Library system').first()).toBeVisible()
})

test('the unit review mixes items from the classes unit', async ({ page }) => {
  await page.goto('#/unit-review/py-u12')
  await expect(page.locator('.box-label').first()).toContainText('unit review: classes and objects')
})
