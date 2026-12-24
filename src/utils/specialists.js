// المختصين = صاحب المحل (إذا بيعمل جلسات) + الموظفين.
// صاحب المحل القديم ما عنده isSpecialist أصلاً، فغيابه يعني «بيعمل جلسات»
// حتى ما تختفي من القوائم؛ الإطفاء الصريح isSpecialist:false هو اللي بيخفيها.

export function isOwner(user) {
  return user?.role === 'admin';
}

export function isSpecialist(user) {
  if (!user || user.isSpecialist === false) return false;
  return user.role !== 'support';
}

export function specialistLabel(user) {
  const name = user?.name || 'مختص';
  return isOwner(user) ? `${name} (أنا)` : name;
}

export function sortSpecialists(list) {
  return [...(list || [])].sort((a, b) => {
    if (isOwner(a) !== isOwner(b)) return isOwner(a) ? -1 : 1;
    return String(a?.name || '').localeCompare(String(b?.name || ''), 'ar');
  });
}

export function specialistsFrom(users) {
  return sortSpecialists((users || []).filter(isSpecialist));
}

/** صاحب المحل بيطلع بكل الفروع، والموظف بفرعه بس. */
export function specialistsForBranch(users, branchId) {
  return specialistsFrom(users).filter(
    (u) => isOwner(u) || (branchId && u.branch === branchId),
  );
}

export function defaultBranchOf(branches) {
  const list = branches || [];
  return list.find((b) => b?.isDefault) || list[0] || null;
}

/**
 * تعبئة هادية لصاحب عيادة موجودة: بس الحقول الناقصة، وبس إذا في فرع.
 * بترجع null إذا ما في شي يتعبّى (ومنها إذا أطفت «أنا بعمل الجلسات» بنفسها).
 */
export function ownerBackfillPatch(owner, branches) {
  if (!isOwner(owner)) return null;
  const branch = defaultBranchOf(branches);
  if (!branch?.id) return null;
  const patch = {};
  if (!owner.category) patch.category = 'all';
  if (!owner.branch) patch.branch = branch.id;
  if (owner.isSpecialist === undefined) patch.isSpecialist = true;
  return Object.keys(patch).length ? patch : null;
}
