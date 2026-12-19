# Notes: methods

From Learning Python, Chapter 27 (Class Coding Basics: methods and self) and
Chapter 28 (Step 2: Adding Behavior Methods). Also Chapter 26 (method calls
pass the object as the first argument). My own summary, for py-68.

## Key ideas
- A method is a def inside a class. Every object of the class can use it.
- When you call `acct.deposit(50)`, Python finds deposit in the class and
  calls it with self = acct (the object before the dot) and amount = 50.
  It is the same as `Account.deposit(acct, 50)`.
- Inside the method, self.balance reads or changes that one object's
  attribute. Calling the method on another object changes that one instead.
- Some methods change the object (deposit adds to self.balance) and give back
  nothing (None). Some give back a value and change nothing (a method that
  works out an area). Some do both.
- A method can call another method of the same object through self:
  `self.add(x)`.
- The methods live once in the class; the data lives in each object.

## Order to teach
1. A method that gives back a value. 2. A method that changes the object.
3. The same method on two objects: self is each one in turn. 4. A method that
calls another through self.

## Common beginner mistakes
- Forgetting self in the def (TypeError: takes 0 positional arguments but 1
  was given).
- Using a name without self inside a method: `balance += amount` instead of
  `self.balance += amount` (UnboundLocalError or NameError).
- Forgetting the brackets on a call: `acct.deposit` does not run it.
- Printing the result of a method that only changes the object (None).
