/** `KeyboardEvent.key` values that are not simply the letter, as the names `KeyBindings` uses. */
const NAMED: Readonly<Record<string, string>> = {
  ' ': 'SPACE',
  Enter: 'ENTER',
  Shift: 'SHIFT',
  Control: 'CTRL',
  '/': 'FORWARD_SLASH',
  '?': 'FORWARD_SLASH',
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
};

/** The name a pressed key goes by in `KeyBindings`: `'W'`, `'SPACE'`, `'UP'`. */
export function keyName(key: string): string {
  return NAMED[key] ?? key.toUpperCase();
}

/** Input types that are pressed, not typed into. */
const BUTTONS = new Set([
  'button',
  'checkbox',
  'radio',
  'range',
  'submit',
  'reset',
  'color',
  'file',
]);

/** Whether the keyboard belongs to `element` while it has focus: the chat, a form. */
export function isTyping(element: Element | null): boolean {
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) return !BUTTONS.has(element.type);
  return element instanceof HTMLElement && element.isContentEditable === true;
}
