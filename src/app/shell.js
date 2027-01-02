
import { getActiveTab, isPrimaryTab, primaryTabs, resolveRoute } from './routes.js';

const ROADMAP = [
  ['07', 'Story Bible', 'story-bible', 'Characters, locations, organisations, world rules and canon.'],
  ['08', 'Vihaan AI architecture', 'ai', 'Context, memory, retrieval, model and provider orchestration.'],
  ['09', 'Canon maintenance', 'story-bible', 'Evidence-backed suggestions that always require author approval.'],
  ['10', 'Writing activity', 'activity', 'Word counts, sessions and progress history.'],
  ['11', 'Notes', 'notes', 'Capture and connect ideas to story material.'],
  ['12', 'Book planner', 'planner', 'Premises, acts, arcs, chapters and scenes.'],
  ['13', 'Goal planner', 'goals', 'Daily, weekly and book-level writing targets.'],
  ['14', 'Home dashboard', 'dashboard', 'Recent projects, goals, deadlines and progress summaries.'],
  ['15', 'External research', 'research', 'Sources, research notes and reference organisation.'],
  ['16', 'AI workspace · Spear', 'spear', 'Conversations, model switching and writing assistance.'],
  ['17', 'Account & settings', 'settings', 'Preferences, privacy, provider configuration and backups.'],
  ['18', 'Audio reader', 'audio', 'Chapter playback, voice selection and saved reading position.'],
];

const esc = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function statusChip(label = 'Coming soon', tone = 'soon') {
  return '<span class="status-chip status-chip--' + tone + '">' + esc(label) + '</span>';
}

function routeButton(routeId, icon, title, description, status = 'Coming soon') {
  const tone = status === 'Available' ? 'available' : status === 'In progress' ? 'progress' : 'soon';
  return [
    '<button class="feature-row" type="button" data-route="' + esc(routeId) + '">',
    '<span class="feature-icon" aria-hidden="true">' + icon + '</span>',
    '<span class="feature-copy"><strong>' + esc(title) + '</strong>',
    '<span>' + esc(description) + '</span>',
    statusChip(status, tone) + '</span>',
    '<span class="feature-chevron" aria-hidden="true">›</span>',
    '</button>',
  ].join('');
}

function pageHeading(eyebrow, title, description = '') {
  return [
    '<div class="page-heading"><p class="eyebrow">' + esc(eyebrow) + '</p>',
    '<h1>' + esc(title) + '</h1>',
    description ? '<p class="page-description">' + esc(description) + '</p>' : '',
    '</div>',
  ].join('');
}

function renderHome() {
  return [
    pageHeading('YOUR CREATIVE WORKSPACE', 'Good evening, writer.', 'Ready to spend some time with your story?'),
    '<section class="hero-panel">',
    '<span class="hero-orbit hero-orbit--one"></span><span class="hero-orbit hero-orbit--two"></span>',
    '<p class="hero-kicker">STORYFORGE</p><h2>Make room for your next story.</h2>',
    '<p>Your writing, story worlds and creative plans — together in one place.</p>',
    '<button class="button button--primary" type="button" data-route="library">Explore your library <span aria-hidden="true">→</span></button>',
    '</section>',
    '<section class="section-block"><div class="section-heading"><h2>Pick up your work</h2><span class="section-note">Workspace preview</span></div>',
    '<button class="continue-card" type="button" data-route="book-overview">',
    '<span class="cover-placeholder" aria-hidden="true"><span>✒</span></span>',
    '<span class="continue-copy"><strong>Your book workspace</strong><span>Book overview · Chapters · Editions</span>',
    statusChip('Available', 'available') + '</span><span class="feature-chevron" aria-hidden="true">›</span>',
    '</button></section>',
    '<section class="section-block"><div class="section-heading"><h2>Explore StoryForge</h2><button class="text-button" type="button" data-route="roadmap">View roadmap</button></div>',
    routeButton('library', '▤', 'Library', 'Books, series and editions.', 'Available'),
    routeButton('activity', '▥', 'Writing activity', 'Manuscript totals, daily and weekly progress, and session history.', 'Available'),
    routeButton('ai', '✦', 'Vihaan AI', 'Your future writing companion.'),
    routeButton('account', '◎', 'Account & settings', 'Preferences and local data controls.'),
    '</section>',
    '<section class="local-note"><span class="local-note__dot"></span><span>Designed for a mobile-first, local-first writing workflow.</span></section>',
  ].join('');
}

