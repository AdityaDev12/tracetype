# Notes: handy modules (random, math, statistics)

From Learning Python, Chapter 5 (Numbers in Action: the math and random
tools), the Python docs for random and statistics, and runs in python3.
My own summary, for py-62.

## Key ideas
- `random.randint(a, b)` gives a whole number from a to b, both ends included
  (unlike range, which stops before the end).
- `random.choice(items)` picks one item of a list (or string).
- `random.shuffle(items)` mixes a list in place and gives back None.
- Random numbers are made from a starting number, the seed. `random.seed(7)`
  sets it, so the same "random" values come out every run. Great for testing
  and for lessons; leave it out in a real game.
- `statistics.mean(nums)` is the average; `statistics.median(nums)` the middle
  value after sorting (the mean of the two middle ones for an even count).
  mean gives a float when needed; median of whole numbers can be a whole number.
- `math.floor(x)` rounds down, `math.ceil(x)` rounds up, both to a whole
  number. Different from round(), which goes to the nearest.
- Python has no "import everything": each module is imported on its own line
  (or several with commas).

## Order to teach
1. randint with a seed, the knob on the seed. 2. choice. 3. mean and median.
4. floor and ceil (with a "how many boxes" story).

## Common beginner mistakes
- Thinking randint(1, 6) stops at 5 (it includes 6).
- Forgetting the seed and expecting the same output every run.
- Calling mean on an empty list (StatisticsError).
- Expecting `x = random.shuffle(items)` to give the new list (it is None).
- floor(-2.5) is -3, not -2 (down means toward minus).
