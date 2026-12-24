import { describe, expect, it } from 'vitest';
import { cleanLocation, mapsLink } from './location';

describe('cleanLocation', () => {
  it('keeps valid pin and address', () => {
    expect(cleanLocation({ lat: 31.25181, lng: 34.7913, address: ' بئر السبع ' }))
      .toEqual({ lat: 31.25181, lng: 34.7913, address: 'بئر السبع' });
  });
  it('rejects missing or out-of-range coordinates', () => {
    expect(cleanLocation(null)).toBeNull();
    expect(cleanLocation({ lat: 999, lng: 34 })).toBeNull();
    expect(cleanLocation({ lat: 'x', lng: 34 })).toBeNull();
  });
  it('builds a maps link only for a real pin', () => {
    expect(mapsLink({ lat: 31.25, lng: 34.79 })).toContain('31.25,34.79');
    expect(mapsLink(null)).toBe('');
  });
});
