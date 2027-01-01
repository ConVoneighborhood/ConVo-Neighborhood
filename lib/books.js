export const BOOK_STATUS = {
  not_started: 'Not started', in_progress: 'In progress', with_ghostwriter: 'With ghostwriter', in_review: 'In review',
  completed: 'Completed', published: 'Published', on_hold: 'On hold',
};
export const BOOK_PRIORITY = { immediate: 'Immediate', normal: 'Normal', research: 'Just research & submit', low: 'Not a priority' };
export const bookPill = (s) => ({ published: 'ok', completed: 'ok', in_review: 'wait', with_ghostwriter: 'wait', in_progress: '', on_hold: 'lock', not_started: 'lock' }[s] || '');
export const BRANDS = ['Control Keys', 'Control Keys Kids', 'Software Keys', 'Software Keys Kids', 'Software Keys Teens', 'CVN training textbook', 'Client book', 'Other'];
export function brandFromTitle(t = '') {
  const u = t.toUpperCase();
  if (u.startsWith('CONTROL KEYS KIDS')) return 'Control Keys Kids';
  if (u.startsWith('CONTROL KEYS')) return 'Control Keys';
  if (u.startsWith('SOFTWARE KEYS KIDS')) return 'Software Keys Kids';
  if (u.startsWith('SOFTWARE KEYS TEENS')) return 'Software Keys Teens';
  if (u.startsWith('SOFTWARE KEYS')) return 'Software Keys';
  if (u.includes('TRAINING TEXTBOOK')) return 'CVN training textbook';
  return null;
}

// Library shelves (categories).
export const CATEGORIES = [
  'Self-Help & Personal Development', 'Relationships & Family', 'Mental Health & Psychology', 'Personal Finance & Wealth',
  'Business & Entrepreneurship', 'Marketing & Sales', 'Leadership & Workplace', 'Real Estate',
  'Technology & Software Engineering', 'Education & Training Textbooks', 'Children & Teens', 'Philosophy & Spirituality',
  'Cookbooks & Travel', 'Health & Wellness', 'Faith & Inspiration', 'Biography & Memoir', 'Fiction', 'Needs a category',
];
export const CATEGORY_ICON = {
  'Self-Help & Personal Development': '🌱', 'Relationships & Family': '💞', 'Mental Health & Psychology': '🧠', 'Personal Finance & Wealth': '💰',
  'Business & Entrepreneurship': '🏢', 'Marketing & Sales': '📣', 'Leadership & Workplace': '🤝', 'Real Estate': '🏠',
  'Technology & Software Engineering': '💻', 'Education & Training Textbooks': '🎓', 'Children & Teens': '🧸', 'Philosophy & Spirituality': '🔭',
  'Cookbooks & Travel': '🍲', 'Health & Wellness': '🩺', 'Faith & Inspiration': '🙏', 'Biography & Memoir': '📖', Fiction: '🐉', 'Needs a category': '❔',
};
