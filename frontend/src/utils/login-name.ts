/**
 * `name` without the whitespace around it, which a paste or a phone's keyboard
 * leaves there. `TrimLoginName` in `login_name.go` drops the same characters:
 * those of `\s`, and the next line (U+0085), which is whitespace to Go alone.
 */
export function trimLoginName(name: string): string {
  return name.replace(/^[\s\u0085]+|[\s\u0085]+$/gu, '');
}

/**
 * Whether a sign-in name holds whitespace or a control character, anywhere
 * in it. No account signs in with such a name, and the server refuses one:
 * `CheckLoginName` in `login_name.go` draws the same line, character for
 * character, so that a form which lets a name through is not then told by the
 * server that the sign-in failed.
 *
 * A form trims the name first ({@link trimLoginName}). Whitespace inside it is
 * for the user to correct: the form says so and sends nothing.
 */
export function invalidLoginName(name: string): boolean {
  return /[\s\p{Cc}]/u.test(name);
}
