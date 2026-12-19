# Notes: inheritance

From Learning Python, Chapter 27 (Classes Are Customized by Inheritance),
Chapter 28 (Steps 4 and 5: Customizing Behavior by Subclassing, Customizing
Constructors, the good way to augment a method) and Chapter 29 (Class Coding
Details: Inheritance, attribute tree construction, specializing inherited
methods). My own summary, for py-70.

## Key ideas
- `class Cat(Animal):` makes Cat a subclass (child) of Animal, the parent.
  A Cat object gets every method and class attribute of Animal for free.
- Looking up `tom.speak` searches: the object itself, then its class Cat,
  then the parent Animal, and stops at the first place that has the name.
  This is the lookup path. If nothing has it: AttributeError.
- Overriding: if Cat defines its own speak, the search finds Cat's first, so
  Animal's speak is not used for cats. Other animals still use Animal's.
- `super().__init__(name)` inside the child's __init__ runs the parent's
  __init__ on the same object, so the parent's attributes get set. Then the
  child adds its own. super() starts the search in the parent class.
- `isinstance(tom, Cat)` and `isinstance(tom, Animal)` are both True: a cat
  is an animal. `type(tom)` is only Cat.
- Use inheritance for "is a" (a cat is an animal).

## Order to teach
1. A child class with no body of its own (pass) still works. 2. A child adds
a new method. 3. Overriding a method. 4. super().__init__ to add an
attribute. 5. isinstance.

## Common beginner mistakes
- Writing a child __init__ and forgetting super().__init__, so the parent's
  attributes are missing (AttributeError).
- Writing `super.__init__(name)` without the brackets after super.
- Passing self twice: `super().__init__(self, name)` (TypeError).
- Expecting type(tom) == Animal to be True; use isinstance.
