// Single source of truth for slide order.
// To add, remove or reorder slides, edit this list only.
// Slide numbers ("03 / 10"), prev/next navigation and the overview page
// (index.html) are all derived from it. File names don't affect order.
window.DECK = [
  {
    id: 'section-intro',
    nav: 'Introduction',
    title: 'Workshop Introduction',
    slides: [
      { file: '01-title.html', title: 'Title Slide', sub: 'Solace Agent Mesh Workshop' },
      { file: 'mission.html', title: 'Our Mission', sub: 'Connect everything and operate in real-time' },
      { file: 'platform.html', title: 'The Solace Platform', sub: 'Event mesh, stream processing and agentic AI' },
      { file: 'connected-enterprise.html', title: 'Agentic AI Builds on Your Integrations', sub: 'Events flow through the whole organization' },
    ],
  },
  {
    id: 'section-challenges',
    nav: 'Challenges',
    title: 'The Real Challenges',
    slides: [
      { file: '04-real-challenges-stat.html', title: '80% Integration Challenges', sub: 'The model is not the hard part' },
      { file: '05-operational-challenges.html', title: 'Operational Challenges', sub: 'Six problems that kill production agents' },
    ],
  },
  {
    id: 'section-lifecycle',
    nav: 'Lifecycle',
    title: 'Why a New Lifecycle?',
    slides: [
      { file: '06-adlc-overview.html', title: 'ADLC Overview', sub: 'Five stages of the Agent Development Lifecycle' },
      { file: '07-lifecycle-evolution.html', title: 'Lifecycle Evolution', sub: 'SDLC → API lifecycle → ADLC' },
    ],
  },
  {
    id: 'section-platform',
    nav: 'Platform',
    title: 'What is Solace Agent Mesh',
    slides: [
      { file: '09-what-is-sam.html', title: 'Platform Overview', sub: 'Go-based event-driven agent runtime' },
      { file: '10-process-types.html', title: 'Three Process Types', sub: 'Entrypoint, Agent Workflow, Secure Tool — broker-mediated' },
    ],
  },
  {
    id: 'section-eventdriven',
    nav: 'Event-Driven',
    title: 'Why Event-Driven?',
    slides: [
      { file: '13-closing.html', title: "Let's Build Agents", sub: 'Closing and transition to hands-on' },
    ],
  },
];

// Flat ordered list of slides, each tagged with its section.
window.DECK_SLIDES = window.DECK.reduce(function (all, section) {
  section.slides.forEach(function (s) { all.push(Object.assign({ section: section }, s)); });
  return all;
}, []);
