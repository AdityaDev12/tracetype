// Plain-word explanations of Python errors, shown under the real message.
// Written for someone in their first weeks of Python.

interface Rule {
  test: RegExp
  explain: (m: RegExpMatchArray) => string
}

const RULES: Rule[] = [
  { test: /^StopIteration/, explain: () => 'next() asked for one more value, but the generator (or map, zip...) has none left. It is used up. A for loop stops by itself instead.' },
  { test: /^Timeout/, explain: () => 'The code ran for too long and was stopped. Look for a loop that never ends.' },
  {
    test: /^NameError: name '(.+?)' is not defined\. Did you forget to import/,
    explain: (m) => `There is no ${m[1]} you can use on its own here. It lives in a module: add import ${m[1]} at the top, before you use it.`,
  },
  {
    test: /^ModuleNotFoundError: No module named '(.+?)'; '(.+?)' is not a package/,
    explain: (m) => `import takes a module name only, not ${m[1]}. Write import ${m[2]}, then use the dot when you need a name from it.`,
  },
  {
    test: /^ModuleNotFoundError: No module named '(.+?)'/,
    explain: (m) =>
      `Python found no module called ${m[1]}. Check the spelling (names are case sensitive). If it is your own file, it must be ${m[1]}.py next to your program. If it is a package, it may need pip install first.`,
  },
  {
    test: /^ImportError: cannot import name '(.+?)' from '(.+?)'/,
    explain: (m) => `The module ${m[2]} has no name ${m[1]} to copy out. Check the spelling, or use dir(${m[2]}) to list what it has.`,
  },
  {
    test: /^AttributeError: module '(.+?)' has no attribute '(.+?)'(?:\. Did you mean: '(.+?)'\?)?/,
    explain: (m) => `The module ${m[1]} has no name ${m[2]}.${m[3] ? ` Did you mean ${m[1]}.${m[3]}?` : ` Check the spelling, or list its names with dir(${m[1]}).`}`,
  },
  {
    test: /^NameError: name '(.+?)' is not defined(?:\. Did you mean: '(.+?)'\?)?/,
    explain: (m) =>
      m[2]
        ? `You used the name ${m[1]}, which does not exist. Did you mean ${m[2]}?`
        : `You used the name ${m[1]}, which does not exist yet. Check the spelling, or make it before this line. If it is text, it needs quotes.`,
  },
  {
    test: /^SyntaxError: unterminated string literal/,
    explain: () => 'A piece of text is missing its closing quote.',
  },
  { test: /^SyntaxError: '(.)' was never closed/, explain: (m) => `A ${m[1]} was opened but never closed.` },
  { test: /^SyntaxError: unmatched '(.)'/, explain: (m) => `There is a ${m[1]} with no matching opening bracket.` },
  {
    test: /^SyntaxError: invalid syntax\. Maybe you meant '==' or ':=' instead of '='\?/,
    explain: () => 'In a test, use == to compare. A single = stores a value and cannot be used in an if.',
  },
  { test: /^SyntaxError: 'elif' block follows an 'else' block/, explain: () => 'else must be the last part. Move the elif above the else.' },
  {
    test: /^SyntaxError: name capture '(.+?)' makes remaining patterns unreachable/,
    explain: (m) => `A plain name like ${m[1]} in a case matches anything, so the cases below it can never run. Compare with a value in quotes or a number, or use case _: last.`,
  },
  { test: /^SyntaxError: '(break|continue)' outside loop/, explain: (m) => `${m[1]} only works inside a for or while loop. Check its indentation.` },
  { test: /^SyntaxError: parameter without a default follows parameter with a default/, explain: () => 'In a def, the parameters with a default (name=value) must come after the ones without.' },
  { test: /^SyntaxError: positional argument follows keyword argument/, explain: () => 'In a call, the plain values come first and the name=value ones after them.' },
  { test: /^SyntaxError: 'return' outside function/, explain: () => 'return only works inside a def. Check that the line is indented under the function.' },
  { test: /^SyntaxError: expected ':'/, explain: () => 'This line needs a colon : at the end.' },
  { test: /^SyntaxError: invalid decimal literal/, explain: () => 'A name cannot start with a digit, and numbers cannot have letters in them.' },
  {
    test: /^SyntaxError: cannot assign to/,
    explain: () => 'The left side of = must be a plain name. Names cannot contain spaces or dashes.',
  },
  { test: /^SyntaxError: invalid syntax\. Perhaps you forgot a comma\?/, explain: () => 'Two values are next to each other. Did you forget a comma between them?' },
  { test: /^SyntaxError: multiple starred expressions in assignment/, explain: () => 'Only one name can have a * in front of it, because Python cannot tell how to share the rest between two.' },
  { test: /^SyntaxError/, explain: () => 'Python could not read this line. Check for a missing quote, bracket, comma or colon.' },
  { test: /^IndentationError: unexpected indent/, explain: () => 'This line starts with spaces it should not have.' },
  { test: /^IndentationError: expected an indented block/, explain: () => 'The line after a colon must be indented by 4 spaces.' },
  { test: /^IndentationError/, explain: () => 'The spaces at the start of a line do not line up with the lines around it.' },
  {
    test: /^TypeError: can only concatenate str \(not "(.+?)"\) to str/,
    explain: (m) => `You tried to join text with + to a ${m[1]}. Turn it into text first with str(), or use a comma in print.`,
  },
  {
    test: /^TypeError: unsupported operand type\(s\) for (.+?): '(.+?)' and '(.+?)'/,
    explain: (m) => `${m[1]} does not work between a ${m[2]} and a ${m[3]}.`,
  },
  {
    test: /^TypeError: can't multiply sequence by non-int of type '(.+?)'/,
    explain: (m) => `Text can only be repeated with * by a whole number, not by a ${m[1]}. Convert it with int() first.`,
  },
  { test: /^TypeError: object of type '(generator|map|filter|zip|enumerate)' has no len\(\)/, explain: (m) => `A ${m[1]} makes its items one at a time, so it does not know how many there are. Use len(list(...)) to count them.` },
  { test: /^TypeError: object of type 'NoneType' has no len\(\)/, explain: () => 'This name holds None, not a list. Did you store the result of append() or sort()? They change the list and give back None.' },
  { test: /^TypeError: object of type '(.+?)' has no len\(\)/, explain: (m) => `len() counts the items in text or a list. A ${m[1]} has no length.` },
  {
    test: /^TypeError: '(.+?)' not supported between instances of '(.+?)' and '(.+?)'/,
    explain: (m) => `${m[1]} cannot compare a ${m[2]} with a ${m[3]}. Convert one of them first, for example with int().`,
  },
  { test: /^TypeError: 'function' object is not iterable/, explain: () => 'Python wanted something with items (a list, text, range) but got a function. In map() and filter() the function comes first, then the items.' },
  { test: /^TypeError: '(.+?)' object is not iterable/, explain: (m) => `A for loop needs something with items to step through, like text or range(). A ${m[1]} has no items. Did you mean range(...)?` },
  { test: /^TypeError: 'float' object cannot be interpreted as an integer/, explain: () => 'range() only takes whole numbers. Use int() or // to get a whole number.' },
  {
    test: /^TypeError: (string|list|tuple) indices must be integers(?: or slices)?, not '?([^']+)'?/,
    explain: (m) =>
      m[2] === 'tuple'
        ? 'Inside [ ] a comma makes a pair of numbers. For a slice, use a colon: [0:3].'
        : `A position in a ${m[1]} must be a whole number, not a ${m[2]}. If it came from /, use // instead.`,
  },
  { test: /^TypeError: 'in <string>' requires string as left operand, not (\w+)/, explain: (m) => `in on text looks for text, but this is a ${m[1] === 'int' ? 'whole number' : m[1]}. Put it in quotes, or turn it into text with str().` },
  {
    test: /^TypeError: (?:cannot use '(.+?)' as a (dict key|set element) \()?unhashable type: '(.+?)'/,
    explain: (m) => `A ${m[3]} can change, so it cannot be ${m[2] === 'set element' ? 'an item of a set' : 'a dictionary key'}. Use something that never changes, like text, a number or a tuple.`,
  },
  { test: /^TypeError: cannot unpack non-iterable (\w+) object/, explain: (m) => `Unpacking needs something with items (a tuple, a list, text). ${m[1] === 'int' ? 'A whole number' : m[1] === 'float' ? 'A decimal number' : `A ${m[1]}`} is just one value.` },
  { test: /^TypeError: '(generator|map|filter|zip|enumerate)' object is not subscriptable/, explain: (m) => `A ${m[1]} makes its items one at a time and has no positions, so [ ] does not work on it. Turn it into a list first: list(...).` },
  { test: /^TypeError: '(set|dict_keys|dict_values|dict_items)' object is not subscriptable/, explain: (m) => (m[1] === 'set' ? 'A set has no positions, so [ ] does not work on it. Use in to check for an item, or sorted() to get a list.' : `${m[1].replace('dict_', '')}() gives a view with no positions. Wrap it in list() first.`) },
  { test: /^TypeError: 'tuple' object does not support item assignment/, explain: () => 'A tuple can never be changed. Make a new tuple, or use a list if the items must change.' },
  { test: /^TypeError: '(.+?)' object does not support item assignment/, explain: (m) => `A ${m[1]} can never be changed. Make a new one instead, for example with a method or with slices and +.` },
  {
    test: /^TypeError: (\w+)\(\) missing (\d+) required positional arguments?: (.+)/,
    explain: (m) => `The call to ${m[1]}() gave no value for ${m[3].replace(/'/g, '')}. Pass one value for each parameter in the def line.`,
  },
  {
    test: /^TypeError: (\w+)\(\) takes (\d+) positional arguments? but (\d+) (?:was|were) given/,
    explain: (m) => `${m[1]}() has ${m[2] === '0' ? 'no parameters' : `${m[2]} parameter${m[2] === '1' ? '' : 's'}`}, but the call passed ${m[3]} value${m[3] === '1' ? '' : 's'}. Pass exactly one value for each parameter.`,
  },
  { test: /^TypeError: (\w+)\(\) got an unexpected keyword argument '(.+?)'/, explain: (m) => `${m[1]}() has no parameter called ${m[2]}. Check the name before the = against the def line.` },
  { test: /^TypeError: (\w+)\(\) got multiple values for argument '(.+?)'/, explain: (m) => `${m[2]} got a value twice: once by position and once by name. Give each parameter one value.` },
  { test: /^TypeError: '(.+?)' object is not callable/, explain: (m) => `You put ( ) after something that is a ${m[1]}, not a function.` },
  { test: /^TypeError: can only concatenate list \(not "(.+?)"\) to list/, explain: (m) => `+ joins a list to another list, not to a ${m[1]}. Put the value in brackets, like [x], or use append(x).` },
  { test: /^TypeError: sequence item (\d+): expected str instance, (.+?) found/, explain: (m) => `join() only joins text. Item ${m[1]} is not text (its type is ${m[2]}), so turn each item into text with str() first.` },
  { test: /^TypeError: write\(\) argument must be str, not (\w+)/, explain: (m) => `write() only takes text, but this is ${m[1] === 'int' ? 'a whole number' : m[1] === 'float' ? 'a decimal number' : `a ${m[1]}`}. Turn it into text first with str() or an f-string.` },
  { test: /^TypeError: Object of type (\w+) is not JSON serializable/, explain: (m) => `JSON can hold dicts, lists, text, numbers, True, False and None, but not a ${m[1]}. Turn it into one of those first, for example a list.` },
  { test: /^TypeError/, explain: () => 'A value of the wrong type was used here.' },
  {
    test: /^UnboundLocalError: cannot access local variable '(.+?)'/,
    explain: (m) => `${m[1]} is stored somewhere in this function, so Python treats it as a local name in the whole function, and this line reads it before it has a value. Pass the value in as a parameter and return the new one.`,
  },
  { test: /^AssertionError: (.+)/, explain: (m) => `An assert check came out False, so Python stopped here. Its message says what was wrong: ${m[1]}` },
  { test: /^AssertionError/, explain: () => 'An assert check came out False, so Python stopped here. Add a message after a comma to say what went wrong.' },
  { test: /^FileNotFoundError: \[Errno 2\] No such file or directory: '(.+?)'/, explain: (m) => `There is no file called ${m[1]} in the folder. Check the spelling and the ending (.txt, .csv). Opening with "w" or "a" makes a new file instead.` },
  { test: /^(?:io\.)?UnsupportedOperation: not readable/, explain: () => 'This file was opened for writing ("w" or "a"), so it cannot be read. Open it again with "r" to read it.' },
  { test: /^(?:io\.)?UnsupportedOperation: not writable/, explain: () => 'This file was opened for reading, so it cannot be written. Open it with "w" or "a" to write.' },
  { test: /^ZeroDivisionError/, explain: () => 'You divided by zero, which has no answer.' },
  { test: /^ValueError: I\/O operation on closed file/, explain: () => 'The file was already closed (by close() or at the end of its with block). Read or write it before it is closed.' },
  { test: /^(?:json\.decoder\.)?JSONDecodeError: (.+?): line/, explain: (m) => `json could not read this text: ${m[1].toLowerCase()}. JSON text uses double quotes and no comma after the last item.` },
  { test: /^ValueError: Unknown format code '(.)' for object of type '(.+?)'/, explain: (m) => `The format :${m[1]} does not work on a ${m[2]}. Check that the value is a number, or convert it with float() first.` },
  {
    test: /^ValueError: too many values to unpack \(expected (\d+)(?:, got (\d+))?\)/,
    explain: (m) => `There are ${m[2] ? `${m[2]} values` : 'more values'} but only ${m[1]} name${m[1] === '1' ? '' : 's'} to put them in. Add names, or collect the rest with a *name.`,
  },
  {
    test: /^ValueError: not enough values to unpack \(expected (\d+), got (\d+)\)/,
    explain: (m) => `There ${m[2] === '1' ? 'is only 1 value' : `are only ${m[2]} values`} for ${m[1]} names. Each name needs one value.`,
  },
  { test: /^ValueError: invalid literal for int\(\)/, explain: () => 'int() can only turn text made of digits into a number.' },
  { test: /^ValueError: could not convert string to float/, explain: () => 'float() can only turn text that looks like a number (such as 3.5) into a number.' },
  { test: /^ValueError: list\.(remove|index)\(x\): x not in list/, explain: (m) => `${m[1]}() looks for that value, and it is not in the list. Check with in first.` },
  { test: /^ValueError: (max|min)\(\) iterable argument is empty/, explain: (m) => `${m[1]}() needs at least one item, but the list is empty.` },
  { test: /^ValueError: empty separator/, explain: () => 'split() needs something to cut at, and "" is empty. Use split() with nothing inside to cut at spaces.' },
  { test: /^ValueError/, explain: () => 'The type is right, but the value cannot be used here.' },
  { test: /^IndexError: pop from empty list/, explain: () => 'The list is empty, so there is nothing to pop.' },
  { test: /^IndexError: pop index out of range/, explain: () => 'pop(i) needs a position that exists in the list. Positions start at 0.' },
  { test: /^IndexError: list assignment index out of range/, explain: () => 'You can only change a position that already exists. To add a new item at the end, use append().' },
  { test: /^IndexError/, explain: () => 'You asked for a position that does not exist. Positions start at 0.' },
  { test: /^KeyError: (.+)/, explain: (m) => `The dictionary has no key ${m[1]}. Check the spelling and the case, or test with in first.` },
  { test: /^RuntimeError: dictionary changed size during iteration/, explain: () => 'Keys were added or removed while a loop was going over the same dictionary. Loop over a copy instead, like list(d).' },
  {
    test: /^AttributeError: 'tuple' object has no attribute '(append|remove|insert|pop|sort|extend|clear|reverse)'/,
    explain: (m) => `A tuple can never be changed, so it has no ${m[1]}. Use a list if the items must change.`,
  },
  { test: /^AttributeError: 'dict' object has no attribute 'append'/, explain: () => 'A dictionary has no append. Add a pair by storing a value under a key: d[key] = value.' },
  { test: /^AttributeError: 'dict' object has no attribute 'add'/, explain: () => 'This is a dictionary, not a set. Note that {} on its own makes an empty dictionary: use set() for an empty set.' },
  {
    test: /^AttributeError: '(?:builtin_function_or_method|method)' object has no attribute/,
    explain: () => 'This name holds a method itself, not its result. Did you forget the ( ) when you called it?',
  },
  { test: /^AttributeError: 'list' object has no attribute 'join'/, explain: () => 'Lists have no join. join belongs to the separator text, with the list inside the brackets: " ".join(words).' },
  {
    test: /^AttributeError: 'NoneType' object has no attribute '(.+?)'/,
    explain: (m) => `This name holds None, not a list, so it has no ${m[1]}. Did you store the result of append() or sort()? They change the list and give back None.`,
  },
  {
    test: /^AttributeError: '(.+?)' object has no attribute '(.+?)'(?:\. Did you mean: '(.+?)'\?)?/,
    explain: (m) => `A ${m[1]} has no ${m[2]}.${m[3] ? ` Did you mean ${m[3]}?` : ''}`,
  },
  {
    test: /^EOFError/,
    explain: () => 'input() asked for an answer, but there were no typed answers left. Add one more line in the typed answers box.',
  },
  {
    test: /^OSError: \[Errno 29\]/,
    explain: () => 'input() cannot be used in these exercises. Put the value in a variable instead.',
  },
]

export function explainPythonError(message: string): string | null {
  for (const r of RULES) {
    const m = message.match(r.test)
    if (m) return r.explain(m)
  }
  return null
}
