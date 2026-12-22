const paths={
  daylight:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  sunsetLight:'M2 16h20M6 20h12M6 16a6 6 0 0 1 12 0M12 3v4M5 8l1.5 1.5M19 8l-1.5 1.5M2 12l1.5.5M22 12l-1.5.5',
  moonlight:'M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14ZM17 3v5m-2.5-2.5h5M21 9v2m-1-1h2',
  followView:'M2 8V4h4m12 0h4v4M2 16v4h4m12 0h4v-4M6 12h12M12 6v12M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  sideView:'M2 16V9h4V5h6v3h9v8H2ZM8 8h1M4 19h16M6 16v3m12-3v3M15 11h3',
  cabView:'M3 18V8l3-4h12l3 4v10M3 8h18M12 8v7M3 15h18M5 20h14M8 18h1m6 0h1',
  tailView:'M7 17V7h10v10H7ZM10 7V3h4v4M8 17l-5 5m13-5 5 5M6 20h12M10 10h4M9 14h.5m5 0h.5',
  graphics:'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9M6 4h4v4H6zM14 10h4v4h-4zM8 16h4v4H8z',
  list:'M5 4h14v17H5zM9 2h6v4H9zM8 10h1m3 0h4m-8 4h1m3 0h4m-8 4h1m3 0h4',
  out:'M14 4h6v6M20 4l-9 9m0-8H5v14h14v-6',
  branch:'M5 21V3M2 6l3-3 3 3M5 17c0-8 13-5 13-12V3m-3 3 3-3 3 3',
  back:'m15 5-7 7 7 7',forward:'m9 5 7 7-7 7',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  tracks:'M7 2L4 22M17 2l3 20M5 4h14M4 9h16M3 14h18M2 20h20',
  move:'M12 2v20M2 12h20M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3',
  train:'M6 17h12q2 0 2-3V6q0-4-8-4T4 6v8q0 3 2 3ZM4 6h16M4 11h16M12 6v5M8 14h.2M16 14h.2M8 17l-4 5m12-5 4 5M6 20h12',
  build:'m3 17 8-8 4 4-8 8H3zM11 5l3-3 8 8-3 3zM4 3l4 4m9 9 5 5',
  share:'M18 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6Zm0 14a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM5 15a3 3 0 1 0 0-6 3 3 0 1 0 0 6Zm3-4 7-4M8 13l7 4',
  save:'M4 3h12l5 5v11q0 2-2 2H5q-2 0-2-2V4zM8 3v6h8V3M7 21v-8h10v8',
  full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  mute:'M11 4 6 9H2v6h4l5 5zM16 9l6 6m-6 0 6-6',
  sound:'M11 4 6 9H2v6h4l5 5zM15 8q4 4 0 8m3-11q7 7 0 14',
  up:'m6 15 6-6 6 6',down:'m6 9 6 6 6-6',close:'M5 5l14 14M5 19 19 5',
  mountain:'M2 19 9 5l5 10 3-6 5 10zM6 11l3 2 3-2',
  bag:'M4 8h16l1 11q0 2-2 2H5q-2 0-2-2zM8 10V7a4 4 0 1 1 8 0v3',
  camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 2v4m0 12v4M2 12h4m12 0h4M12 12h.2',
  pause:'M6 5h4v14H6zM14 5h4v14h-4z',play:'M7 4v16l13-8z',
  reverse:'M3 8h18l-5-5M21 16H3l5 5',
  horn:'M3 9h6l10-5v16L9 15H3zM6 15l2 6h3l-2-6M21 10v4',
  light:'M12 5q-5 7 0 14c13 0 13-14 0-14ZM2 7h5M1 12h5M2 17h5',
  stop:'M8 2h8l6 6v8l-6 6H8l-6-6V8zM9 9h6v6H9z',
  undo:'M3 5v6h6M3 11q4-7 11-5a8 8 0 0 1 0 15',
  trash:'M3 6h18m-13 0V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  tree:'M12 22v-7M7 17a5 5 0 0 1-1-10 6 6 0 0 1 12 0 5 5 0 0 1-1 10Z',
  pine:'M12 2 6 10h3l-5 8h16l-5-8h3zM12 18v4',
  house:'M2 11 12 2l10 9M5 9v12h14V9M10 21v-7h4v7',
  tank:'M3 6l9-4 9 4zM5 6v8h14V6M7 14v8m10 0v-8M7 14l10 8M7 22l10-8',
  fence:'M2 8h20M2 16h20M5 4v16M12 4v16M19 4v16',
  signal:'M7 3h10v14H7zM12 17v5M12 7h.1M12 12h.1',
  rotate:'M5 5v6h6M5 11a8 8 0 1 1 2 7',
  church:'M12 2v6M9.5 4.5h5M5 21V12l7-4 7 4v9zM10 21v-5h4v5M2 21h20',
  hospital:'M4 21V5h16v16M2 21h20M12 8v6m-3-3h6M9 21v-4h6v4',
  tower:'M6 21V3h12v18M3 21h18M9 7h2m2 0h2m-6 4h2m2 0h2m-6 4h2m2 0h2',
  pump:'M4 21V4h9v17M2 21h13M6 7h5v4H6zM13 11h3v6q0 2 2 2t2-2V9l-3-3',
  silo:'M6 21V8q0-4 6-5 6 1 6 5v13M3 21h18M6 9h12M6 13h12M6 17h12',
  bolt:'M13 2 5 13h6l-1 9 9-12h-7z',
  people:'M9 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M20 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M3 20v-6q0-3 3.500-3T10 14v6M14 20v-6q0-3 3.500-3t3.500 3v6',
  lamp:'M12 22V9M8 9h8l-2-5h-4zM9 22h6M9 12h6',
  sign:'M3 4h18v9H3zM7 13v8m10-8v8M7 8.500h10',
  gate:'M4 21V8m-2 13h5M4 10h17M9 10l-2 3m7-3-2 3m7-3-2 3M4 5h.1',
  cloud:'M7 18a4.500 4.500 0 0 1-.500-9A6 6 0 0 1 18 9.500a4.300 4.300 0 0 1-.500 8.500z',
  rain:'M7 14a4.500 4.500 0 0 1-.500-9A6 6 0 0 1 18 5.500a4.300 4.300 0 0 1-.500 8.500zM8 17l-1 4m5.500-4-1 4m5.500-4-1 4',
  mist:'M4 7h16M3 11h13M7 15h14M4 19h12',
  snow:'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500',
  brush:'M14 4l6 6-8 8H6v-6zM11 7l6 6M4 21h9',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16'
}
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(['pause','play'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
export function miniature([,name,num,body,stripe]){
  return `<svg class="mini" viewBox="0 0 112 40"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="white" stop-opacity=".28"/><stop offset=".34" stop-opacity="0"/><stop offset="1" stop-opacity=".34"/></linearGradient></defs>
  <path fill="#111" d="M6 25h100v6H6zM41 30h27v6H41z"/>
  ${[15,23,31,79,87,95].map(x=>'<circle cx="'+x+'" cy="33" r="4" fill="#101112" stroke="#848687" stroke-width=".8"/>').join('')}
  <path fill="#6a6b65" d="M10 30h26v3H10zM74 30h26v3H74zM38 7h6v4h-6z"/>
  <path fill="#${body.toString(16).padStart(6,'0')}" d="M4 28V16h11V6h17v4h71v14h6v4z"/>
  <path stroke="#${stripe.toString(16).padStart(6,'0')}" stroke-width="2" d="M4 21h99M4 25h105"/>
  <path fill="#2e3f45" stroke="#c7ccd1" stroke-width=".5" d="M17 8h5v6h-5zM24 8h5v6h-5zM80 12h19v6H80z"/>
  <path fill="url(#shade)" d="M4 28V16h11V6h17v4h71v14h6v4z"/>
  <text x="44" y="18" font-size="5" font-weight="bold" fill="#ffda86">${name}</text>
  <path stroke="#ddd" stroke-width=".55" fill="none" d="M3 28V15h9m21 9v-7h71v8m-63-8v7m30-7v7m16-7v7"/></svg>`
}
