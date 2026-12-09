export const PARTNER_TYPES = { inside_partner: 'Inside partner', outside_partner: 'Outside partner', partner: 'Partner', brand_ambassador: 'Brand ambassador' };
// Older Kinfolk cards may still carry a retired partner type ('mentor'): show them as Partner.
export const partnerType = (t) => PARTNER_TYPES[t] || 'Partner';
export const RAPPORT = { new: 'New', engaged: 'Engaged', active: 'Active', strong: 'Strong', dormant: 'Dormant' };
export const POST_KINDS = { opportunity: 'Opportunity', announcement: 'Announcement', offer: 'Offer', request: 'Request' };
export const REFERRAL_STATUS = { new: 'New', contacted: 'Contacted', meeting: 'Meeting set', won: 'Became a Neighbor 🎉', lost: 'Did not move forward' };
export const MEETING_TYPES = ['Partnership', 'Referral', 'Development Session', 'Check-in', 'Brand / ambassador', 'Other'];
export const refPill = (s) => ({ won: 'ok', lost: 'bad', meeting: 'wait', contacted: 'wait', new: '' }[s] || '');
export const rapportPill = (s) => ({ strong: 'ok', active: 'ok', engaged: 'wait', dormant: 'bad', new: '' }[s] || '');
