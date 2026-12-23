const s = (body: string, vb = '0 0 24 24') => `<svg class="ic" viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const f = (body: string, vb = '0 0 24 24') => `<svg class="ic" viewBox="${vb}" fill="currentColor" aria-hidden="true">${body}</svg>`;

/** Inline interface icons. */
export const I = {
  coin: `<svg class="ic coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#e8b84a" stroke="#8a5f14" stroke-width="1.5"/><circle cx="12" cy="12" r="6.4" fill="none" stroke="#fff1bf" stroke-width="1.2" opacity=".8"/><path d="M12 7.6l1.3 3 3.1.3-2.3 2.1.7 3.1-2.8-1.6-2.8 1.6.7-3.1-2.3-2.1 3.1-.3z" fill="#8a5f14"/></svg>`,
  heart: f('<path d="M12 21s-7.5-4.6-9.6-9.3C.9 8.200 2.800 4.500 6.400 4.500c2.100 0 3.900 1.100 5.600 3.200 1.700-2.100 3.500-3.200 5.600-3.200 3.600 0 5.500 3.700 4 7.200C19.500 16.400 12 21 12 21z"/>'),
  skull: f('<path d="M12 2.500c-5 0-8.500 3.600-8.500 8.200 0 2.700 1.200 4.700 3 6v2.800c0 .8.700 1.500 1.500 1.500h1.200v-2h1.600v2h2.400v-2h1.600v2H16c.8 0 1.500-.7 1.500-1.500v-2.800c1.800-1.300 3-3.300 3-6 0-4.600-3.500-8.200-8.500-8.200zM8.500 13.800a2.200 2.200 0 110-4.400 2.200 2.200 0 010 4.400zm7 0a2.200 2.200 0 110-4.400 2.200 2.200 0 010 4.400zM12 16.800l-1.200-2.400h2.400L12 16.800z"/>'),
  clock: s('<circle cx="12" cy="13.500" r="7.500" fill="currentColor" fill-opacity=".15"/><path d="M12 9.500v4l2.500 1.800M9.500 2.500h5M12 2.500v3.500M18.500 6.500l1.500 1.500"/>'),
  medal: f('<path d="M7 2h4l2 4.500L15 2h3l-3.600 7.200a6.800 6.800 0 11-4.600 0z"/>'),
  flag: f('<path d="M5 2.500a1 1 0 011 1V4h11.500a.8.8 0 01.6 1.300L15.500 8.500l2.600 3.200a.8.8 0 01-.6 1.300H6v8a1 1 0 11-2 0V3.500a1 1 0 011-1z"/>'),
  pause: f('<rect x="6" y="4.500" width="4.200" height="15" rx="1"/><rect x="13.800" y="4.500" width="4.200" height="15" rx="1"/>'),
  play: f('<path d="M7 4.300v15.400a1 1 0 001.500.9l12.600-7.700a1 1 0 000-1.800L8.500 3.400A1 1 0 007 4.300z"/>'),
  gear: s('<circle cx="12" cy="12" r="3.200"/><path d="M19.400 13.500a7.700 7.700 0 000-3l2-1.500-2-3.500-2.400 1a7.600 7.600 0 00-2.600-1.500L14 2.500h-4l-.4 2.500A7.600 7.600 0 007 6.500l-2.400-1-2 3.500 2 1.500a7.700 7.700 0 000 3l-2 1.500 2 3.500 2.400-1a7.600 7.600 0 002.600 1.500l.4 2.500h4l.4-2.500a7.600 7.600 0 002.600-1.500l2.400 1 2-3.500-2-1.500z"/>'),
  speaker: s('<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 010 6M18 6.500a7.800 7.800 0 010 11"/>'),
  note: s('<path d="M9 18V5.500l11-2V16"/><circle cx="6.500" cy="18" r="2.500" fill="currentColor"/><circle cx="17.500" cy="16" r="2.500" fill="currentColor"/>'),
  sword: s('<path d="M14.500 3.500H20.500V9.500L10 20 4 14z" fill="currentColor" fill-opacity=".15"/><path d="M20.500 3.500L9 15M4 14l6 6M3 21l3.500-3.500M6.500 11.500l6 6"/>'),
  book: s('<path d="M4 5.500A2.500 2.500 0 016.500 3H20v15H6.500A2.500 2.500 0 004 20.500z" fill="currentColor" fill-opacity=".15"/><path d="M4 20.500A2.500 2.500 0 006.500 21H20v-3M9 8h7M9 12h5"/>'),
  spark: s('<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>'),
  scroll: s('<path d="M6 3.500h11a2 2 0 012 2v12.500a2.500 2.500 0 01-2.500 2.500H8.500A2.500 2.500 0 016 18z"/><path d="M6 6.500H4.500a1.500 1.500 0 010-3H6M9.500 8.500h6M9.500 12h6M9.500 15.500h4"/>'),
  back: s('<path d="M10 6l-6 6 6 6M4 12h16"/>'),
  horn: s('<path d="M3 10.500v3l11 5v-13z" fill="currentColor" fill-opacity=".2"/><path d="M3 10.500v3l11 5v-13zM17 9a4 4 0 010 6M19.500 6.500a8 8 0 010 11M6 14.500V19h3v-3.200"/>'),
  star: f('<path d="M12 2.300l2.900 6.200 6.800.8-5 4.700 1.300 6.700-6-3.400-6 3.400 1.300-6.700-5-4.700 6.800-.8z"/>'),
  target: s('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4"/>'),
  up: s('<path d="M12 20V5M5.500 11.500L12 5l6.500 6.500"/>'),
  restart: s('<path d="M4 12a8 8 0 108-8H7.500"/><path d="M10.500 1L7.500 4l3 3"/>'),
  crest: `<svg class="ic" viewBox="0 0 64 72" aria-hidden="true">
    <path d="M32 3l25 8v22c0 17-11 29-25 36C18 62 7 50 7 33V11z" fill="#17131f" stroke="#e8b84a" stroke-width="3"/>
    <path d="M20 46V27h4v-5h4v5h8v-5h4v5h4v19z" fill="#e8b84a"/><path d="M29 46v-8a3 3 0 016 0v8z" fill="#17131f"/><path d="M32 12l2 4.200 4.600.5-3.400 3.200.9 4.600-4.100-2.300-4.100 2.300.9-4.600-3.400-3.200 4.600-.5z" fill="#e8b84a"/></svg>`,
};
