// Stroke icon paths from the reference (rq/icons.js).
const paths = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9 9a3 3 0 1 1 4.2 2.75Q12 12.25 12 14 M12 17h.01',
  upload: 'M12 16V3m-5 5 5-5 5 5 M3 14v5q0 2 2 2h14q2 0 2-2v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M3 14v5q0 2 2 2h14q2 0 2-2v-5',
  camera: 'M2 8q0-2 2-2h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2Z M16.1 13a4.1 4.1 0 1 1-8.2 0 4.1 4.1 0 0 1 8.2 0',
  shirt: 'M8 3 2 6l1.5 5 3-1v11h11V10l3 1L22 6l-6-3a4 4 0 0 1-8 0Z',
  down: 'm6 9 6 6 6-6',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  expand: 'M3 9V4q0-1 1-1h5m6 0h5q1 0 1 1v5M3 15v5q0 1 1 1h5m6 0h5q1 0 1-1v-5',
  shrink: 'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  face: 'M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M8 10v1m8-1v1m-7 4q3 3 6 0',
  bust: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-1q0-5 8-5t8 5v1Z',
  body: 'M14 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M3 8l9 1 9-1m-9 1v6m-4 7 4-7 4 7',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  reset: 'M3 10a9 9 0 1 1 1.5 7M3 4v6h6',
  undo: 'M3 10a9 9 0 1 1 1.5 7M3 4v6h6',
  spark: 'M10 3C11.4 10.6 12.5 11.6 19 13c-6.5 1.4-7.6 2.4-9 9-1.4-6.6-2.5-7.6-9-9 6.5-1.4 7.6-2.4 9-10ZM19 1v6m-3-3h6M20 18v4m-2-2h4',
  bookmark: 'M5 5q0-2 2-2h10q2 0 2 2v16l-7-4-7 4Z',
  bookmarkAdd: 'M5 5q0-2 2-2h10q2 0 2 2v16l-7-4-7 4ZM9 10h6m-3-3v6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  focus: 'M12 1v5m0 12v5M1 12h5m12 0h5m-3 0a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 12h.01',
  compare: 'M12 2v20M8 4H5q-2 0-2 2v12q0 2 2 2h3m8-16h3q2 0 2 2v12q0 2-2 2h-3',
  check: 'M4 12l5 5L20 6',
  eye: 'M2 12q10-15 20 0-10 15-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  lips: 'M2 12Q10 6 12 9q2-3 10 3-10 13-20 0ZM2 12q10 2 20 0',
  remove: 'M3 6h18M9 6V3h6v3m-10 0 1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7',
  close: 'M6 6l12 12M6 18 18 6',
  edit: 'M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Z M15 5l4 4',
  split: 'M4 18h4c7 0 2-12 9-12h3M4 6h4c7 0 2 12 9 12h3',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4.5v15l12-7.5Z',
  stop: 'M6 6h12v12H6Z',
} as const

export type IconName = keyof typeof paths

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
