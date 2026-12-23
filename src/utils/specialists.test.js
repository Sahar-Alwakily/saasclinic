import { describe, expect, it } from 'vitest';
import {
  isSpecialist, ownerBackfillPatch, specialistLabel, specialistsForBranch, specialistsFrom,
} from './specialists';

const owner = { id: 'o1', name: 'أميرة', role: 'admin', category: 'all', branch: 'b1', isSpecialist: true };
const worker = { id: 'w1', name: 'سارة', role: 'worker', category: 'laser', branch: 'b1' };
const worker2 = { id: 'w2', name: 'لينا', role: 'worker', category: 'beauty', branch: 'b2' };

describe('specialists', () => {
  it('صاحبة العيادة مختصة وبتطلع أول وحدة مع (أنا)', () => {
    const list = specialistsFrom([worker, owner, worker2]);
    expect(list.map((u) => u.id)).toEqual(['o1', 'w1', 'w2']);
    expect(specialistLabel(owner)).toBe('أميرة (أنا)');
    expect(specialistLabel(worker)).toBe('سارة');
  });

  it('صاحبة عيادة قديمة بدون isSpecialist بتضل مختصة', () => {
    expect(isSpecialist({ id: 'o', role: 'admin' })).toBe(true);
  });

  it('إطفاء «أنا بعمل الجلسات» بيخفيها، والدعم مو مختصة', () => {
    expect(isSpecialist({ ...owner, isSpecialist: false })).toBe(false);
    expect(specialistsFrom([{ ...owner, isSpecialist: false }, worker]).map((u) => u.id)).toEqual(['w1']);
    expect(isSpecialist({ id: 's', role: 'support' })).toBe(false);
    expect(isSpecialist(null)).toBe(false);
  });

  it('صاحبة العيادة بكل الفروع والموظفة بفرعها بس', () => {
    const users = [owner, worker, worker2];
    expect(specialistsForBranch(users, 'b2').map((u) => u.id)).toEqual(['o1', 'w2']);
    expect(specialistsForBranch(users, 'b1').map((u) => u.id)).toEqual(['o1', 'w1']);
  });
});

describe('ownerBackfillPatch', () => {
  const branches = [{ id: 'b9', name: 'فرع' }, { id: 'b1', name: 'الرئيسي', isDefault: true }];

  it('بيعبّي الناقص بس وبيختار الفرع الرئيسي', () => {
    expect(ownerBackfillPatch({ id: 'o', role: 'admin' }, branches))
      .toEqual({ category: 'all', branch: 'b1', isSpecialist: true });
    expect(ownerBackfillPatch({ id: 'o', role: 'admin', category: 'laser' }, branches))
      .toEqual({ branch: 'b1', isSpecialist: true });
  });

  it('ما بيعبّي بدون فرع، ولا بيغيّر إطفاء صريح، ولا بيلمس الموظفة', () => {
    expect(ownerBackfillPatch({ id: 'o', role: 'admin' }, [])).toBeNull();
    expect(ownerBackfillPatch({ ...owner, isSpecialist: false }, branches)).toBeNull();
    expect(ownerBackfillPatch(worker, branches)).toBeNull();
    expect(ownerBackfillPatch(owner, branches)).toBeNull();
  });
});
