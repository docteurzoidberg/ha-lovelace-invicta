import { describe, expect, it } from 'vitest';

import { InvictaFonticaCard } from './invicta-fontica-card';

describe('invicta-fontica-card', () => {
  it('is defined as a custom element', () => {
    expect(customElements.get('invicta-fontica-card')).toBe(InvictaFonticaCard);
  });

  it('is listed in the dashboard card picker', () => {
    expect(window.customCards).toContainEqual(expect.objectContaining({ type: 'invicta-fontica-card' }));
  });

  it('rejects a missing configuration', () => {
    const card = new InvictaFonticaCard();
    expect(() => card.setConfig(undefined as never)).toThrow('Invalid configuration');
  });
});
