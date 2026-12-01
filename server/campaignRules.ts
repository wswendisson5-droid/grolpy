// Quotas do not apply to the Groply subscription.
export const UNLIMITED = Number.MAX_SAFE_INTEGER;
const truth = (v: any) => v === true || v === 1 || v === 'true' || v === '1';
const identity = (v: any) => String(v || '').split('@')[0].split(':')[0].replace(/\D/g, '');

function ownParticipant(group: any, owner: string): any | undefined {
  if (!Array.isArray(group?.participants)) return undefined;
  return group.participants.find((p: any) => truth(p.isMe) || truth(p.me) || truth(p.isSelf) ||
    (identity(owner) && [p.id, p.jid, p.phoneNumber, p.phone, p.pn].some(v => identity(v) === identity(owner))));
}

function participantCanSend(p: any): boolean {
  if (!p) return false;
  const role = String(p.admin || p.role || '').toLowerCase();
  return truth(p.isAdmin) || truth(p.isSuperAdmin) || role === 'admin' || role === 'superadmin';
}

export function isCommunityRelated(group: any): boolean {
  if (!group) return false;
  if (['isCommunity', 'community', 'isCommunityAnnounce', 'isCommunityAnnouncement'].some(k => truth(group[k]))) return true;
  // Ordinary child groups have linkedParent even when isCommunity is false.
  return [group.linkedParent, group.communityJid, group.parentCommunityJid, group.community]
    .some(v => typeof v === 'string' && v.trim().endsWith('@g.us'));
}
export function isConfirmedGroupMember(group: any, owner: string): boolean {
  if (!String(group?.id || group?.jid || group?.remoteJid || '').endsWith('@g.us')) return false;
  if (truth(group.left) || truth(group.isLeft) || group.leftAt || group.leaveTimestamp || group.membership === 'left' || group.participation === 'left') return false;
  const own = ownParticipant(group, owner);
  return Boolean(own && !truth(own.left) && !truth(own.removed) && own.membership !== 'left');
}
export function isOpenJoinedGroup(group: any, owner: string): boolean {
  if (!String(group?.id || group?.jid || group?.remoteJid || '').endsWith('@g.us')) return false;
  if (['isCommunity', 'community', 'isCommunityAnnounce', 'isCommunityAnnouncement', 'left', 'isLeft'].some(k => truth(group[k]))) return false;
  if (group.leftAt || group.leaveTimestamp || group.membership === 'left' || group.participation === 'left') return false;

  const own = ownParticipant(group, owner);
  if (!own || truth(own.left) || truth(own.removed) || own.membership === 'left') return false;

  // WhatsApp "restrict" controls who may edit group info, not who may publish.
  // "announce" is the admin-only message mode; restrictSend is an explicit
  // send restriction when supplied by the upstream provider.
  const adminOnly = truth(group.announce) || truth(group.restrictSend);
  if (adminOnly && !participantCanSend(own)) return false;

  // Explicit negative capability flags always win, including for admins.
  if (group.canSend === false || group.sendMessages === false) return false;
  return true;
}
export function nextRecurringSlot(camp: any, date: string, time: string, day: string): string | undefined {
  if (camp.scheduleDate && date < String(camp.scheduleDate).slice(0, 10)) return;
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const days = normalize(String(camp.scheduleDays || 'Todos os dias'));
  if (days !== 'todos os dias' && !days.split(/[,;\s]+/).includes(normalize(day))) return;
  const slots = [...new Set<string>((camp.scheduleTimes?.length ? camp.scheduleTimes : [camp.scheduleTime || '00:00']).map((t: any) => String(t).slice(0, 5)))].sort();
  const created = camp.createdAt ? new Date(camp.createdAt) : null;
  const createdDate = created && !isNaN(created.getTime()) ? created.toLocaleDateString('en-CA', {timeZone:'America/Sao_Paulo'}) : '';
  const createdTime = createdDate === date ? created!.toLocaleTimeString('pt-BR', {timeZone:'America/Sao_Paulo', hour:'2-digit', minute:'2-digit', hour12:false}) : '';
  const completed: string[] = Array.isArray(camp.completedSlots) ? camp.completedSlots : [];
  return slots.filter(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t) && t <= time && (!createdTime || t >= createdTime))
    .map(t => `${date}_${t}`).find(key => !completed.includes(key));
}
export function isScheduledDue(camp: any, date: string, time: string): boolean {
  if (camp.executed || !['agendada', 'ativa'].includes(camp.status)) return false;
  const startDate = String(camp.scheduleDate || date).slice(0, 10);
  const startTime = String(camp.scheduleTime || '00:00').slice(0, 5);
  return startDate < date || (startDate === date && startTime <= time);
}
