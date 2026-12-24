import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  locks: new Map(),
  sets: [],
  updates: [],
  failSet: false,
  failUpdate: false,
  counter: 0,
  customers: {},
}));

vi.mock('firebase/database', () => ({
  ref: (_db, path) => ({ path }),
  push: (r) => {
    fake.counter += 1;
    return { key: `apt${fake.counter}`, path: r.path };
  },
  set: async (r, value) => {
    if (fake.failSet) throw new Error('set-failed');
    fake.sets.push({ path: r.path, key: r.key, value });
  },
  update: async (r, value) => {
    if (fake.failUpdate) throw new Error('update-failed');
    fake.updates.push({ path: r.path, value });
  },
  remove: async () => {},
  get: async (r) => ({ val: () => (r.path.endsWith('/customers') ? fake.customers : null) }),
  runTransaction: async (r, fn) => {
    const cur = fake.locks.has(r.path) ? fake.locks.get(r.path) : null;
    const next = fn(cur);
    if (next === undefined) return { committed: false, snapshot: { val: () => cur } };
    if (next === null) fake.locks.delete(r.path);
    else fake.locks.set(r.path, next);
    return { committed: true, snapshot: { val: () => next } };
  },
}));

vi.mock('../APIFirebase/firebase', () => ({ database: {} }));

const { runConsoleAction } = await import('./consoleActions');
const { slotKey } = await import('./appointmentOps');

const clinicPath = (p) => `clinics/c1/${p}`;
const ctx = { clinicPath, clinicId: 'c1' };
const lockPath = (key) => `clinics/c1/slotLocks/${key}`;

beforeEach(() => {
  fake.locks.clear();
  fake.sets = [];
  fake.updates = [];
  fake.failSet = false;
  fake.failUpdate = false;
  fake.counter = 0;
  fake.customers = {};
});

describe('addAppointment', () => {
  const action = {
    type: 'addAppointment', name: 'سارة', phone: '0501234567', service: 'ليزر',
    date: '2026-12-28', time: '10:00 ص', branchId: 'b1', branchName: 'الفرع',
  };

  it('نجاح: ok:true والوقت محجوز للموعد', async () => {
    const res = await runConsoleAction(action, ctx);
    expect(res.ok).toBe(true);
    const key = slotKey('b1', '', '2026-12-28', '10:00 ص');
    expect(fake.locks.get(lockPath(key))?.appointmentId).toBe('apt1');
    const aptSet = fake.sets.find((s) => s.path.endsWith('/appointments'));
    expect(aptSet.value.slotKey).toBe(key);
  });

  it('بينعمل ملف زبون جديد وبيرتبط بالموعد إذا ما كان موجودًا', async () => {
    const res = await runConsoleAction({ ...action, name: 'سارة خالد' }, ctx);
    expect(res.ok).toBe(true);
    const customerSet = fake.sets.find((s) => s.path.endsWith('/customers'));
    expect(customerSet.value).toMatchObject({ firstName: 'سارة', lastName: 'خالد', phone: '0501234567' });
    const aptSet = fake.sets.find((s) => s.path.endsWith('/appointments'));
    expect(aptSet.value.customerId).toBe(customerSet.key);
  });

  it('ما بيتكرر ملف الزبون إذا الرقم موجود بصيغة ثانية', async () => {
    fake.customers = { cust1: { firstName: 'سارة', lastName: '', phone: '+972501234567' } };
    const res = await runConsoleAction(action, ctx);
    expect(res.ok).toBe(true);
    expect(fake.sets.some((s) => s.path.endsWith('/customers'))).toBe(false);
    const aptSet = fake.sets.find((s) => s.path.endsWith('/appointments'));
    expect(aptSet.value.customerId).toBe('cust1');
  });

  it('تعارض: ok:false مع كود، وبدون حفظ موعد', async () => {
    const key = slotKey('b1', '', '2026-12-28', '10:00 ص');
    fake.locks.set(lockPath(key), { appointmentId: 'other', at: 1 });
    const res = await runConsoleAction(action, ctx);
    expect(res).toMatchObject({ ok: false, code: 'slot_conflict' });
    expect(fake.sets).toEqual([]);
    expect(fake.locks.get(lockPath(key))?.appointmentId).toBe('other');
  });

  it('إذا فشل الحفظ بعد حجز الوقت، بيتحرر الوقت', async () => {
    fake.failSet = true;
    await expect(runConsoleAction(action, ctx)).rejects.toThrow('set-failed');
    expect(fake.locks.size).toBe(0);
  });
});

describe('updateAppointment', () => {
  const apt = {
    id: 'a1', name: 'سارة', branchId: 'b1', specialistId: 's1',
    date: '2026-12-28', time: '10:00 ص', status: 'confirmed', service: 'ليزر', history: [],
  };
  const oldKey = slotKey('b1', 's1', '2026-12-28', '10:00 ص');
  const newKey = slotKey('b1', 's1', '2026-12-29', '11:00 ص');
  const action = { type: 'updateAppointment', appointment: apt, date: '2026-12-29', time: '11:00 ص' };

  it('نقل ناجح: ok:true، slotKey جديد، القديم تحرر بعد الحفظ', async () => {
    fake.locks.set(lockPath(oldKey), { appointmentId: 'a1', at: 1 });
    const res = await runConsoleAction(action, ctx);
    expect(res.ok).toBe(true);
    expect(fake.updates[0].value).toMatchObject({ date: '2026-12-29', time: '11:00 ص', slotKey: newKey });
    expect(fake.locks.has(lockPath(oldKey))).toBe(false);
    expect(fake.locks.get(lockPath(newKey))?.appointmentId).toBe('a1');
  });

  it('تعارض: ok:false، وبدون تعديل، والوقت القديم بيضل', async () => {
    fake.locks.set(lockPath(oldKey), { appointmentId: 'a1', at: 1 });
    fake.locks.set(lockPath(newKey), { appointmentId: 'other', at: 1 });
    const res = await runConsoleAction(action, ctx);
    expect(res).toMatchObject({ ok: false, code: 'slot_conflict' });
    expect(fake.updates).toEqual([]);
    expect(fake.locks.get(lockPath(oldKey))?.appointmentId).toBe('a1');
  });

  it('إذا فشل التعديل، بيتحرر الوقت الجديد وبيضل القديم', async () => {
    fake.locks.set(lockPath(oldKey), { appointmentId: 'a1', at: 1 });
    fake.failUpdate = true;
    await expect(runConsoleAction(action, ctx)).rejects.toThrow('update-failed');
    expect(fake.locks.has(lockPath(newKey))).toBe(false);
    expect(fake.locks.get(lockPath(oldKey))?.appointmentId).toBe('a1');
  });
});
