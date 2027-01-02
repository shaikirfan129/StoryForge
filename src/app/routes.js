export const primaryTabs = Object.freeze([
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'library', label: 'Library', icon: '▤' },
  { id: 'ai', label: 'AI', icon: '✦' },
  { id: 'account', label: 'Account', icon: '◎' },
]);

export const appRoutes = Object.freeze({
  home: { id: 'home', title: 'Home', module: '01', kind: 'home', tab: 'home' },
  library: { id: 'library', title: 'Library', module: '03', kind: 'library', tab: 'library', description: 'Your books, series and editions will live here.' },
  ai: { id: 'ai', title: 'Vihaan AI', module: '08', kind: 'ai', tab: 'ai', description: 'Your writing and story-intelligence companion.' },
  account: { id: 'account', title: 'Account', module: '17', kind: 'account', tab: 'account', description: 'Application preferences, AI providers and local data controls.' },
  'book-overview': { id: 'book-overview', title: 'Book workspace', module: '04', kind: 'book', backTo: 'library', description: 'A central workspace for a book.' },
  chapters: { id: 'chapters', title: 'Chapters', module: '06', kind: 'chapters', backTo: 'book-overview', description: 'Chapter organisation and manuscript access.' },
  editor: { id: 'editor', title: 'Writing editor', module: '06', kind: 'editor', backTo: 'chapters', description: 'A focused mobile writing workspace.' },
  editions: { id: 'editions', title: 'Editions', module: '05', kind: 'editions', backTo: 'book-overview', description: 'Separate editions of the same story.' },
  'story-bible': { id: 'story-bible', title: 'Story Bible', module: '07', kind: 'story-bible', backTo: 'book-overview', description: 'Structured canon records for characters, places, rules, events and references.' },
  'story-bible-maintenance': { id: 'story-bible-maintenance', title: 'Vihaan canon review', module: '09', kind: 'story-bible-maintenance', backTo: 'story-bible', description: 'Evidence-backed proposals, continuity checks, revision history and author-controlled canon changes.' },
  notes: { id: 'notes', title: 'Notes', module: '11', kind: 'placeholder', backTo: 'book-overview', description: 'Capture ideas and connect them to your story.' },
  planner: { id: 'planner', title: 'Book planner', module: '12', kind: 'placeholder', backTo: 'book-overview', description: 'Plan acts, arcs, chapters, scenes and character journeys.' },
  goals: { id: 'goals', title: 'Goal planner', module: '13', kind: 'placeholder', backTo: 'home', description: 'Set daily, weekly and book-level writing goals.' },
  activity: { id: 'activity', title: 'Writing activity', module: '10', kind: 'activity', backTo: 'home', description: 'Live manuscript totals, daily and weekly activity, writing sessions and historical progress.' },
  dashboard: { id: 'dashboard', title: 'Home dashboard', module: '14', kind: 'placeholder', backTo: 'home', description: 'Recent work, progress, goals and upcoming milestones.' },
  research: { id: 'research', title: 'Research', module: '15', kind: 'placeholder', backTo: 'ai', description: 'Collect sources and organise research for your stories.' },
  spear: { id: 'spear', title: 'AI workspace · Spear', module: '16', kind: 'placeholder', backTo: 'ai', description: 'AI conversations, model switching and writing assistance.' },
  settings: { id: 'settings', title: 'App settings', module: '17', kind: 'placeholder', backTo: 'account', description: 'Appearance, editor preferences and application configuration.' },
  audio: { id: 'audio', title: 'Audio reader', module: '18', kind: 'placeholder', backTo: 'book-overview', description: 'Listen to chapters and save your reading position.' },
  roadmap: { id: 'roadmap', title: 'Coming soon', module: '01', kind: 'roadmap', backTo: 'home', description: 'Planned destinations that will unlock as modules are completed.' },
});

export function resolveRoute(routeId) {
  return appRoutes[routeId] ?? appRoutes.home;
}

export function getActiveTab(routeId) {
  return resolveRoute(routeId).tab ?? null;
}

export function isPrimaryTab(routeId) {
  return primaryTabs.some(tab => tab.id === routeId);
}

const SCREEN_OWNERS = Object.freeze({
  "home": "core-shell",
  "library": "module-03-library",
  "ai": "module-08-vihaan-ai",
  "account": "module-17-account",
  "book-overview": "module-04-book-overview",
  "chapters": "module-06-writing",
  "editor": "module-06-writing",
  "editions": "module-05-editions",
  "story-bible": "module-07-story-bible",
  "story-bible-maintenance": "module-09-story-bible-maintenance",
  "notes": "module-11-notes",
  "planner": "module-12-book-planner",
  "goals": "module-13-goal-planner",
  "activity": "module-10-writing-activity",
  "dashboard": "module-14-dashboard",
  "research": "module-15-research",
  "spear": "module-16-spear",
  "settings": "module-17-account",
  "audio": "module-18-audio-reader",
  "roadmap": "core-shell"
});

export function registerCoreRoutes(registry) {
  return registry.registerModule({
    id: 'core-shell',
    name: 'StoryForge core shell',
    version: '1.0.0',
    routes: Object.values(appRoutes).map(route => ({
      ...route,
      screenOwner: SCREEN_OWNERS[route.id] ?? 'core-shell',
    })),
  });
}