function renderLibrary() {
  return [
    pageHeading('YOUR STORIES', 'Your library.', 'Every book and series will have a home here.'),
    '<label class="search-field"><span aria-hidden="true">⌕</span><span class="sr-only">Search books and series</span><input type="search" placeholder="Search books and series" disabled /></label>',
    '<div class="filter-row"><span class="filter-pill filter-pill--active">All books</span><span class="filter-pill">In progress</span><span class="filter-pill">Completed</span></div>',
    '<section class="empty-state"><span class="empty-state__icon" aria-hidden="true">▤</span>',
    '<h2>Your library is getting ready.</h2>',
    '<p>Book creation, series management and saved manuscripts will appear when the Library and Storage modules are connected.</p>',
    '<button class="button button--quiet" type="button" disabled>New book <span>· Coming soon</span></button>',
    '</section>',
    '<section class="section-block"><div class="section-heading"><h2>Library tools</h2></div>',
    routeButton('editions', '▧', 'Edition management', 'Keep translations and versions separate.'),
    routeButton('book-overview', '▤', 'Book workspace', 'Preview the book-level screen.'),
    '</section>',
  ].join('');
}

function renderAI() {
  return [
    pageHeading('STORY INTELLIGENCE', 'Meet Vihaan.', 'A creative partner designed around your books.'),
    '<section class="ai-hero"><div class="ai-avatar" aria-hidden="true"><span>V</span></div>',
    '<p class="hero-kicker">VIHAAN · STORY INTELLIGENCE</p><h2>Understand the story behind the words.</h2>',
    '<p>Context, memory, retrieval and creative assistance will come together here.</p>',
    statusChip('Modules 08–09 · Coming soon'),
    '</section>',
    '<section class="section-block"><div class="section-heading"><h2>Planned capabilities</h2></div>',
    routeButton('spear', '✦', 'AI workspace · Spear', 'Conversations and model switching.'),
    routeButton('story-bible', '◈', 'Story Bible support', 'Canon-aware suggestions with your approval.'),
    routeButton('research', '⌕', 'Research assistance', 'Collect and organise sources for your story.'),
    '</section>',
    '<button class="button button--disabled" type="button" disabled>Start a conversation <span>· Coming soon</span></button>',
  ].join('');
}

function renderAccount() {
  return [
    pageHeading('YOUR SPACE', 'Account & settings.', 'Your preferences and local application controls.'),
    '<section class="profile-card"><span class="profile-avatar" aria-hidden="true">SF</span><span><strong>Local workspace</strong><small>Core writing will not require a cloud account.</small></span></section>',
    '<section class="section-block"><div class="section-heading"><h2>Personalisation</h2></div>',
    routeButton('settings', '⚙', 'App settings', 'Appearance and application preferences.'),
    routeButton('settings', '✎', 'Editor preferences', 'Writing and reading behaviour.'),
    '</section>',
    '<section class="section-block"><div class="section-heading"><h2>AI & providers</h2></div>',
    routeButton('settings', '✦', 'Provider setup', 'OpenRouter key and default model.'),
    '</section>',
    '<section class="section-block"><div class="section-heading"><h2>Data & privacy</h2></div>',
    routeButton('settings', '⇅', 'Backup & restore', 'Versioned backups and recovery.'),
    '</section>',
    '<p class="privacy-note">API keys will stay on this device and remain separate from book backups.</p>',
  ].join('');
}

