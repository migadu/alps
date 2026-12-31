/**
 * Whether a sign-in name holds whitespace or a control character, anywhere
 * in it. No account signs in with such a name, and the server refuses one:
 * `CheckLoginName` in `login_name.go` draws the same line, character for
 * character, so that a form which lets a name through is not then told by the
 * server that the sign-in failed.
 *
 * A form says so and sends nothing. It does not tidy the name up either: what
 * is sent is what the user sees in the field.
 */
export function invalidLoginName(name: string): boolean {
  return /[\s\p{Cc}]/u.test(name);
}
