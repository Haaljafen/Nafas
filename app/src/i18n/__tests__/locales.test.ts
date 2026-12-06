import ar from '../../../locales/ar.json';
import en from '../../../locales/en.json';

function keys(obj: object, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe('locales', () => {
  it('English and Arabic have the same keys', () => {
    expect(keys(ar).sort()).toEqual(keys(en).sort());
  });

  it('no empty strings', () => {
    const values = (o: object): unknown[] => Object.values(o).flatMap((v) => (v && typeof v === 'object' ? values(v) : [v]));
    [...values(en), ...values(ar)].forEach((v) => expect(typeof v === 'string' && v.trim().length > 0).toBe(true));
  });

  it('decision words are exactly Stay / Careful / Leave in English', () => {
    expect(en.decision.Stay).toBe('Stay');
    expect(en.decision.Careful).toBe('Careful');
    expect(en.decision.Leave).toBe('Leave');
  });

  it('Arabic decision words match the design', () => {
    expect([ar.decision.Stay, ar.decision.Careful, ar.decision.Leave]).toEqual(['ابقَ', 'احذر', 'غادر']);
  });

  it('every pollution class has a label', () => {
    for (const p of ['clean', 'dust', 'smoke', 'smell', 'stuffy'] as const) {
      expect(en.pollution[p]).toBeTruthy();
      expect(ar.pollution[p]).toBeTruthy();
    }
  });
});
