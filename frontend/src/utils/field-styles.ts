import { css } from 'lit';

/**
 * The field itself, as alps-input and alps-textarea draw it: its edge,
 * corners and ground, its type, its focus ring, its invalid and disabled
 * states, and the line that says why it is invalid. Each gives its control
 * the class `field`, and sets only its own size and padding.
 *
 * One sheet, so that a theme's field tokens (--input-border-width,
 * --input-border-color, --input-radius, --alps-input-bg, --input-font-size)
 * reach every field alike: a copy of these rules misses the next token added
 * to them.
 */
export const fieldStyles = css`
  .field {
    box-sizing: border-box;
    background: var(--alps-input-bg, var(--bg-primary, #ffffff));
    border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
    border-radius: var(--input-radius, 6px);
    color: var(--text-primary, #111827);
    font-family: var(--font-base, 'Inter', sans-serif);
    font-size: var(--input-font-size, 14px);
    outline: none;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .field::placeholder {
    color: var(--text-muted, #9ca3af);
  }

  .field[aria-invalid='true'] {
    border-color: var(--error, #ef4444);
  }

  /* As alps-select shows a field that cannot be changed. */
  .field:disabled {
    background: var(--bg-tertiary, #f3f4f6);
    cursor: not-allowed;
    opacity: 0.7;
  }

  /* The transparent outline paints nothing here; forced colors, which drop
     the border colour and the shadow, give it a system colour. */
  .field:focus {
    border-color: var(--accent-color, #005A9E);
    box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
    outline: 2px solid transparent;
  }

  .field-error {
    color: var(--error-text, var(--text-primary));
    font-size: 13px;
    margin-block: 4px 0;
    overflow-wrap: anywhere;
  }
`;
