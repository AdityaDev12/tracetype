# Notes: return values

Source chapters read: Learning Python, "Function Basics" (return sends a
result back) and "The Benchmarking Interlude" (function gotchas: functions
without returns). My own summary, for py-39.

## Key ideas
- `return value` ends the call at once and sends the value back. The call
  expression `add(2, 3)` then stands for that value, so it can be stored,
  printed, or used in more math: `add(2, 3) * 10`.
- print shows text on the screen; return hands a value to the code that
  called. A function that only prints gives the caller nothing to work with.
- With no return (or a bare `return`) the call gives back None. Storing or
  printing that result shows None: a common surprise.
- return stops the function, so lines after it in the same block never run.
  An early return inside an if is a clean way to handle a special case first.
- A function can have several return lines; the first one reached wins.
- A function that returns can be used in an if test or inside another call.

## Order to teach
1. return a value and store it. 2. Use the call in an expression.
3. print vs return. 4. None by default. 5. Early return in an if.

## Common beginner mistakes
- Printing inside the function and then using the result (None).
- Code after return that never runs.
- Return inside a loop on the first round by accident (indent).
- Forgetting to store or use the returned value.