function renderBookOverview() {
  return [
    pageHeading('BOOK WORKSPACE', 'Your book workspace.', 'Choose a real book from your library to open its overview.'),
    '<section class="empty-state"><span class="empty-state__icon" aria-hidden="true">✒</span><h2>No book is selected.</h2>',
    '<p>Book Overview connects your saved manuscript, editions, Story Bible and planning destinations.</p>',
    '<button class="button button--primary" type="button" data-route="library">Open Library</button></section>',
  ].join('');
}

function renderChapters() {
  return [
    pageHeading('MANUSCRIPT', 'Chapters.', 'A dedicated space for the structure of your book.'),
    '<section class="empty-state empty-state--compact"><span class="empty-state__icon" aria-hidden="true">☷</span>',
    '<h2>Your chapters will appear here.</h2><p>Chapter creation, ordering and manuscript persistence belong to the writing workspace module.</p>',
    statusChip('Module 06 · Coming soon'), '</section>',
    routeButton('editor', '✎', 'Writing editor preview', 'See the planned mobile writing layout.'),
  ].join('');
}

function renderEditor() {
  return [
    '<section class="editor-heading"><p class="eyebrow">CHAPTER WORKSPACE</p><h1>Untitled chapter</h1>',
    '<p class="page-description">A focused space for your manuscript.</p></section>',
    '<div class="editor-toolbar" aria-label="Formatting toolbar">',
    '<button type="button" disabled aria-label="Bold">B</button><button type="button" disabled aria-label="Italic"><i>I</i></button>',
    '<button type="button" disabled aria-label="Underline"><u>U</u></button><button type="button" disabled aria-label="Heading">H</button>',
    '<button type="button" disabled aria-label="More formatting">•••</button></div>',
    '<div class="editor-canvas"><p>Start writing your chapter…</p><span class="editor-watermark">EDITOR PREVIEW · MODULE 06</span></div>',
    '<div class="editor-footer"><span>Word count unavailable</span>' + statusChip('Coming soon') + '</div>',
  ].join('');
}

function renderEditions() {
  return [
    pageHeading('BOOK VERSIONS', 'Editions.', 'Keep translations and alternate versions organised.'),
    '<section class="empty-state empty-state--compact"><span class="empty-state__icon" aria-hidden="true">▧</span>',
    '<h2>No editions yet.</h2><p>Edition creation and chapter isolation will be connected when the Edition Management module is integrated.</p>',
    statusChip('Module 05 · Coming soon'), '</section>',
    '<button class="button button--disabled" type="button" disabled>New edition <span>· Coming soon</span></button>',
  ].join('');
}

function renderRoadmap() {
  return [
    pageHeading('THE STORYFORGE ROADMAP', 'Coming soon.', 'These destinations are reserved in the shell and will unlock as their modules are implemented and accepted.'),
    '<div class="roadmap-list">',
    ROADMAP.map(item => [
      '<button class="roadmap-row" type="button" data-route="' + esc(item[2]) + '">',
      '<span class="roadmap-number">' + esc(item[0]) + '</span><span class="roadmap-copy"><strong>' + esc(item[1]) + '</strong><small>' + esc(item[3]) + '</small></span>',
      statusChip('Coming soon'), '</button>',
    ].join('')).join(''),
    '</div>',
  ].join('');
}

function renderPlaceholder(route) {
  return [
    pageHeading('MODULE ' + route.module, route.title + '.', route.description || 'This destination is reserved for a future module.'),
    '<section class="coming-panel"><span class="coming-panel__glow" aria-hidden="true"></span>',
    '<span class="coming-panel__icon" aria-hidden="true">✦</span>',
    '<h2>This part of StoryForge is on its way.</h2>',
    '<p>The screen is reserved in the application shell. Its functionality will be added with Module ' + esc(route.module) + '.</p>',
    statusChip('Coming soon'),
    '</section>',
  ].join('');
}

