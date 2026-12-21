import { isTyping, keyName } from './key-names';

describe('keyName', () => {
  it('names a pressed key the way the bindings do', () => {
    expect(
      ['w', 'W', ' ', 'ArrowUp', 'Control', '/', '?'].map(keyName),
    ).toEqual([
      'W',
      'W',
      'SPACE',
      'UP',
      'CTRL',
      'FORWARD_SLASH',
      'FORWARD_SLASH',
    ]);
  });
});

describe('isTyping', () => {
  const input = (type: string) =>
    Object.assign(document.createElement('input'), { type });

  it('leaves the keyboard to a field someone writes in', () => {
    expect(isTyping(document.createElement('textarea'))).toBe(true);
    expect(isTyping(input('text'))).toBe(true);
  });

  it('keeps it for the game anywhere else', () => {
    expect(isTyping(null)).toBe(false);
    expect(isTyping(input('checkbox'))).toBe(false);
    expect(isTyping(document.createElement('button'))).toBe(false);
  });
});
