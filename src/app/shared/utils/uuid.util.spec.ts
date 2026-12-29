import { randomUuid } from './uuid.util';

describe('randomUuid', () => {
  it('gives a valid v4 id without crypto.randomUUID', () => {
    const native = Object.getOwnPropertyDescriptor(crypto, 'randomUUID');
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      const id = randomUuid();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(randomUuid()).not.toBe(id);
    } finally {
      if (native) Object.defineProperty(crypto, 'randomUUID', native);
      else delete (crypto as { randomUUID?: unknown }).randomUUID;
    }
  });
});
