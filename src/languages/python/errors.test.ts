import { describe, expect, it } from 'vitest'
import { explainPythonError } from './errors.ts'

// Messages below are the real ones from Python 3.14 (checked with python3).
describe('explainPythonError', () => {
  it('explains a NameError with a suggestion', () => {
    expect(explainPythonError("NameError: name 'scroe' is not defined. Did you mean: 'score'?")).toBe(
      'You used the name scroe, which does not exist. Did you mean score?',
    )
  })

  it('explains a NameError without a suggestion', () => {
    expect(explainPythonError("NameError: name 'blue' is not defined")).toMatch(/If it is text, it needs quotes/)
  })

  it('explains file errors (Unit 10)', () => {
    expect(explainPythonError("FileNotFoundError: [Errno 2] No such file or directory: 'score.txt'")).toMatch(/no file called score\.txt/)
    expect(explainPythonError('io.UnsupportedOperation: not readable')).toMatch(/opened for writing/)
    expect(explainPythonError('io.UnsupportedOperation: not writable')).toMatch(/opened for reading/)
    expect(explainPythonError('ValueError: I/O operation on closed file.')).toMatch(/already closed/)
    expect(explainPythonError('TypeError: write() argument must be str, not int')).toMatch(/only takes text, but this is a whole number/)
    expect(explainPythonError('json.decoder.JSONDecodeError: Expecting property name enclosed in double quotes: line 1 column 2 (char 1)')).toMatch(/double quotes/)
    expect(explainPythonError('TypeError: Object of type set is not JSON serializable')).toMatch(/not a set/)
  })

  it('explains common syntax errors', () => {
    expect(explainPythonError('SyntaxError: invalid decimal literal')).toMatch(/cannot start with a digit/)
    expect(explainPythonError("SyntaxError: '(' was never closed")).toBe('A ( was opened but never closed.')
    expect(explainPythonError('SyntaxError: unterminated string literal (detected at line 1)')).toMatch(/closing quote/)
  })

  it('explains a timeout', () => {
    expect(explainPythonError('Timeout: stopped after 5000 steps')).toMatch(/loop/)
  })

  it('explains input() in the browser', () => {
    expect(explainPythonError('OSError: [Errno 29] I/O error')).toMatch(/input\(\)/)
  })

  it('explains string mistakes from Unit 4', () => {
    expect(explainPythonError("TypeError: string indices must be integers, not 'tuple'")).toMatch(/colon/)
    expect(explainPythonError('TypeError: list indices must be integers or slices, not float')).toMatch(/not a float/)
    expect(explainPythonError("TypeError: 'str' object does not support item assignment")).toMatch(/never be changed/)
    expect(explainPythonError("TypeError: 'in <string>' requires string as left operand, not int")).toMatch(/whole number. Put it in quotes/)
    expect(explainPythonError("ValueError: Unknown format code 'f' for object of type 'str'")).toMatch(/:f does not work on a str/)
  })

  it('returns null for something unknown', () => {
    expect(explainPythonError('SomethingNew: hm')).toBeNull()
  })

  it('explains list errors in plain words', () => {
    expect(explainPythonError('ValueError: list.remove(x): x not in list')).toMatch(/^remove\(\) looks for that value/)
    expect(explainPythonError('ValueError: list.index(x): x not in list')).toMatch(/^index\(\)/)
    expect(explainPythonError('IndexError: pop from empty list')).toMatch(/empty/)
    expect(explainPythonError('IndexError: pop index out of range')).toMatch(/pop\(i\)/)
    expect(explainPythonError('IndexError: list assignment index out of range')).toMatch(/append\(\)/)
    expect(explainPythonError("AttributeError: 'NoneType' object has no attribute 'append'")).toMatch(/holds None/)
    expect(explainPythonError('TypeError: can only concatenate list (not "int") to list')).toMatch(/\[x\]/)
    expect(explainPythonError('TypeError: sequence item 0: expected str instance, int found')).toBe("join() only joins text. Item 0 is not text (its type is int), so turn each item into text with str() first.")
    expect(explainPythonError('ValueError: max() iterable argument is empty')).toMatch(/^max\(\) needs/)
    expect(explainPythonError("TypeError: object of type 'NoneType' has no len()")).toMatch(/holds None/)
    expect(explainPythonError("AttributeError: 'list' object has no attribute 'sorted'. Did you mean: 'sort'?")).toBe('A list has no sorted. Did you mean sort?')
    expect(explainPythonError("AttributeError: 'builtin_function_or_method' object has no attribute 'append'")).toMatch(/forget the \( \)/)
    expect(explainPythonError("NameError: name 'copy' is not defined. Did you forget to import 'copy'?")).toMatch(/^There is no copy/)
    expect(explainPythonError("AttributeError: 'list' object has no attribute 'join'")).toMatch(/separator/)
    expect(explainPythonError('ValueError: empty separator')).toMatch(/split\(\)/)
    expect(explainPythonError('IndexError: list index out of range')).toMatch(/Positions start at 0/)
  })

  it('explains tuple, dict and set errors in plain words', () => {
    expect(explainPythonError('ValueError: too many values to unpack (expected 2, got 3)')).toMatch(/^There are 3 values but only 2 names/)
    expect(explainPythonError('ValueError: too many values to unpack (expected 2)')).toMatch(/^There are more values but only 2 names/)
    expect(explainPythonError('ValueError: not enough values to unpack (expected 3, got 2)')).toMatch(/only 2 values for 3 names/)
    expect(explainPythonError('TypeError: cannot unpack non-iterable int object')).toMatch(/A whole number is just one value/)
    expect(explainPythonError("TypeError: cannot use 'list' as a dict key (unhashable type: 'list')")).toMatch(/cannot be a dictionary key/)
    expect(explainPythonError("TypeError: cannot use 'list' as a set element (unhashable type: 'list')")).toMatch(/an item of a set/)
    expect(explainPythonError("TypeError: unhashable type: 'list'")).toMatch(/dictionary key/)
    expect(explainPythonError("TypeError: 'set' object is not subscriptable")).toMatch(/no positions/)
    expect(explainPythonError("TypeError: 'dict_keys' object is not subscriptable")).toMatch(/list\(\) first/)
    expect(explainPythonError("TypeError: 'tuple' object does not support item assignment")).toMatch(/new tuple/)
    expect(explainPythonError("AttributeError: 'tuple' object has no attribute 'append'")).toMatch(/so it has no append/)
    expect(explainPythonError("KeyError: 'b'")).toMatch(/no key 'b'. Check the spelling/)
    expect(explainPythonError('RuntimeError: dictionary changed size during iteration')).toMatch(/list\(d\)/)
    expect(explainPythonError('SyntaxError: multiple starred expressions in assignment')).toMatch(/Only one name/)
    expect(explainPythonError("AttributeError: 'dict' object has no attribute 'add'")).toMatch(/set\(\)/)
  })

  it('explains function call mistakes from Unit 7', () => {
    expect(explainPythonError("TypeError: area() missing 1 required positional argument: 'h'")).toBe(
      'The call to area() gave no value for h. Pass one value for each parameter in the def line.',
    )
    expect(explainPythonError('TypeError: area() takes 2 positional arguments but 3 were given')).toMatch(/has 2 parameters, but the call passed 3 values/)
    expect(explainPythonError('TypeError: hello() takes 0 positional arguments but 1 was given')).toMatch(/has no parameters, but the call passed 1 value\./)
    expect(explainPythonError("TypeError: area() got an unexpected keyword argument 'hight'")).toMatch(/no parameter called hight/)
    expect(explainPythonError("TypeError: f() got multiple values for argument 'a'")).toMatch(/a got a value twice/)
    expect(explainPythonError("UnboundLocalError: cannot access local variable 'count' where it is not associated with a value")).toMatch(/^count is stored somewhere in this function/)
    expect(explainPythonError('SyntaxError: parameter without a default follows parameter with a default')).toMatch(/must come after/)
    expect(explainPythonError("SyntaxError: 'return' outside function")).toMatch(/inside a def/)
  })

  it('explains the errors of lazy tools and generators', () => {
    expect(explainPythonError("TypeError: 'zip' object is not subscriptable")).toContain('no positions')
    expect(explainPythonError("TypeError: object of type 'generator' has no len()")).toContain('len(list(...))')
    expect(explainPythonError("TypeError: 'function' object is not iterable")).toContain('the function comes first')
    expect(explainPythonError('StopIteration')).toContain('used up')
  })

  it('explains a failed assert', () => {
    expect(explainPythonError('AssertionError: total should be 10')).toContain('total should be 10')
    expect(explainPythonError('AssertionError')).toContain('came out False')
  })
})

describe('module errors (Unit 11)', () => {
  it('explains a missing import, a missing module and a missing name', () => {
    expect(explainPythonError("NameError: name 'math' is not defined. Did you forget to import 'math'?")).toMatch(/add import math at the top/)
    expect(explainPythonError("ModuleNotFoundError: No module named 'Math'")).toMatch(/no module called Math\. Check the spelling/)
    expect(explainPythonError("ModuleNotFoundError: No module named 'math.sqrt'; 'math' is not a package")).toMatch(/Write import math/)
    expect(explainPythonError("ImportError: cannot import name 'squareroot' from 'math'")).toMatch(/has no name squareroot to copy out/)
    expect(explainPythonError("AttributeError: module 'random' has no attribute 'randit'. Did you mean: 'randint'?")).toMatch(/Did you mean random\.randint\?/)
    expect(explainPythonError("AttributeError: module 'math' has no attribute 'squareroot'")).toMatch(/dir\(math\)/)
  })
})