function renderContent(route) {
  switch (route.kind) {
    case 'home': return renderHome();
    case 'library': return renderLibrary();
    case 'ai': return renderAI();
    case 'account': return renderAccount();
    case 'book': return renderBookOverview();
    case 'chapters': return renderChapters();
    case 'editor': return renderEditor();
    case 'editions': return renderEditions();
    case 'roadmap': return renderRoadmap();
    default: return renderPlaceholder(route);
  }
}

function renderNavigation(routeId) {
  const activeTab = getActiveTab(routeId);
  return [
    '<nav class="bottom-nav" aria-label="Main navigation">',
    primaryTabs.map(tab => [
      '<button type="button" class="tab-button' + (tab.id === activeTab ? ' is-active' : '') + '" data-route="' + tab.id + '"',
      tab.id === activeTab ? ' aria-current="page"' : '',
      '><span class="tab-icon" aria-hidden="true">' + tab.icon + '</span><span>' + tab.label + '</span></button>',
    ].join('')).join(''),
    '</nav>',
  ].join('');
}


function renderLoadingScreen() {
  return [
    '<section class="app-state-screen" role="status" aria-live="polite">',
    '<span class="app-state-spinner" aria-hidden="true"></span>',
    '<p class="eyebrow">STORYFORGE</p><h1>Opening your workspace…</h1>',
    '<p>Your writing space is being prepared.</p></section>',
  ].join('');
}

function renderErrorScreen(error) {
  const message = error?.message || 'Something went wrong while opening this screen.';
  return [
    '<section class="app-state-screen app-state-screen--error" role="alert">',
    '<span class="app-state-symbol" aria-hidden="true">!</span>',
    '<p class="eyebrow">RECOVERY</p><h1>We hit a problem.</h1>',
    '<p>' + esc(message) + '</p>',
    '<button class="button button--primary" type="button" data-recover>Return to Home</button>',
    '</section>',
  ].join('');
}

function renderOfflineNotice() {
  return '<p class="offline-notice" role="status">You are offline. Screens that need an internet connection may be unavailable.</p>';
}

