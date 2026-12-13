const paths = {
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  calendar:
    'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18',
  down: 'm6 9 6 6 6-6',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  x: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 4v16M4 12h16',
  search: 'M17 10.5a6.9 6.9 0 1 1-13.8 0 6.9 6.9 0 1 1 13.8 0ZM16 16l5 5',
  bookmark: 'M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4.7Z',
  link: 'M9 15l6-6m-5-2 2.5-2.5a5 5 0 1 1 7 7L17 14m-3 3-2.5 2.5a5 5 0 1 1-7-7L7 10',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  reset: 'M4 4v5h5M4 9a8.4 8.4 0 1 1 .6 8',
  refresh: 'M3 4v5h5M3 9a9 9 0 0 1 16-2m2 13v-5h-5m5 0a9 9 0 0 1-16 2',
  tune: 'M3 6h4m4 0h10M7 4h4v4H7ZM3 17h10m4 0h4m-8-2h4v4h-4Z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  sun: 'M4 17h16M2 21h20M6 17a6 6 0 0 1 12 0M12 3v4M4 8l2 2m14-2-2 2M2 13h2m16 0h2',
  coffee: 'M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m5-2v2m5-2v2',
  gap: 'M5 5h14M5 19h14M7 5q0 5 5 7 5-2 5-7M7 19q0-5 5-7 5 2 5 7',
  moon: 'M19 16A9 9 0 0 1 8 4a9 9 0 1 0 11 12Z',
  check: 'm4 12 5 5L20 6',
  lock: 'M8 10V7a4 4 0 0 1 8 0v3M5 10h14v11H5ZM12 14v3',
  pin: 'M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  pointer: 'M4 3l16 7-7 2.8L10 20Z',
  wave: 'M2 12h3l3-8 5 16 3-11 2 3h4',
  radio: 'M9 9a4 4 0 0 0 0 6m6-6a4 4 0 0 1 0 6M6 6a8 8 0 0 0 0 12m12-12a8 8 0 0 1 0 12M11 12h2',
  sum: 'M19 7V4H5l8 8-8 8h14v-3',
  chart: 'M4 4v16h16M8 14l4-5 3 3 6-7',
  book: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14',
  code: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3m0-4H6v8h12ZM17 11h1',
  layers: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
};
export const icon = (name, size = 18) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
export const cat = `<svg aria-hidden="true" viewBox="0 0 138 108" class="cat" fill="none" stroke="#313e66" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
  <ellipse cx="70" cy="94" rx="58" ry="5" stroke="none" fill="#dfe4f3"/>
  <path d="M19 81h95q7 0 7 7t-7 6H19q-3-5 0-13Z" fill="#b3c6ff"/>
  <path d="M28 81v13m75-13v13m5-13v13M40 87h29"/>
  <path d="M23 70h94q-3 6 0 11H23a5.5 5.5 0 0 1 0-11Z" fill="#fff"/>
  <path d="M116 75H72m19 2h23" stroke-width="1.2"/>
  <path d="M26 69c-5-23 11-40 32-38 17 1 32 17 37 28l-2 10Z" fill="#a4b7f6"/>
  <path d="M41 35q10 2 13 11L48 32m8 0 8 10-1-10" fill="#313e66" stroke-width="1"/>
  <path d="M34 58c-14 15-25 7-23 2 2-6 8 2 16-8l6-7" fill="#a4b7f6"/>
  <path d="M60 59Q58 42 66 34l11 9q7-3 16 0l10-11q7 11 6 27c-1 15-47 13-49 0Z" fill="#fff"/>
  <path d="M62 42l4-8 11 9-8 8-8 2m29-11 5 10 13 4q1-12-5-24l-10 11" fill="#a4b7f6" stroke="none"/>
  <path d="M62 46l4-12 11 9m16 0 10-11q6 10 6 23M70 54q4 5 8 0m14 0q3 5 7 0m-16 4 2 2 2-2Zm2 2q-3 5-6 1m6-1q2 4 6 1M68 60l-11-1m11 4-10 2m44-5 12-2m-12 5 12 2" stroke-width="1.8"/>
  <path d="M43 48c-13 3-12 22 4 22h22c7 0 6-9-2-9H52" fill="#a4b7f6"/>
  <path d="M94 69q-1-6 9-6t9 6Z" fill="#fff"/>
  <path d="m77 31 6-1-5 7 7-1m2-18 8-1-6 9 9-1m1-18 10-1-8 12 11-1"/>
</svg>`;
