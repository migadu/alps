import { css } from 'lit';

/**
 * A tick box: the browser's own, unless a theme draws one.
 *
 * A theme that sets --checkbox-appearance to none draws every tick box from
 * its tokens: the field's edge (--input-border-width, --input-border-color)
 * and ground, --checkbox-size, --checkbox-radius, and when ticked the accent
 * fill with --checkbox-tick on it, an image. --checkbox-disabled-opacity dims
 * one that cannot be changed. With the browser's appearance, which is the
 * default, the edge, ground and tick are not drawn, and the box looks as the
 * browser draws it.
 *
 * Every rule is in :where(), so a component's own rule for its boxes (a
 * size, a margin, a dimmed box in a list row) wins over these. Under forced
 * colors the browser draws the box again, in the system's colours: a ground
 * and an image of a tick are not shown there.
 */
export const checkboxStyles = css`
  :where(input[type='checkbox']) {
    appearance: var(--checkbox-appearance, auto);
    inline-size: var(--checkbox-size, auto);
    block-size: var(--checkbox-size, auto);
    flex: none;
    box-sizing: border-box;
    border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
    border-radius: var(--checkbox-radius, var(--radius-xs, 2px));
    background: var(--alps-input-bg, var(--bg-primary, #ffffff)) center / 100% 100% no-repeat;
  }

  :where(input[type='checkbox']:checked) {
    background-color: var(--accent-fill, var(--accent-color, #005A9E));
    background-image: var(--checkbox-tick, url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5' fill='none' stroke='%23ffffff' stroke-width='3'/%3E%3C/svg%3E"));
  }

  :where(input[type='checkbox']:disabled) {
    opacity: var(--checkbox-disabled-opacity, 1);
  }

  @media (forced-colors: active) {
    :where(input[type='checkbox']) {
      appearance: auto;
    }
  }
`;