export function mountApplicationShell(root = document.querySelector('#app'), { registry, state, navigation, interactions = [] } = {}) {
  if (!root) throw new Error('StoryForge root element "#app" was not found.');
  if (!registry || !state || !navigation) {
    throw new TypeError('The application shell requires the shared module registry, state store and navigation controller.');
  }
  if (root.dataset.shellMounted === 'true') {
    throw new Error('The application shell is already mounted on this root.');
  }

  function render() {
    const snapshot = state.getSnapshot();
    const currentRoute = snapshot.route;
    const route = registry.resolveRoute(currentRoute) ?? resolveRoute(currentRoute);
    const isPrimary = isPrimaryTab(currentRoute);
    const header = isPrimary
      ? '<header class="app-header"><a class="brand" href="#home" aria-label="StoryForge home" data-route="home"><span class="brand-mark" aria-hidden="true">✒</span><span>Story<span class="brand-accent">Forge</span></span></a><span class="header-tag">MOBILE PWA</span></header>'
      : '<header class="app-header app-header--detail">' + (navigation.canBack() ? '<button type="button" class="back-button" data-back aria-label="Go back">‹</button>' : '') + '<span class="detail-title">' + esc(route.title) + '</span><span class="header-tag">STORYFORGE</span></header>';

    let body;
    try {
      if (snapshot.status === 'loading') {
        body = renderLoadingScreen();
      } else if (snapshot.status === 'error') {
        body = renderErrorScreen(snapshot.error);
      } else {
        const screenRenderer = registry.getScreen(currentRoute);
        body = screenRenderer
          ? screenRenderer({
            route,
            state: snapshot,
            navigate: navigation.navigate,
            back: navigation.back,
            registry,
          })
          : renderContent(route);
        if (typeof body !== 'string') {
          throw new TypeError('A module screen renderer must return an HTML string.');
        }
      }
    } catch (error) {
      state.setError(error);
      return;
    }

    const offlineNotice = snapshot.lifecycle.connection === 'offline' && snapshot.status === 'ready'
      ? renderOfflineNotice()
      : '';

    root.innerHTML = [
      '<div class="app-shell">',
      header,
      '<main id="screen-content" class="page-content" tabindex="-1">',
      offlineNotice,
      body,
      '</main>',
      isPrimary ? renderNavigation(currentRoute) : '',
      '</div>',
    ].join('');
    root.dataset.currentRoute = currentRoute;
    root.dataset.appStatus = snapshot.status;
  }

  function dispatchInteraction(method, event) {
    for (const interaction of interactions) {
      const handler = interaction?.[method];
      if (typeof handler !== 'function') continue;
      try {
        Promise.resolve(handler.call(interaction, event, {
          root,
          state,
          registry,
          navigation,
          refresh: render,
        })).catch(error => {
          console.error('StoryForge module interaction failed.', error);
        });
      } catch (error) {
        console.error('StoryForge module interaction failed.', error);
      }
    }
  }

  let navigationPending = false;

  async function runNavigation(nextRoute, navigateAction) {
    if (navigationPending) return;
    navigationPending = true;
    try {
      for (const interaction of interactions) {
        if (typeof interaction?.beforeNavigate === 'function') {
          await interaction.beforeNavigate(nextRoute, { root, state, registry, navigation });
        }
      }
      navigateAction();
      root.querySelector('#screen-content')?.focus();
    } catch (error) {
      console.error('StoryForge could not save pending changes before navigation.', error);
    } finally {
      navigationPending = false;
    }
  }

  function handleClick(event) {
    const target = event.target;
    const backButton = target.closest?.('[data-back]');
    if (backButton) {
      event.preventDefault();
      void runNavigation(null, () => navigation.back());
      return;
    }

    const recoverButton = target.closest?.('[data-recover]');
    if (recoverButton) {
      navigation.recover('home');
      return;
    }

    const routeButton = target.closest?.('[data-route]');
    if (routeButton) {
      if (routeButton.disabled) return;
      event.preventDefault();
      const nextRoute = routeButton.dataset.route;
      if (!registry.hasRoute(nextRoute)) return;
      void runNavigation(nextRoute, () => navigation.navigate(nextRoute));
      return;
    }

    dispatchInteraction('handleClick', event);
  }

  function handleInput(event) {
    dispatchInteraction('handleInput', event);
  }

  function handleChange(event) {
    dispatchInteraction('handleChange', event);
  }

  function handleSubmit(event) {
    const form = event.target.closest?.('form[data-module-form]');
    if (!form) return;
    event.preventDefault();
    dispatchInteraction('handleSubmit', event);
  }

  const unsubscribe = state.subscribe(render);
  const interactionUnsubscribers = interactions
    .filter(interaction => typeof interaction?.subscribe === 'function')
    .map(interaction => interaction.subscribe(render));
  root.addEventListener('click', handleClick);
  root.addEventListener('input', handleInput);
  root.addEventListener('change', handleChange);
  root.addEventListener('submit', handleSubmit);
  root.dataset.shellMounted = 'true';
  render();
  if (state.getSnapshot().status === 'loading') state.setStatus('ready');

  return Object.freeze({
    destroy() {
      unsubscribe();
      interactionUnsubscribers.forEach(unsubscribeInteraction => unsubscribeInteraction?.());
      root.removeEventListener('click', handleClick);
      root.removeEventListener('input', handleInput);
      root.removeEventListener('change', handleChange);
      root.removeEventListener('submit', handleSubmit);
      delete root.dataset.shellMounted;
      delete root.dataset.currentRoute;
      delete root.dataset.appStatus;
      root.replaceChildren();
    },
  });
}
