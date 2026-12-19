# Notes: objects inside objects

From Learning Python, Chapter 31 (Designing with Classes: OOP and
Inheritance, "Is-a" Relationships; OOP and Composition, "Has-a"
Relationships). My own summary, for py-71.

## Key ideas
- Composition: an object keeps other objects in its attributes. A Team has
  players, a Cart has items. This is "has a".
- Inheritance is "is a": a Goalkeeper is a Player. Composition is "has a": a
  Team has Players. Ask which sentence is true to choose.
- An attribute can hold one object (`self.engine = Engine()`) or a list of
  objects (`self.items = []`, then append).
- The outer object's methods do their work by asking the inner objects:
  a Cart's total() adds up `item.price` for each item in self.items.
- The inner objects are the same objects, not copies. A change to one item
  through another name shows inside the cart too (refs from Unit 5).
- Start each object's list in __init__ (`self.items = []`), never as a class
  attribute, or every object shares one list.
- Chains of dots read through the layers: `cart.items[0].name`.

## Order to teach
1. One object inside another. 2. A list of objects in an attribute, added by
a method. 3. A method that loops over the inner objects. 4. Has a or is a:
choosing.

## Common beginner mistakes
- Making the list a class attribute (`items = []` in the class body), so all
  carts share it.
- Using inheritance for "has a" (class Cart(Item)).
- Storing names or text instead of the objects, then trying `.price` on a
  str (AttributeError).
- Forgetting `self.` in front of the list inside a method.
