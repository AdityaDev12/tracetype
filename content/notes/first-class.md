# Notes: your first class

From Learning Python, Chapter 27 (Class Coding Basics: classes make
instances, instance attributes through self) and Chapter 28 (Step 1: Making
Instances, coding constructors). My own summary, for py-67.

## Key ideas
- A class is a plan for a new type of object. The `class` line makes a class
  object and gives it a name, the way def makes a function.
- Calling the class like a function, `Dog("Rex")`, makes a new object (an
  instance) of that class. Every call makes another, separate object.
- `__init__` is a method Python runs by itself right after making the new
  object. Its job is to fill the object in.
- `self` is the first parameter of `__init__`. It points at the new object.
  `self.name = name` makes an attribute called name inside that object. The
  values in the brackets of `Dog("Rex")` go to the parameters after self.
- An attribute is a name that lives inside one object. You read it with the
  dot: `rex.name`. Each object has its own attributes, so two dogs can have
  different names.
- Each object remembers its class. type(rex) is the Dog class.
- Class names start with a capital letter by habit (Dog, BankAccount).

## Order to teach
1. A class with __init__ and one attribute, one object. 2. self is the new
object. 3. Two objects from one class with different values. 4. Several
attributes, reading and changing one from outside.

## Common beginner mistakes
- Leaving out self in `def __init__(name):` (TypeError: takes 1 positional
  argument but 2 were given).
- Writing `name = name` instead of `self.name = name`, so nothing is stored
  in the object (AttributeError later).
- Spelling it `__int__` or `_init_`, so it never runs (TypeError: Dog() takes
  no arguments).
- Passing the wrong number of values to the class call.
