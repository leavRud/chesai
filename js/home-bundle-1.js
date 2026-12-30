// js/achievement-icons.js
'use strict';
/* Иконки достижений и меню — контурный набор Tabler Icons (MIT), см. vendor/LICENSES.txt.
   Лежат прямо здесь, чтобы не зависеть от внешних файлов. */
const ACHIEVEMENT_ICON_PATHS = {
  // Шашка — для бабушки, которая играет в шашки (своя, не из Tabler)
  'checker': '<path d="M12 6.5m-8 0a8 3.5 0 1 0 16 0a8 3.5 0 1 0 -16 0"/><path d="M4 6.5v5c0 1.933 3.582 3.5 8 3.5s8 -1.567 8 -3.5v-5"/><path d="M4 11.5v5c0 1.933 3.582 3.5 8 3.5s8 -1.567 8 -3.5v-5"/>',
  // Серия дней (Tabler: calendar, calendar-check)
  'calendar': '<path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12z"/><path d="M16 3v4"/><path d="M8 3v4"/><path d="M4 11h16"/><path d="M11 15h1"/><path d="M12 15v3"/>',
  'calendar-check': '<path d="M11.5 21h-5.5a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v6"/><path d="M16 3v4"/><path d="M8 3v4"/><path d="M4 11h16"/><path d="M15 19l2 2l4 -4"/>',
  'cpu': '<path d="M5 5m0 1a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v12a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1z"/><path d="M9 9h6v6h-6z"/><path d="M3 10h2"/><path d="M3 14h2"/><path d="M10 3v2"/><path d="M14 3v2"/><path d="M21 10h-2"/><path d="M21 14h-2"/><path d="M14 21v-2"/><path d="M10 21v-2"/>',
  'headphones': '<path d="M4 13m0 2a2 2 0 0 1 2 -2h1a2 2 0 0 1 2 2v3a2 2 0 0 1 -2 2h-1a2 2 0 0 1 -2 -2z"/><path d="M15 13m0 2a2 2 0 0 1 2 -2h1a2 2 0 0 1 2 2v3a2 2 0 0 1 -2 2h-1a2 2 0 0 1 -2 -2z"/><path d="M4 15v-3a8 8 0 0 1 16 0v3"/>',
  'brain': '<path d="M15.5 13a3.5 3.5 0 0 0 -3.5 3.5v1a3.5 3.5 0 0 0 7 0v-1.8"/><path d="M8.5 13a3.5 3.5 0 0 1 3.5 3.5v1a3.5 3.5 0 0 1 -7 0v-1.8"/><path d="M17.5 16a3.5 3.5 0 0 0 0 -7h-.5"/><path d="M19 9.3v-2.8a3.5 3.5 0 0 0 -7 0"/><path d="M6.5 16a3.5 3.5 0 0 1 0 -7h.5"/><path d="M5 9.3v-2.8a3.5 3.5 0 0 1 7 0v10"/>',
  'coin': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M14.8 9a2 2 0 0 0 -1.8 -1h-2a2 2 0 1 0 0 4h2a2 2 0 1 1 0 4h-2a2 2 0 0 1 -1.8 -1"/><path d="M12 7v10"/>',
  'bubble': '<path d="M12.4 3a5.34 5.34 0 0 1 4.906 3.239a5.333 5.333 0 0 1 -1.195 10.6a4.26 4.26 0 0 1 -5.28 1.863l-3.831 2.298v-3.134a2.668 2.668 0 0 1 -1.795 -3.773a4.8 4.8 0 0 1 2.908 -8.933a5.33 5.33 0 0 1 4.287 -2.16"/>',
  'eye': '<path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6"/>',
  'alarm': '<path d="M12 13m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M12 10l0 3l2 0"/><path d="M7 4l-2.75 2"/><path d="M17 4l2.75 2"/>',
  'arrow-back-up': '<path d="M9 14l-4 -4l4 -4"/><path d="M5 10h11a4 4 0 1 1 0 8h-1"/>',
  'arrow-big-up-lines': '<path d="M9 12h-3.586a1 1 0 0 1 -.707 -1.707l6.586 -6.586a1 1 0 0 1 1.414 0l6.586 6.586a1 1 0 0 1 -.707 1.707h-3.586v3h-6v-3z"/><path d="M9 21h6"/><path d="M9 18h6"/>',
  'arrows-split-2': '<path d="M21 17h-5.397a5 5 0 0 1 -4.096 -2.133l-.514 -.734a5 5 0 0 0 -4.096 -2.133h-3.897"/><path d="M21 7h-5.395a5 5 0 0 0 -4.098 2.135l-.51 .73a5 5 0 0 1 -4.097 2.135h-3.9"/><path d="M18 10l3 -3l-3 -3"/><path d="M18 20l3 -3l-3 -3"/>',
  'atom': '<path d="M12 12v.01"/><path d="M19.071 4.929c-1.562 -1.562 -6 .337 -9.9 4.243c-3.905 3.905 -5.804 8.337 -4.242 9.9c1.562 1.561 6 -.338 9.9 -4.244c3.905 -3.905 5.804 -8.337 4.242 -9.9"/><path d="M4.929 4.929c-1.562 1.562 .337 6 4.243 9.9c3.905 3.905 8.337 5.804 9.9 4.242c1.561 -1.562 -.338 -6 -4.244 -9.9c-3.905 -3.905 -8.337 -5.804 -9.9 -4.242"/>',
  'award': '<path d="M12 9m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0"/><path d="M12 15l3.4 5.89l1.598 -3.233l3.598 .232l-3.4 -5.889"/><path d="M6.802 12l-3.4 5.89l3.598 -.233l1.598 3.232l3.4 -5.889"/>',
  'bolt': '<path d="M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11"/>',
  'bomb': '<path d="M15.349 5.349l3.301 3.301a1.2 1.2 0 0 1 0 1.698l-.972 .972a7.5 7.5 0 1 1 -5 -5l.972 -.972a1.2 1.2 0 0 1 1.698 0z"/><path d="M17 7l1.293 -1.293a2.414 2.414 0 0 0 .707 -1.707a1 1 0 0 1 1 -1h1"/><path d="M7 13a3 3 0 0 1 3 -3"/>',
  'book-2': '<path d="M19 4v16h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12z"/><path d="M19 16h-12a2 2 0 0 0 -2 2"/><path d="M9 8h6"/>',
  'books': '<path d="M5 4m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z"/><path d="M9 4m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z"/><path d="M5 8h4"/><path d="M9 16h4"/><path d="M13.803 4.56l2.184 -.53c.562 -.135 1.133 .19 1.282 .732l3.695 13.418a1.02 1.02 0 0 1 -.634 1.219l-.133 .041l-2.184 .53c-.562 .135 -1.133 -.19 -1.282 -.732l-3.695 -13.418a1.02 1.02 0 0 1 .634 -1.219l.133 -.041z"/><path d="M14 9l4 -1"/><path d="M16 16l3.923 -.98"/>',
  'bug': '<path d="M9 9v-1a3 3 0 0 1 6 0v1"/><path d="M8 9h8a6 6 0 0 1 1 3v3a5 5 0 0 1 -10 0v-3a6 6 0 0 1 1 -3"/><path d="M3 13l4 0"/><path d="M17 13l4 0"/><path d="M12 20l0 -6"/><path d="M4 19l3.35 -2"/><path d="M20 19l-3.35 -2"/><path d="M4 7l3.75 2.4"/><path d="M20 7l-3.75 2.4"/>',
  'building-castle': '<path d="M15 19v-2a3 3 0 0 0 -6 0v2a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1v-14h4v3h3v-3h4v3h3v-3h4v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z"/><path d="M3 11l18 0"/>',
  'bulb': '<path d="M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7"/><path d="M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3"/><path d="M9.7 17l4.6 0"/>',
  'chart-bar': '<path d="M3 13a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z"/><path d="M15 9a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z"/><path d="M9 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v14a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z"/><path d="M4 20h14"/>',
  'chess': '<path d="M12 3a3 3 0 0 1 3 3c0 1.113 -.6 2.482 -1.5 3l1.5 7h-6l1.5 -7c-.9 -.518 -1.5 -1.887 -1.5 -3a3 3 0 0 1 3 -3z"/><path d="M8 9h8"/><path d="M6.684 16.772a1 1 0 0 0 -.684 .949v1.279a1 1 0 0 0 1 1h10a1 1 0 0 0 1 -1v-1.28a1 1 0 0 0 -.684 -.948l-2.316 -.772h-6l-2.316 .772z"/>',
  'chess-bishop': '<path d="M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8z"/><path d="M12 4m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M9.5 16c-1.667 0 -2.5 -1.669 -2.5 -3c0 -3.667 1.667 -6 5 -7c3.333 1 5 3.427 5 7c0 1.284 -.775 2.881 -2.325 3l-.175 0h-5z"/><path d="M15 8l-3 3"/><path d="M12 5v1"/>',
  'chess-king': '<path d="M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8z"/><path d="M8.5 16a3.5 3.5 0 1 1 3.163 -5h.674a3.5 3.5 0 1 1 3.163 5z"/><path d="M9 6h6"/><path d="M12 3v8"/>',
  'chess-knight': '<path d="M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8z"/><path d="M9 3l1 3l-3.491 2.148a1 1 0 0 0 .524 1.852h2.967l-2.073 6h7.961l.112 -5c0 -3 -1.09 -5.983 -4 -7c-1.94 -.678 -2.94 -1.011 -3 -1z"/>',
  'chess-queen': '<path d="M16 16l2 -11l-4 4l-2 -5l-2 5l-4 -4l2 11"/><path d="M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8z"/><path d="M12 4m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M6 5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M18 5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  'chess-rook': '<path d="M8 16l-1.447 .724a1 1 0 0 0 -.553 .894v2.382h12v-2.382a1 1 0 0 0 -.553 -.894l-1.447 -.724h-8z"/><path d="M8 16l1 -9h6l1 9"/><path d="M6 4l.5 3h11l.5 -3"/><path d="M10 4v3"/><path d="M14 4v3"/>',
  'circle-check': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 12l2 2l4 -4"/>',
  'circle-number-2': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M10 8h3a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 0 -1 1v2a1 1 0 0 0 1 1h3"/>',
  'comet': '<path d="M15.5 18.5l-3 1.5l.5 -3.5l-2 -2l3 -.5l1.5 -3l1.5 3l3 .5l-2 2l.5 3.5z"/><path d="M4 4l7 7"/><path d="M9 4l3.5 3.5"/><path d="M4 9l3.5 3.5"/>',
  'compass': '<path d="M8 16l2 -6l6 -2l-2 6l-6 2"/><path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M12 3l0 2"/><path d="M12 19l0 2"/><path d="M3 12l2 0"/><path d="M19 12l2 0"/>',
  'crown': '<path d="M12 6l4 6l5 -4l-2 10h-14l-2 -10l5 4z"/>',
  'crown-off': '<path d="M18 18h-13l-1.865 -9.327a.25 .25 0 0 1 .4 -.244l4.465 3.571l1.6 -2.4m1.596 -2.394l.804 -1.206l4 6l4.464 -3.571a.25 .25 0 0 1 .401 .244l-1.363 6.818"/><path d="M3 3l18 18"/>',
  'diamond': '<path d="M6 5h12l3 5l-8.5 9.5a.7 .7 0 0 1 -1 0l-8.5 -9.5l3 -5"/><path d="M10 12l-2 -2.2l.6 -1"/>',
  'fish': '<path d="M16.69 7.44a6.973 6.973 0 0 0 -1.69 4.56c0 1.747 .64 3.345 1.699 4.571"/><path d="M2 9.504c7.715 8.647 14.75 10.265 20 2.498c-5.25 -7.761 -12.285 -6.142 -20 2.504"/><path d="M18 11v.01"/><path d="M11.5 10.5c-.667 1 -.667 2 0 3"/>',
  'flame': '<path d="M12 10.941c2.333 -3.308 .167 -7.823 -1 -8.941c0 3.395 -2.235 5.299 -3.667 6.706c-1.43 1.408 -2.333 3.621 -2.333 5.588c0 3.704 3.134 6.706 7 6.706s7 -3.002 7 -6.706c0 -1.712 -1.232 -4.403 -2.333 -5.588c-2.084 3.353 -3.257 3.353 -4.667 2.235"/>',
  'flask': '<path d="M9 3l6 0"/><path d="M10 9l4 0"/><path d="M10 3v6l-4 11a.7 .7 0 0 0 .5 1h11a.7 .7 0 0 0 .5 -1l-4 -11v-6"/>',
  'gavel': '<path d="M13 10l7.383 7.418c.823 .82 .823 2.148 0 2.967a2.11 2.11 0 0 1 -2.976 0l-7.407 -7.385"/><path d="M6 9l4 4"/><path d="M13 10l-4 -4"/><path d="M3 21h7"/><path d="M6.793 15.793l-3.586 -3.586a1 1 0 0 1 0 -1.414l2.293 -2.293l.5 .5l3 -3l-.5 -.5l2.293 -2.293a1 1 0 0 1 1.414 0l3.586 3.586a1 1 0 0 1 0 1.414l-2.293 2.293l-.5 -.5l-3 3l.5 .5l-2.293 2.293a1 1 0 0 1 -1.414 0z"/>',
  'ghost': '<path d="M5 11a7 7 0 0 1 14 0v7a1.78 1.78 0 0 1 -3.1 1.4a1.65 1.65 0 0 0 -2.6 0a1.65 1.65 0 0 1 -2.6 0a1.65 1.65 0 0 0 -2.6 0a1.78 1.78 0 0 1 -3.1 -1.4v-7"/><path d="M10 10l.01 0"/><path d="M14 10l.01 0"/><path d="M10 14a3.5 3.5 0 0 0 4 0"/>',
  'hand-stop': '<path d="M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5"/><path d="M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5"/><path d="M14 5.5a1.5 1.5 0 0 1 3 0v6.5"/><path d="M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47"/>',
  'heart-broken': '<path d="M19.5 12.572l-7.5 7.428l-7.5 -7.428a5 5 0 1 1 7.5 -6.566a5 5 0 1 1 7.5 6.572"/><path d="M12 6l-2 4l4 3l-2 4v3"/>',
  'horse': '<path d="M7 10l-.85 8.507a1.357 1.357 0 0 0 1.35 1.493h.146a2 2 0 0 0 1.857 -1.257l.994 -2.486a2 2 0 0 1 1.857 -1.257h1.292a2 2 0 0 1 1.857 1.257l.994 2.486a2 2 0 0 0 1.857 1.257h.146a1.37 1.37 0 0 0 1.364 -1.494l-.864 -9.506h-8c0 -3 -3 -5 -6 -5l-3 6l2 2l3 -2z"/><path d="M22 14v-2a3 3 0 0 0 -3 -3"/>',
  'horse-toy': '<path d="M3.5 17.5c5.667 4.667 11.333 4.667 17 0"/><path d="M19 18.5l-2 -8.5l1 -2l2 1l1.5 -1.5l-2.5 -4.5c-5.052 .218 -5.99 3.133 -7 6h-6a3 3 0 0 0 -3 3"/><path d="M5 18.5l2 -9.5"/><path d="M8 20l2 -5h4l2 5"/>',
  'hourglass': '<path d="M6.5 7h11"/><path d="M6.5 17h11"/><path d="M6 20v-2a6 6 0 1 1 12 0v2a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1z"/><path d="M6 4v2a6 6 0 1 0 12 0v-2a1 1 0 0 0 -1 -1h-10a1 1 0 0 0 -1 1z"/>',
  'lock': '<path d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6z"/><path d="M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0"/><path d="M8 11v-4a4 4 0 1 1 8 0v4"/>',
  'masks-theater': '<path d="M13.192 9h6.616a2 2 0 0 1 1.992 2.183l-.567 6.182a4 4 0 0 1 -3.983 3.635h-1.5a4 4 0 0 1 -3.983 -3.635l-.567 -6.182a2 2 0 0 1 1.992 -2.183z"/><path d="M15 13h.01"/><path d="M18 13h.01"/><path d="M15 16.5c1 .667 2 .667 3 0"/><path d="M8.632 15.982a4.037 4.037 0 0 1 -.382 .018h-1.5a4 4 0 0 1 -3.983 -3.635l-.567 -6.182a2 2 0 0 1 1.992 -2.183h6.616a2 2 0 0 1 2 2"/><path d="M6 8h.01"/><path d="M9 8h.01"/><path d="M6 12c.764 -.51 1.528 -.63 2.291 -.36"/>',
  'meat': '<path d="M13.62 8.382l1.966 -1.967a2 2 0 1 1 3.414 -1.415a2 2 0 1 1 -1.413 3.414l-1.82 1.821"/><path d="M5.904 18.596c2.733 2.734 5.9 4 7.07 2.829c1.172 -1.172 -.094 -4.338 -2.828 -7.071c-2.733 -2.734 -5.9 -4 -7.07 -2.829c-1.172 1.172 .094 4.338 2.828 7.071z"/><path d="M7.5 16l1 1"/><path d="M12.975 21.425c3.905 -3.906 4.855 -9.288 2.121 -12.021c-2.733 -2.734 -8.115 -1.784 -12.02 2.121"/>',
  'medal': '<path d="M12 4v3m-4 -3v6m8 -6v6"/><path d="M12 18.5l-3 1.5l.5 -3.5l-2 -2l3 -.5l1.5 -3l1.5 3l3 .5l-2 2l.5 3.5z"/>',
  'medal-2': '<path d="M9 3h6l3 7l-6 2l-6 -2z"/><path d="M12 12l-3 -9"/><path d="M15 11l-3 -8"/><path d="M12 19.5l-3 1.5l.5 -3.5l-2 -2l3 -.5l1.5 -3l1.5 3l3 .5l-2 2l.5 3.5z"/>',
  'meteor': '<path d="M21 3l-5 9h5l-6.891 7.086a6.5 6.5 0 1 1 -8.855 -9.506l7.746 -6.58l-1 5l9 -5z"/><path d="M9.5 14.5m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0"/>',
  'mood-neutral': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 10l.01 0"/><path d="M15 10l.01 0"/>',
  'mood-smile': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 10l.01 0"/><path d="M15 10l.01 0"/><path d="M9.5 15a3.5 3.5 0 0 0 5 0"/>',
  'pin': '<path d="M15 4.5l-4 4l-4 1.5l-1.5 1.5l7 7l1.5 -1.5l1.5 -4l4 -4"/><path d="M9 15l-4.5 4.5"/><path d="M14.5 4l5.5 5.5"/>',
  'player-play': '<path d="M7 4v16l13 -8z"/>',
  'rainbow': '<path d="M22 17c0 -5.523 -4.477 -10 -10 -10s-10 4.477 -10 10"/><path d="M18 17a6 6 0 1 0 -12 0"/><path d="M14 17a2 2 0 1 0 -4 0"/>',
  'refresh': '<path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/>',
  'repeat': '<path d="M4 12v-3a3 3 0 0 1 3 -3h13m-3 -3l3 3l-3 3"/><path d="M20 12v3a3 3 0 0 1 -3 3h-13m3 3l-3 -3l3 -3"/>',
  'ripple': '<path d="M3 7c3 -2 6 -2 9 0s6 2 9 0"/><path d="M3 17c3 -2 6 -2 9 0s6 2 9 0"/><path d="M3 12c3 -2 6 -2 9 0s6 2 9 0"/>',
  'robot': '<path d="M6 4m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z"/><path d="M12 2v2"/><path d="M9 12v9"/><path d="M15 12v9"/><path d="M5 16l4 -2"/><path d="M15 14l4 2"/><path d="M9 18h6"/><path d="M10 8v.01"/><path d="M14 8v.01"/>',
  'robot-face': '<path d="M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2z"/><path d="M9 16c1 .667 2 1 3 1s2 -.333 3 -1"/><path d="M9 7l-1 -4"/><path d="M15 7l1 -4"/><path d="M9 12v-1"/><path d="M15 12v-1"/>',
  'rosette': '<path d="M5 7.2a2.2 2.2 0 0 1 2.2 -2.2h1a2.2 2.2 0 0 0 1.55 -.64l.7 -.7a2.2 2.2 0 0 1 3.12 0l.7 .7c.412 .41 .97 .64 1.55 .64h1a2.2 2.2 0 0 1 2.2 2.2v1c0 .58 .23 1.138 .64 1.55l.7 .7a2.2 2.2 0 0 1 0 3.12l-.7 .7a2.2 2.2 0 0 0 -.64 1.55v1a2.2 2.2 0 0 1 -2.2 2.2h-1a2.2 2.2 0 0 0 -1.55 .64l-.7 .7a2.2 2.2 0 0 1 -3.12 0l-.7 -.7a2.2 2.2 0 0 0 -1.55 -.64h-1a2.2 2.2 0 0 1 -2.2 -2.2v-1a2.2 2.2 0 0 0 -.64 -1.55l-.7 -.7a2.2 2.2 0 0 1 0 -3.12l.7 -.7a2.2 2.2 0 0 0 .64 -1.55v-1"/>',
  'school': '<path d="M22 9l-10 -4l-10 4l10 4l10 -4v6"/><path d="M6 10.6v5.4a6 3 0 0 0 12 0v-5.4"/>',
  'shield': '<path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3"/>',
  'skull': '<path d="M12 4c4.418 0 8 3.358 8 7.5c0 1.901 -.755 3.637 -2 4.96l0 2.54a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-2.54c-1.245 -1.322 -2 -3.058 -2 -4.96c0 -4.142 3.582 -7.5 8 -7.5z"/><path d="M10 17v3"/><path d="M14 17v3"/><path d="M9 11m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M15 11m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  'sparkles': '<path d="M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6z"/>',
  'spiral': '<path d="M10 12.057a1.9 1.9 0 0 0 .614 .743c1.06 .713 2.472 .112 3.043 -.919c.839 -1.513 -.022 -3.368 -1.525 -4.08c-2 -.95 -4.371 .154 -5.24 2.086c-1.095 2.432 .29 5.248 2.71 6.246c2.931 1.208 6.283 -.418 7.438 -3.255c1.36 -3.343 -.557 -7.134 -3.896 -8.41c-3.855 -1.474 -8.2 .68 -9.636 4.422c-1.63 4.253 .823 9.024 5.082 10.576c4.778 1.74 10.118 -.941 11.833 -5.59a9.354 9.354 0 0 0 .577 -2.813"/>',
  'star': '<path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873z"/>',
  'stopwatch': '<path d="M5 13a7 7 0 1 0 14 0a7 7 0 0 0 -14 0z"/><path d="M14.5 10.5l-2.5 2.5"/><path d="M17 8l1 -1"/><path d="M14 3h-4"/>',
  'sword': '<path d="M20 4v5l-9 7l-4 4l-3 -3l4 -4l7 -9z"/><path d="M6.5 11.5l6 6"/>',
  'swords': '<path d="M21 3v5l-11 9l-4 4l-3 -3l4 -4l9 -11z"/><path d="M5 13l6 6"/><path d="M14.32 17.32l3.68 3.68l3 -3l-3.365 -3.365"/><path d="M10 5.5l-2 -2.5h-5v5l3 2.5"/>',
  'target-arrow': '<path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M12 7a5 5 0 1 0 5 5"/><path d="M13 3.055a9 9 0 1 0 7.941 7.945"/><path d="M15 6v3h3l3 -3h-3v-3z"/><path d="M15 9l-3 3"/>',
  'tools-kitchen-2': '<path d="M19 3v12h-5c-.023 -3.681 .184 -7.406 5 -12zm0 12v6h-1v-3m-10 -14v17m-3 -17v3a3 3 0 1 0 6 0v-3"/>',
  'tower': '<path d="M5 3h1a1 1 0 0 1 1 1v2h3v-2a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2h3v-2a1 1 0 0 1 1 -1h1a1 1 0 0 1 1 1v4.394a2 2 0 0 1 -.336 1.11l-1.328 1.992a2 2 0 0 0 -.336 1.11v7.394a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-7.394a2 2 0 0 0 -.336 -1.11l-1.328 -1.992a2 2 0 0 1 -.336 -1.11v-4.394a1 1 0 0 1 1 -1z"/><path d="M10 21v-5a2 2 0 1 1 4 0v5"/>',
  'transform': '<path d="M3 6a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/><path d="M21 11v-3a2 2 0 0 0 -2 -2h-6l3 3m0 -6l-3 3"/><path d="M3 13v3a2 2 0 0 0 2 2h6l-3 -3m0 6l3 -3"/><path d="M15 18a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
  'trending-up': '<path d="M3 17l6 -6l4 4l8 -8"/><path d="M14 7l7 0l0 7"/>',
  'trident': '<path d="M3 6l2 -2v3a7 7 0 0 0 14 0v-3l2 2"/><path d="M12 21v-18l-2 2m4 0l-2 -2"/>',
  'trophy': '<path d="M8 21l8 0"/><path d="M12 17l0 4"/><path d="M7 4l10 0"/><path d="M17 4v8a5 5 0 0 1 -10 0v-8"/><path d="M5 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M19 9m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>',
  'users': '<path d="M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/><path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M21 21v-2a4 4 0 0 0 -3 -3.85"/>',
  'volume-off': '<path d="M15 8a5 5 0 0 1 1.912 4.934m-1.377 2.602a5 5 0 0 1 -.535 .464"/><path d="M17.7 5a9 9 0 0 1 2.362 11.086m-1.676 2.299a9 9 0 0 1 -.686 .615"/><path d="M9.069 5.054l.431 -.554a.8 .8 0 0 1 1.5 .5v2m0 4v8a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l1.294 -1.664"/><path d="M3 3l18 18"/>',
  'walk': '<path d="M13 4m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M7 21l3 -4"/><path d="M16 21l-2 -4l-3 -3l1 -6"/><path d="M6 12l2 -3l4 -1l3 3l3 1"/>',
  'wall': '<path d="M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M4 8h16"/><path d="M20 12h-16"/><path d="M4 16h16"/><path d="M9 4v4"/><path d="M14 8v4"/><path d="M8 12v4"/><path d="M16 12v4"/><path d="M11 16v4"/>',
  'wand': '<path d="M6 21l15 -15l-3 -3l-15 15l3 3"/><path d="M15 6l3 3"/><path d="M9 3a2 2 0 0 0 2 2a2 2 0 0 0 -2 2a2 2 0 0 0 -2 -2a2 2 0 0 0 2 -2"/><path d="M19 13a2 2 0 0 0 2 2a2 2 0 0 0 -2 2a2 2 0 0 0 -2 -2a2 2 0 0 0 2 -2"/>',
  'help-circle': '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M12 16v.01"/><path d="M12 13a2 2 0 0 0 .914 -3.782a1.98 1.98 0 0 0 -2.414 .483"/>',
  'info-circle':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M12 9h.01"/><path d="M11 12h1v4h1"/>',
  'moon': '<path d="M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454z"/>',
  'palette': '<path d="M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25"/><path d="M8.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M12.5 7.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/><path d="M16.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0"/>',
  'search': '<path d="M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0"/><path d="M21 21l-6 -6"/>',
  'history': '<path d="M12 8l0 4l2 2"/><path d="M3.05 11a9 9 0 1 1 .5 4m-.5 5v-5h5"/>',
  'download': '<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-2"/><path d="M7 11l5 5l5 -5"/><path d="M12 4l0 12"/>',
  'copy': '<path d="M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667z"/><path d="M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1"/>',
  'trash': '<path d="M4 7l16 0"/><path d="M10 11l0 6"/><path d="M14 11l0 6"/><path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12"/><path d="M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3"/>',
  'settings': '<path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065z"/><path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
  'sun': '<path d="M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/><path d="M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7"/>',
  'bell': '<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
  'share': '<path d="M3 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M15 6a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M15 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/><path d="M8.7 10.7l6.6 -3.4"/><path d="M8.7 13.3l6.6 3.4"/>',
  'movie': '<path d="M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z"/><path d="M8 4v16"/><path d="M16 4v16"/><path d="M4 8h4"/><path d="M4 16h4"/><path d="M4 12h16"/><path d="M16 8h4"/><path d="M16 16h4"/>',
  'camera': '<path d="M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2"/><path d="M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
  'user': '<path d="M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0"/><path d="M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/>',
  'volume': '<path d="M15 8a5 5 0 0 1 0 8"/><path d="M17.7 5a9 9 0 0 1 0 14"/><path d="M6 15h-2a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h2l3.5 -4.5a.8 .8 0 0 1 1.5 .5v14a.8 .8 0 0 1 -1.5 .5l-3.5 -4.5"/>',
  'circle-x': '<path d="M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0"/><path d="M10 10l4 4m0 -4l-4 4"/>',
  'eye-off': '<path d="M10.585 10.587a2 2 0 0 0 2.829 2.828"/><path d="M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87"/><path d="M3 3l18 18"/>',
  'mood-angry': '<path d="M12 21a9 9 0 1 1 0 -18a9 9 0 0 1 0 18z"/><path d="M8 9l2 1"/><path d="M16 9l-2 1"/><path d="M14.5 16.05a3.5 3.5 0 0 0 -5 0"/>',
  'mood-happy': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 9l.01 0"/><path d="M15 9l.01 0"/><path d="M8 13a4 4 0 1 0 8 0h-8"/>',
  'mood-sad': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 10l.01 0"/><path d="M15 10l.01 0"/><path d="M9.5 15.25a3.5 3.5 0 0 1 5 0"/>',
  'mood-surprised': '<path d="M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 9l.01 0"/><path d="M15 9l.01 0"/><path d="M12 15m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>',
};

function achievementIconSvg(name) {
  return `<svg class="achv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ACHIEVEMENT_ICON_PATHS[name] || ''}</svg>`;
}

// Статичная разметка: <span data-icon="имя"></span> получает иконку при загрузке
document.querySelectorAll('[data-icon]').forEach(el => {
  el.innerHTML = achievementIconSvg(el.dataset.icon);
});

;
// achievements.js
'use strict';
/* =========================================================================
   МОДУЛЬ ДОСТИЖЕНИЙ (Achievements)
   Полностью самодостаточный, расширяемый модуль.
   Чтобы добавить новое достижение — просто добавьте один объект в массив
   ACHIEVEMENTS ниже. Никакой другой логики менять не нужно.
   ========================================================================= */
const Achievements = (function () {

  const STORAGE_KEY = 'chess_achievements_v1';
  const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const MIN_RATED_MOVES = 10; // столько ходов игрока нужно для достижений за качество партии
  const QUEEN_SAC_MATE_PLIES = 20; // 10 полных ходов на мат после потери ферзя

  /* ---------------------------------------------------------------------
     КАТЕГОРИИ
     --------------------------------------------------------------------- */
  const CATEGORIES = [
    { id: 'progress', icon: '♟', label: 'Прогресс' },
    { id: 'wins', icon: '⚔', label: 'Победы' },
    { id: 'tactics', icon: '🧠', label: 'Тактика' },
    { id: 'king', icon: '👑', label: 'Король' },
    { id: 'pawns', icon: '♟', label: 'Пешки' },
    { id: 'stockfish', icon: '🤖', label: 'Против Stockfish' },
    { id: 'characters', icon: '🎭', label: 'Персонажи' },
    { id: 'analysis', icon: '🔍', label: 'Анализ партий' },
    { id: 'time', icon: '⏱', label: 'Время' },
    { id: 'secret', icon: '🎲', label: 'Секретные' },
  ];

  /* ---------------------------------------------------------------------
     ХРАНИЛИЩЕ
     --------------------------------------------------------------------- */
  function defaultData() {
    return {
      unlocked: {},   // id -> { date: ISOString }
      synced: {},     // id -> true, когда достижение записано в Supabase и награда забрана
      stats: {
        gamesPlayed: 0,
        winsTotal: 0,
        currentWinStreak: 0,
        bestWinStreak: 0,
        analysesCount: 0,
        charactersPlayed: [],   // имена персонажей
        aiWinStreak: 0,         // подряд побед над Stockfish (режим ai)
        modesPlayed: [],        // какие режимы игры уже пробовали
        checkTypesGiven: [],    // какими типами фигур игрок уже давал шах (по всем партиям)
        homeEnemiesKilled: 0,   // сколько вражеских фигур убито на главном экране
        lastPlayDay: '',        // последний день с доигранной партией, ГГГГ-ММ-ДД по местному времени
        dayStreak: 0,           // дней подряд с доигранной партией, считая lastPlayDay
        bestDayStreak: 0,       // лучшая серия дней (с сервера — по всем устройствам)
      },
    };
  }

  // Прогресс хранится отдельно для каждого аккаунта; STORAGE_KEY — данные гостя.
  let currentUserId = null;
  let data = loadData();

  function storageKey(userId) { return userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY; }

  function loadData(key = STORAGE_KEY) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw);
      const base = defaultData();
      return {
        unlocked: parsed.unlocked || {},
        synced: parsed.synced || {},
        stats: Object.assign(base.stats, parsed.stats || {}),
      };
    } catch (e) {
      return defaultData();
    }
  }

  function saveData() {
    try { localStorage.setItem(storageKey(currentUserId), JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  // Переносит гостевой прогресс в данные вошедшего пользователя.
  function mergeGuestData(guest) {
    Object.keys(guest.unlocked).forEach((id) => {
      if (!data.unlocked[id]) data.unlocked[id] = guest.unlocked[id];
    });
    const s = data.stats, g = guest.stats;
    ['gamesPlayed', 'winsTotal', 'analysesCount', 'homeEnemiesKilled'].forEach((k) => { s[k] += g[k]; });
    s.bestWinStreak = Math.max(s.bestWinStreak, g.bestWinStreak);
    s.bestDayStreak = Math.max(s.bestDayStreak || 0, g.bestDayStreak || 0);
    if ((g.lastPlayDay || '') > (s.lastPlayDay || '')) { s.lastPlayDay = g.lastPlayDay; s.dayStreak = g.dayStreak; }
    ['charactersPlayed', 'modesPlayed', 'checkTypesGiven'].forEach((k) => {
      s[k] = Array.from(new Set(s[k].concat(g[k])));
    });
  }

  function isUnlocked(id) { return !!data.unlocked[id]; }

  /* ---------------------------------------------------------------------
     СЕССИЯ ТЕКУЩЕЙ ПАРТИИ (сбрасывается при каждой новой игре)
     --------------------------------------------------------------------- */
  let session = freshSession();
  function freshSession() {
    return {
      mode: null,
      playerColor: 'w',
      startTime: null,
      moveCount: 0,           // полуходы
      playerPiecesLost: 0,
      queenLostPly: null,     // на каком полуходе игрок в последний раз потерял ферзя
      sacrificeFlag: false,
      lastUserMove: null,     // { to, piece }
      kingMoves: 0,
      kingWalked: false,
      castled: false,
      playerMoveChecks: [],   // история "дал ли шах" для каждого хода игрока
      firstLossPly: null,     // на каком полуходе игрок впервые потерял фигуру

      // --- новые поля для дополнительных достижений ---
      opponentPiecesLost: 0,       // сколько фигур соперника взял игрок
      capturePieceStreak: 0,       // подряд идущие ходы-взятия игрока ("Снайпер")
      samePieceStreak: 0,          // одна и та же фигура берёт подряд ("Один за всех")
      samePieceSquare: null,
      fastMoveStreak: 0,           // подряд идущие быстрые ходы игрока ("Скорость света")
      lastPlayerMoveTs: null,
      promotedToKnight: false,     // была ли в партии замена пешки на коня
      queenEverMoved: false,       // ходил ли игрок ферзём хоть раз
      castlePly: null,             // на каком полуходе игрок сделал рокировку
      castleFullMove: null,        // на каком полном ходу игрок сделал рокировку
      playerHasCapturedAny: false, // брал ли игрок хоть одну фигуру
      allPawnsAdvanced: false,     // все пешки игрока дошли хотя бы до 4-й горизонтали
      forkCount: 0,                // сколько вилок сделал игрок за партию
      playerRooksLost: 0,          // сколько своих ладей потерял игрок
    };
  }

  function resetSession(payload) {
    session = freshSession();
    lastGameContext = null;
    session.mode = payload.mode;
    session.playerColor = payload.playerColor || 'w';
    session.startTime = Date.now();
  }

  /* ---------------------------------------------------------------------
     ТАКТИЧЕСКИЕ ЭВРИСТИКИ
     --------------------------------------------------------------------- */
  function rcOf(square) {
    const c = square.charCodeAt(0) - 97;
    const r = 8 - parseInt(square[1], 10);
    return [r, c];
  }
  function sqName(r, c) {
    if (r < 0 || r > 7 || c < 0 || c > 7) return null;
    return 'abcdefgh'[c] + (8 - r);
  }
  const SLIDE_DIRS = {
    b: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
    r: [[-1, 0], [1, 0], [0, -1], [0, 1]],
    q: [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]],
  };
  const KNIGHT_OFFS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KING_OFFS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

  // Возвращает список клеток, атакуемых фигурой piece цвета color, стоящей на square (псевдо-легально)
  function attackedSquares(board, square, piece, color) {
    const [r, c] = rcOf(square);
    const out = [];
    if (piece === 'n') {
      KNIGHT_OFFS.forEach(([dr, dc]) => {
        const s = sqName(r + dr, c + dc);
        if (s) out.push(s);
      });
    } else if (piece === 'k') {
      KING_OFFS.forEach(([dr, dc]) => {
        const s = sqName(r + dr, c + dc);
        if (s) out.push(s);
      });
    } else if (piece === 'p') {
      const dr = color === 'w' ? -1 : 1;
      [c - 1, c + 1].forEach((cc) => {
        const s = sqName(r + dr, cc);
        if (s) out.push(s);
      });
    } else if (SLIDE_DIRS[piece]) {
      SLIDE_DIRS[piece].forEach(([dr, dc]) => {
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr <= 7 && cc >= 0 && cc <= 7) {
          const s = sqName(rr, cc);
          out.push(s);
          if (board[rr][cc]) break; // луч останавливается на первой фигуре
          rr += dr; cc += dc;
        }
      });
    }
    return out;
  }

  // Ищет вилку/двойной удар: фигура атакует >=2 чужие фигуры одним ходом
  function detectForkAndDouble(board, square, piece, color) {
    const targets = attackedSquares(board, square, piece, color);
    let valuableHits = 0, anyHits = 0;
    targets.forEach((s) => {
      const [r, c] = rcOf(s);
      const p = board[r][c];
      if (p && p.color !== color) {
        anyHits++;
        if (PIECE_VALUE[p.type] >= 3) valuableHits++;
      }
    });
    return { fork: valuableHits >= 2, doubleAttack: anyHits >= 2 };
  }

  // Ищет связку/шампур вдоль лучей слайдера
  function detectPinAndSkewer(board, square, piece, color) {
    if (!SLIDE_DIRS[piece]) return { pin: false, skewer: false };
    const [r, c] = rcOf(square);
    let pin = false, skewer = false;
    SLIDE_DIRS[piece].forEach(([dr, dc]) => {
      let rr = r + dr, cc = c + dc;
      let first = null;
      while (rr >= 0 && rr <= 7 && cc >= 0 && cc <= 7) {
        const p = board[rr][cc];
        if (p) {
          if (!first) {
            if (p.color !== color) first = p;
            else return; // своя фигура первой — луч бесполезен
          } else {
            if (p.color !== color) {
              if (p.type === 'k') pin = true;
              // Шампур: спереди король или фигура ценнее той, что за ней
              else if (PIECE_VALUE[first.type] > PIECE_VALUE[p.type]) skewer = true;
            }
            return;
          }
        }
        rr += dr; cc += dc;
      }
    });
    return { pin, skewer };
  }

  // Проверяет, что все оставшиеся пешки цвета color стоят хотя бы на 4-й горизонтали
  // (считая от своей стороны доски)
  function checkAllPawnsAdvanced(board, color) {
    let anyPawn = false;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'p' && p.color === color) {
          anyPawn = true;
          const ok = color === 'w' ? r <= 4 : r >= 3;
          if (!ok) return false;
        }
      }
    }
    return anyPawn;
  }

  // Мат поставил именно игрок (payload.checkmate верен и когда мат поставили ему)
  const wonByMate = payload => payload.outcome === 'win' && payload.checkmate;

  /* ---------------------------------------------------------------------
     СПИСОК ДОСТИЖЕНИЙ
     Каждое: id, category, icon, reward, name, desc, secret?, events[], check(ctx)
     icon — имя из js/achievement-icons.js; reward — вопросы за достижение, задаёт
     цвет иконки. Сама награда начисляется из таблицы achievement_rewards.
     ctx = { payload, session, stats }
     progress(stats) -> {current, goal}  (необязательно, для прогресс-бара)
     --------------------------------------------------------------------- */
  const ACHIEVEMENTS = [
    // ===== Прогресс =====
    { id: 'first_game', category: 'progress', icon: 'player-play', reward: 1, name: 'Первые шаги', desc: 'Начать первую партию.',
      events: ['gameStart'], progress: s => ({ current: s.gamesPlayed, goal: 1 }),
      check: ({ stats }) => stats.gamesPlayed >= 1 },
    { id: 'return_10', category: 'progress', icon: 'refresh', reward: 2, name: 'Возвращение', desc: 'Сыграть 10 партий.',
      events: ['gameStart'], progress: s => ({ current: s.gamesPlayed, goal: 10 }),
      check: ({ stats }) => stats.gamesPlayed >= 10 },
    { id: 'veteran_100', category: 'progress', icon: 'medal', reward: 5, name: 'Ветеран', desc: 'Сыграть 100 партий.',
      events: ['gameStart'], progress: s => ({ current: s.gamesPlayed, goal: 100 }),
      check: ({ stats }) => stats.gamesPlayed >= 100 },
    { id: 'legend_1000', category: 'progress', icon: 'crown', reward: 25, name: 'Легенда', desc: 'Сыграть 1000 партий.',
      events: ['gameStart'], progress: s => ({ current: s.gamesPlayed, goal: 1000 }),
      check: ({ stats }) => stats.gamesPlayed >= 1000 },
    // Серия дней: день засчитывается, когда в нём доиграна партия (см. notePlayDay)
    { id: 'day_streak_3', category: 'progress', icon: 'calendar', reward: 2, name: 'Три дня подряд', desc: 'Играть 3 дня подряд.',
      events: ['gameEnd', 'dayStreak'], progress: s => ({ current: activeDayStreak(s), goal: 3 }),
      check: ({ stats }) => stats.bestDayStreak >= 3 },
    { id: 'day_streak_7', category: 'progress', icon: 'calendar-check', reward: 5, name: 'Неделя без пропусков', desc: 'Играть 7 дней подряд.',
      events: ['gameEnd', 'dayStreak'], progress: s => ({ current: activeDayStreak(s), goal: 7 }),
      check: ({ stats }) => stats.bestDayStreak >= 7 },
    { id: 'day_streak_30', category: 'progress', icon: 'flame', reward: 10, name: 'Месяц за доской', desc: 'Играть 30 дней подряд.',
      events: ['gameEnd', 'dayStreak'], progress: s => ({ current: activeDayStreak(s), goal: 30 }),
      check: ({ stats }) => stats.bestDayStreak >= 30 },
    { id: 'day_streak_100', category: 'progress', icon: 'star', reward: 25, name: 'Сто дней', desc: 'Играть 100 дней подряд.',
      events: ['gameEnd', 'dayStreak'], progress: s => ({ current: activeDayStreak(s), goal: 100 }),
      check: ({ stats }) => stats.bestDayStreak >= 100 },

    // ===== Победы =====
    { id: 'first_win', category: 'wins', icon: 'trophy', reward: 2, name: 'Первая победа', desc: 'Выиграть первую партию.',
      events: ['gameEnd'], check: ({ stats }) => stats.winsTotal >= 1 },
    { id: 'streak_3', category: 'wins', icon: 'flame', reward: 2, name: 'Серия', desc: 'Выиграть 3 партии подряд.',
      events: ['gameEnd'], progress: s => ({ current: s.bestWinStreak, goal: 3 }),
      check: ({ stats }) => stats.currentWinStreak >= 3 },
    { id: 'streak_10', category: 'wins', icon: 'meteor', reward: 10, name: 'Неудержимый', desc: 'Выиграть 10 партий подряд.',
      events: ['gameEnd'], progress: s => ({ current: s.bestWinStreak, goal: 10 }),
      check: ({ stats }) => stats.currentWinStreak >= 10 },
    { id: 'ruthless', category: 'wins', icon: 'skull', reward: 5, name: 'Безжалостный', desc: 'Выиграть без потери фигур.',
      events: ['gameEnd'], check: ({ payload, session }) => payload.outcome === 'win' && session.playerPiecesLost === 0 },
    { id: 'speed_blitz', category: 'wins', icon: 'bolt', reward: 2, name: 'Блиц', desc: 'Победить менее чем за 30 ходов.',
      events: ['gameEnd'], check: ({ payload }) => payload.outcome === 'win' && payload.totalFullMoves != null && payload.totalFullMoves < 30 },
    { id: 'iron_defense', category: 'wins', icon: 'wall', reward: 2, name: 'Железная защита', desc: 'Не потерять ни одной фигуры до 20-го хода.',
      events: ['move'], check: ({ session }) => session.moveCount >= 40 && session.playerPiecesLost === 0 },

    // ===== Тактика =====
    { id: 'fork', category: 'tactics', icon: 'tools-kitchen-2', reward: 1, name: 'Вилка', desc: 'Выполнить вилку.', events: ['tactic'],
      check: ({ payload }) => !!payload.fork },
    { id: 'pin', category: 'tactics', icon: 'pin', reward: 1, name: 'Связка', desc: 'Выиграть фигуру благодаря связке.', events: ['tactic'],
      check: ({ payload }) => !!payload.pin },
    { id: 'skewer', category: 'tactics', icon: 'sword', reward: 1, name: 'Шампур', desc: 'Выполнить шампур.', events: ['tactic'],
      check: ({ payload }) => !!payload.skewer },
    { id: 'double_attack', category: 'tactics', icon: 'arrows-split-2', reward: 1, name: 'Двойной удар', desc: 'Выполнить двойную атаку.', events: ['tactic'],
      check: ({ payload }) => !!payload.doubleAttack },
    { id: 'sacrifice', category: 'tactics', icon: 'bomb', reward: 5, name: 'Жертва', desc: 'Пожертвовать фигуру и выиграть партию.',
      events: ['gameEnd'], check: ({ payload, session }) => payload.outcome === 'win' && session.sacrificeFlag },
    { id: 'mate_2', category: 'tactics', icon: 'circle-number-2', reward: 5, name: 'Мат в четыре хода', desc: 'Поставить мат за первые четыре хода партии.',
      events: ['gameEnd'], check: ({ payload, session }) => wonByMate(payload) && session.playerMoveChecks.length <= 4 },
    { id: 'mate_queen', category: 'tactics', icon: 'chess-queen', reward: 1, name: 'Мат ферзём', desc: 'Поставить мат ферзём.',
      events: ['gameEnd'], check: ({ payload }) => wonByMate(payload) &&payload.matingPiece === 'q' },
    { id: 'mate_knight', category: 'tactics', icon: 'chess-knight', reward: 2, name: 'Мат конём', desc: 'Поставить мат конём.',
      events: ['gameEnd'], check: ({ payload }) => wonByMate(payload) &&payload.matingPiece === 'n' },
    { id: 'mate_rook', category: 'tactics', icon: 'chess-rook', reward: 2, name: 'Мат ладьёй', desc: 'Поставить мат ладьёй.',
      events: ['gameEnd'], check: ({ payload }) => wonByMate(payload) &&payload.matingPiece === 'r' },
    { id: 'mate_two_bishops', category: 'tactics', icon: 'chess-bishop', reward: 5, name: 'Мат двумя слонами', desc: 'Поставить мат, имея на доске обоих слонов.',
      events: ['gameEnd'], check: ({ payload }) => wonByMate(payload) &&payload.matingPiece === 'b' && payload.matingSideBishops >= 2 },
    { id: 'mate_two_knights', category: 'tactics', icon: 'horse', reward: 5, name: 'Мат двумя конями', desc: 'Поставить мат, когда на доске оба ваших коня.', secret: true,
      events: ['gameEnd'], check: ({ payload }) => wonByMate(payload) &&payload.matingPiece === 'n' && payload.matingSideKnights >= 2 },

    // ===== Король =====
    { id: 'castle', category: 'king', icon: 'shield', reward: 1, name: 'Рокировка', desc: 'Сделать рокировку.', events: ['move'],
      check: ({ session }) => session.castled },
    { id: 'king_warrior', category: 'king', icon: 'swords', reward: 2, name: 'Король-воин', desc: 'Сделать 10 ходов королём за партию.',
      events: ['move'], check: ({ session }) => session.kingMoves >= 10 },
    { id: 'king_walk', category: 'king', icon: 'chess-king', reward: 5, name: 'Королевская прогулка', desc: 'Победить после длинного похода королём через половину доски.',
      events: ['gameEnd'], check: ({ payload, session }) => payload.outcome === 'win' && session.kingWalked },

    // ===== Пешки =====
    { id: 'queen_promo', category: 'pawns', icon: 'arrow-big-up-lines', reward: 2, name: 'Да здравствует ферзь', desc: 'Провести пешку в ферзя.',
      events: ['move'], check: ({ payload }) => payload.promotion === 'q' },
    { id: 'underpromotion', category: 'pawns', icon: 'transform', reward: 2, name: 'Необычный выбор', desc: 'Превратить пешку не в ферзя.',
      events: ['move'], check: ({ payload }) => !!payload.promotion && payload.promotion !== 'q' },
    { id: 'en_passant', category: 'pawns', icon: 'walk', reward: 2, name: 'А вы знали?', desc: 'Взять пешкой на проходе.',
      events: ['move'], check: ({ payload }) => !!payload.enPassant },

    // ===== Против Stockfish =====
    { id: 'beat_easy', category: 'stockfish', icon: 'mood-smile', reward: 2, name: 'Лёгкий уровень', desc: 'Победить Stockfish на уровне до 1400.',
      events: ['gameEnd'], check: ({ payload }) => payload.mode === 'ai' && payload.outcome === 'win' && payload.skillLevel <= 8 },
    { id: 'beat_medium', category: 'stockfish', icon: 'mood-neutral', reward: 5, name: 'Средний уровень', desc: 'Победить Stockfish на уровне от 1600 до 2500.',
      events: ['gameEnd'], check: ({ payload }) => payload.mode === 'ai' && payload.outcome === 'win' && payload.skillLevel > 8 && payload.skillLevel < 20 },
    { id: 'beat_hard', category: 'stockfish', icon: 'robot', reward: 25, name: 'Сложный уровень', desc: 'Победить Stockfish на максимальном уровне.',
      events: ['gameEnd'], check: ({ payload }) => payload.mode === 'ai' && payload.outcome === 'win' && payload.skillLevel >= 20 },
    { id: 'rating_1500', category: 'stockfish', icon: 'trending-up', reward: 10, name: 'Рейтинг', desc: 'Достичь рейтинга 1500.',
      events: ['rating'], check: ({ payload }) => payload.elo >= 1500 },
    { id: 'perfect_game', category: 'stockfish', icon: 'diamond', reward: 5, name: 'Идеальная партия', desc: 'Качество партии выше 95%.',
      events: ['analysis'], check: ({ payload }) => payload.playerAccuracy >= 95 },

    // ===== Персонажи =====
    { id: 'first_character', category: 'characters', icon: 'masks-theater', reward: 1, name: 'Первый персонаж', desc: 'Сыграть с первым персонажем.',
      events: ['gameStart'], check: ({ stats }) => stats.charactersPlayed.length >= 1 },
    { id: 'collector', category: 'characters', icon: 'users', reward: 2, name: 'Коллекционер', desc: 'Сыграть против 10 разных персонажей.',
      events: ['gameStart'], progress: s => ({ current: s.charactersPlayed.length, goal: 10 }),
      check: ({ stats }) => stats.charactersPlayed.length >= 10 },
    { id: 'legend_beater', category: 'characters', icon: 'wand', reward: 10, name: 'Победитель легенд', desc: 'Победить персонажа с Elo выше 2500.',
      events: ['gameEnd'], check: ({ payload }) => payload.mode === 'characters' && payload.outcome === 'win' && payload.characterElo > 2500 },

    // ===== Анализ партий =====
    { id: 'first_analysis', category: 'analysis', icon: 'chart-bar', reward: 1, name: 'Первый анализ', desc: 'Проанализировать первую партию.',
      events: ['analysis'], progress: s => ({ current: s.analysesCount, goal: 1 }),
      check: ({ stats }) => stats.analysesCount >= 1 },
    { id: 'analyst_50', category: 'analysis', icon: 'books', reward: 5, name: 'Аналитик', desc: 'Проанализировать 50 партий.',
      events: ['analysis'], progress: s => ({ current: s.analysesCount, goal: 50 }),
      check: ({ stats }) => stats.analysesCount >= 50 },
    { id: 'best_move_view', category: 'analysis', icon: 'bulb', reward: 1, name: 'Лучший ход', desc: 'Посмотреть лучший ход в анализе партии.',
      events: ['bestMoveView'], check: () => true },

    // ===== Время =====
    { id: 'bullet_win', category: 'time', icon: 'stopwatch', reward: 5, name: 'Пуля', desc: 'Победить менее чем за минуту.',
      events: ['gameEnd'], check: ({ payload }) => payload.outcome === 'win' && payload.elapsedMs != null && payload.elapsedMs < 60000 },
    { id: 'patient', category: 'time', icon: 'hourglass', reward: 2, name: 'Терпеливый', desc: 'Сыграть партию длительностью более часа.',
      events: ['gameEnd'], check: ({ payload }) => payload.elapsedMs != null && payload.elapsedMs > 3600000 },
    { id: 'last_second', category: 'time', icon: 'alarm', reward: 5, name: 'Последняя секунда', desc: 'Победить, имея менее 5 секунд на часах.',
      events: ['gameEnd'], check: ({ payload }) => payload.outcome === 'win' && payload.ownTimeLeft != null && payload.ownTimeLeft < 5 },

    // ===== Секретные =====
    { id: 'stalemate', category: 'secret', icon: 'hand-stop', reward: 2, name: 'Пат', desc: 'Закончить партию патом.', secret: true,
      events: ['gameEnd'], check: ({ payload }) => !!payload.stalemate },
    { id: 'threefold', category: 'secret', icon: 'repeat', reward: 2, name: 'Троекратное повторение', desc: 'Закончить партию троекратным повторением позиции.', secret: true,
      events: ['gameEnd'], check: ({ payload }) => !!payload.threefold },
    { id: 'queen_sac', category: 'secret', icon: 'heart-broken', reward: 5, name: 'Жертва ферзя', desc: 'Поставить мат не позже чем через 10 ходов после потери своего ферзя.', secret: true,
      events: ['gameEnd'], check: ({ payload, session }) => wonByMate(payload) && session.queenLostPly != null &&
        session.moveCount - session.queenLostPly <= QUEEN_SAC_MATE_PLIES },
    { id: 'comeback', category: 'secret', icon: 'arrow-back-up', reward: 10, name: 'Камбэк', desc: 'Выиграть партию, в которой ваша оценка позиции опускалась ниже -8.', secret: true,
      events: ['analysis'], check: ({ payload }) => payload.outcome === 'win' && payload.minPlayerEval != null && payload.minPlayerEval < -800 },
    { id: 'flawless', category: 'secret', icon: 'circle-check', reward: 5, name: 'Безошибочная партия', desc: 'Пройти анализ партии без единой ошибки.', secret: true,
      events: ['analysis'], check: ({ payload }) => payload.playerHasMistake === false },

    // ===== Новые достижения =====
    { id: 'grandmaster_acc', category: 'analysis', icon: 'school', reward: 10, name: 'Гроссмейстер', desc: 'Сыграть партию с точностью 98% и выше.',
      events: ['analysis'], check: ({ payload }) => payload.playerAccuracy >= 98 },
    { id: 'opening_prep', category: 'analysis', icon: 'book-2', reward: 10, name: 'Идеальная дебютная подготовка',
      desc: 'Первые 15 ходов партии совпали с лучшей линией движка.',
      events: ['analysis'], check: ({ payload }) => !!payload.openingPerfect },

    { id: 'predator', category: 'tactics', icon: 'fish', reward: 10, name: 'Хищник', desc: 'Съесть все фигуры соперника, кроме короля.',
      events: ['move'], check: ({ session }) => session.opponentPiecesLost >= 15 },
    { id: 'one_for_all', category: 'tactics', icon: 'medal-2', reward: 5, name: 'Один за всех', desc: 'Одной фигурой взять 5 фигур соперника подряд.',
      events: ['move'], check: ({ session }) => session.samePieceStreak >= 5 },
    { id: 'speed_of_light', category: 'time', icon: 'comet', reward: 5, name: 'Скорость света', desc: 'Сделать 20 ходов подряд быстрее чем за 0.5 секунды.',
      events: ['move'], check: ({ session }) => session.fastMoveStreak >= 20 },
    { id: 'terminator', category: 'stockfish', icon: 'robot-face', reward: 10, name: 'Терминатор', desc: 'Выиграть 20 партий подряд против Stockfish.',
      events: ['gameEnd'], progress: s => ({ current: s.aiWinStreak, goal: 20 }),
      check: ({ stats }) => stats.aiWinStreak >= 20 },
    { id: 'invisible_threat', category: 'tactics', icon: 'ghost', reward: 10, name: 'Невидимая угроза',
      desc: 'Поставить мат, не давая ни одного шаха до самого последнего хода.',
      events: ['gameEnd'], check: ({ payload, session }) => {
        if (payload.outcome !== 'win' || !payload.checkmate) return false;
        const checks = session.playerMoveChecks;
        if (!checks.length) return false;
        return checks[checks.length - 1] === true && checks.slice(0, -1).every(c => c === false);
      } },
    { id: 'sniper', category: 'tactics', icon: 'target-arrow', reward: 5, name: 'Снайпер', desc: 'Сделать минимум 8 ходов подряд — и каждый со взятием.',
      events: ['move'], check: ({ session }) => session.capturePieceStreak >= 8 },

    { id: 'meta_25', category: 'progress', icon: 'award', reward: 5, name: 'Коллекционер (25%)', desc: 'Открыть 25% всех достижений.',
      events: ['meta'], check: () => (baseUnlockedCount() / baseAchievementsCount()) >= 0.25 },
    { id: 'meta_50', category: 'progress', icon: 'rosette', reward: 10, name: 'Коллекционер (50%)', desc: 'Открыть 50% всех достижений.',
      events: ['meta'], check: () => (baseUnlockedCount() / baseAchievementsCount()) >= 0.5 },
    { id: 'meta_100', category: 'progress', icon: 'sparkles', reward: 25, name: 'Коллекционер (100%)', desc: 'Открыть 100% всех достижений.',
      events: ['meta'], check: () => (baseUnlockedCount() / baseAchievementsCount()) >= 1 },

    { id: 'explorer', category: 'progress', icon: 'compass', reward: 2, name: 'Исследователь', desc: 'Попробовать все режимы игры.',
      events: ['gameStart'], progress: s => ({ current: s.modesPlayed.length, goal: 3 }),
      check: ({ stats }) => stats.modesPlayed.length >= 3 },
    { id: 'crowd_favorite', category: 'characters', icon: 'star', reward: 5, name: 'Любимец публики', desc: 'Сыграть против 25 разных персонажей.',
      events: ['gameStart'], progress: s => ({ current: s.charactersPlayed.length, goal: 25 }),
      check: ({ stats }) => stats.charactersPlayed.length >= 25 },

    // ===== Секретные (дополнительные) =====
    { id: 'pawn_mate', category: 'secret', icon: 'chess', reward: 5, name: 'Мат пешкой', desc: 'Поставить мат пешкой.', secret: true,
      events: ['gameEnd'], check: ({ payload }) => wonByMate(payload) &&payload.matingPiece === 'p' },
    { id: 'humble_hero', category: 'secret', icon: 'horse-toy', reward: 5, name: 'Скромный герой', desc: 'Выиграть партию, превратив пешку в коня.', secret: true,
      events: ['gameEnd'], check: ({ payload, session }) => payload.outcome === 'win' && session.promotedToKnight },
    { id: 'instant_justice', category: 'secret', icon: 'gavel', reward: 10, name: 'Мгновенная расправа', desc: 'Поставить мат сразу через ход после рокировки.', secret: true,
      events: ['gameEnd'], check: ({ payload, session }) => payload.outcome === 'win' && payload.checkmate &&
        session.castlePly != null && (session.moveCount - session.castlePly === 2) },
    { id: 'queenless_win', category: 'secret', icon: 'crown-off', reward: 5, name: 'Без ферзя', desc: 'Выиграть партию, ни разу не сходив ферзём.', secret: true,
      events: ['gameEnd'], check: ({ payload, session }) => payload.outcome === 'win' && !session.queenEverMoved },
    { id: 'early_castle', category: 'secret', icon: 'building-castle', reward: 2, name: 'Ранняя рокировка', desc: 'Сделать рокировку на 5-м ходу.', secret: true,
      events: ['move'], check: ({ session }) => session.castleFullMove === 5 },
    { id: 'quiet_game', category: 'secret', icon: 'volume-off', reward: 10, name: 'Тихая игра', desc: 'Поставить мат, не сделав ни одного взятия.', secret: true,
      events: ['gameEnd'], check: ({ payload, session }) => wonByMate(payload) && !session.playerHasCapturedAny },
    { id: 'pawn_wave', category: 'secret', icon: 'ripple', reward: 2, name: 'Пешечный прорыв', desc: 'Продвинуть все свои пешки вперёд за одну партию.', secret: true,
      events: ['move'], check: ({ session }) => session.allPawnsAdvanced },
    { id: 'triple_fork', category: 'secret', icon: 'trident', reward: 5, name: 'Тройная вилка', desc: 'Выполнить вилку трижды за одну партию.', secret: true,
      events: ['tactic'], check: ({ session }) => session.forkCount >= 3 },
    { id: 'universal_threat', category: 'secret', icon: 'rainbow', reward: 2, name: 'Универсальная угроза', desc: 'Объявить шах пятью разными типами фигур (за все партии).', secret: true,
      events: ['move'], check: ({ stats }) => stats.checkTypesGiven.length >= 5 },
    { id: 'rook_sacrifice', category: 'secret', icon: 'tower', reward: 5, name: 'Ладейная жертва', desc: 'Выиграть партию, потеряв обе ладьи.', secret: true,
      events: ['gameEnd'], check: ({ payload, session }) => payload.outcome === 'win' && session.playerRooksLost >= 2 },
    { id: 'char_naruto', category: 'secret', icon: 'spiral', reward: 1, name: 'Даттебайо', desc: 'Сыграть партию против персонажа Наруто.', secret: true,
      events: ['gameStart'], check: ({ payload }) => !!(payload.character && /наруто|naruto/i.test(payload.character.name || '')) },
    { id: 'char_walter', category: 'secret', icon: 'flask', reward: 1, name: 'Скажи моё имя', desc: 'Сыграть партию против персонажа Уолтера Уайта.', secret: true,
      events: ['gameStart'], check: ({ payload }) => !!(payload.character && /уолтер\s*уайт|walter\s*white|гейзенберг|heisenberg/i.test(payload.character.name || '')) },
    { id: 'char_einstein', category: 'secret', icon: 'atom', reward: 1, name: 'Теория относительности', desc: 'Сыграть партию против персонажа Эйнштейна.', secret: true,
      events: ['gameStart'], check: ({ payload }) => !!(payload.character && /эйнштейн|einstein/i.test(payload.character.name || '')) },
    { id: 'char_lelouch', category: 'secret', icon: 'eye', reward: 1, name: 'Подчинись мне', desc: 'Сыграть партию против персонажа Лелуша Британского.', secret: true,
      events: ['gameStart'], check: ({ payload }) => !!(payload.character && /лелуш|lelouch/i.test(payload.character.name || '')) },
    { id: 'char_spongebob', category: 'secret', icon: 'bubble', reward: 1, name: 'Я готов!', desc: 'Сыграть партию против персонажа Спанч Боба.', secret: true,
      events: ['gameStart'], check: ({ payload }) => !!(payload.character && /спанч\s*боб|губка\s*боб|sponge\s*bob/i.test(payload.character.name || '')) },
    { id: 'char_mrbeast', category: 'secret', icon: 'coin', reward: 1, name: 'Миллион долларов', desc: 'Сыграть партию против персонажа Мистера Биста.', secret: true,
      events: ['gameStart'], check: ({ payload }) => !!(payload.character && /мистер\s*бист|mr\.?\s*beast/i.test(payload.character.name || '')) },
    { id: 'char_carlsen', category: 'secret', icon: 'brain', reward: 1, name: 'Лучший в истории', desc: 'Сыграть партию против персонажа Магнуса Карлсена.', secret: true,
      events: ['gameStart'], check: ({ payload }) => !!(payload.character && /магнус|карлсен|magnus|carlsen/i.test(payload.character.name || '')) },
    { id: 'home_enemy_slayer2', category: 'secret', icon: 'meat', reward: 5, name: 'Пожиратель врагов', desc: 'Убить 1000 вражеских фигур на главном экране конями.', secret: true,
      events: ['homeEnemyKill'], check: ({ stats }) => stats.homeEnemiesKilled >= 1000 },
  ];

  ACHIEVEMENTS.forEach((def) => { def.name = t(def.name); def.desc = t(def.desc); });

  // Число достижений/открытых достижений без учёта мета-достижений "Коллекционер" —
  // иначе они не смогли бы разблокироваться сами от себя.
  function baseAchievementsCount() { return ACHIEVEMENTS.filter(a => !a.id.startsWith('meta_')).length; }
  function baseUnlockedCount() { return ACHIEVEMENTS.filter(a => !a.id.startsWith('meta_') && isUnlocked(a.id)).length; }

  /* ---------------------------------------------------------------------
     ЛОГИКА РАЗБЛОКИРОВКИ
     --------------------------------------------------------------------- */
  const toastQueue = [];
  let toastShowing = false;

  function unlock(def) {
    if (isUnlocked(def.id)) return;
    data.unlocked[def.id] = { date: new Date().toISOString() };
    saveData();
    syncAchievementToSupabase(def.id);
    toastQueue.push(def);
    processToastQueue();
    // Подсказка к первому достижению — js/onboarding.js
    window.dispatchEvent(new CustomEvent('achievement-unlocked', { detail: { id: def.id, name: def.name, reward: def.reward } }));
    // Пересчитываем процентные ("Коллекционер") достижения при каждой новой разблокировке
    if (!def.id.startsWith('meta_')) runChecks('meta', {});
  }

  // Записывает разблокированное достижение в таблицу achievements Supabase.
  // Работает только для залогиненных пользователей — у гостя достижение
  // остаётся несинхронизированным и уйдёт на сервер после входа (см. setUser()).
  async function syncAchievementToSupabase(achievementKey) {
    const userId = currentUserId;
    if (!userId || typeof sb === 'undefined') return;
    const { error } = await sb
      .from('achievements')
      .upsert({ user_id: userId, achievement_key: achievementKey },
              { onConflict: 'user_id,achievement_key', ignoreDuplicates: true });
    if (error) { console.error('Не удалось синхронизировать достижение с Supabase:', error); return; }
    // Награда за достижение — бонусные вопросы нейросети (выдаётся один раз).
    const { data: reward, error: rewardError } = await sb.rpc('claim_achievement_reward', { p_achievement_key: achievementKey });
    if (rewardError) { console.error('Не удалось получить награду за достижение:', rewardError); return; }
    if (userId === currentUserId) {
      data.synced[achievementKey] = true;
      saveData();
    }
    if (reward?.[0]?.granted > 0 && typeof window.refreshChatQuota === 'function') window.refreshChatQuota();
  }

  // Подтягивает достижения аккаунта с сервера и досылает те, что туда не дошли.
  async function syncWithServer() {
    const userId = currentUserId;
    if (!userId || typeof sb === 'undefined') return;
    const { data: rows, error } = await sb
      .from('achievements')
      .select('achievement_key, unlocked_at')
      .eq('user_id', userId);
    if (error) { console.error('Не удалось загрузить достижения из Supabase:', error); return; }
    if (userId !== currentUserId) return;

    rows.forEach((row) => {
      const id = row.achievement_key;
      if (!ACHIEVEMENTS.some(a => a.id === id)) return;
      data.synced[id] = true;
      if (!data.unlocked[id]) data.unlocked[id] = { date: row.unlocked_at || new Date().toISOString() };
    });
    saveData();

    const unsent = ACHIEVEMENTS.map(a => a.id).filter(id => isUnlocked(id) && !data.synced[id]);
    for (const id of unsent) await syncAchievementToSupabase(id);
    // Награды выдаются не больше 15 вопросов в сутки — остаток очереди забираем при каждом входе.
    if (!unsent.length) {
      const { data: reward } = await sb.rpc('claim_pending_achievement_rewards');
      if (reward?.[0]?.granted > 0 && typeof window.refreshChatQuota === 'function') window.refreshChatQuota();
    }
    if (userId === currentUserId) runChecks('meta', {});
  }

  // Переключает прогресс на вошедшего пользователя (null — на гостя). Гостевой
  // прогресс переходит в аккаунт, поэтому при следующем выходе гость начинает с нуля.
  async function setUser(userId) {
    const nextUserId = userId || null;
    if (nextUserId === currentUserId) return;
    const guest = currentUserId ? null : data;
    currentUserId = nextUserId;
    data = loadData(storageKey(nextUserId));
    if (!nextUserId) return;
    if (guest) {
      mergeGuestData(guest);
      saveData();
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    }
    await syncWithServer();
  }

  function processToastQueue() {
    if (toastShowing || !toastQueue.length) return;
    const def = toastQueue.shift();
    toastShowing = true;
    const container = ensureToastContainer();
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `achv-toast achv-tier-${def.reward}`;
    el.innerHTML = `
      <span class="achv-toast-icon" aria-hidden="true">${achievementIconSvg(def.icon)}</span>
      <span class="achv-toast-body">
        <span class="achv-toast-title">${t('Новое достижение')}</span>
        <span class="achv-toast-name">${escapeHtmlLocal(def.name)}</span>
        <span class="achv-toast-desc">${escapeHtmlLocal(def.secret ? t('Секретное достижение открыто') : def.desc)}</span>
      </span>`;
    container.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    let timer;
    function dismiss() {
      if (el.disabled) return;
      clearTimeout(timer);
      el.classList.remove('show');
      el.classList.add('hide');
      el.disabled = true;
      setTimeout(() => {
        el.remove();
        toastShowing = false;
        processToastQueue();
      }, 350);
    }
    function scheduleDismiss() {
      clearTimeout(timer);
      if (!el.disabled && !el.matches(':hover, :focus')) timer = setTimeout(dismiss, 3400);
    }
    el.addEventListener('click', () => {
      if (openAchievementCard(def.id)) dismiss();
    });
    for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) {
      el.addEventListener(event, scheduleDismiss);
    }
    scheduleDismiss();
  }

  function ensureToastContainer() {
    let c = document.getElementById('achvToastContainer');
    if (!c) {
      c = document.createElement('div');
      c.id = 'achvToastContainer';
      document.body.appendChild(c);
    }
    return c;
  }

  function escapeHtmlLocal(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function runChecks(eventName, payload) {
    ACHIEVEMENTS.forEach((def) => {
      if (!def.events.includes(eventName)) return;
      if (isUnlocked(def.id)) return;
      try {
        if (def.check({ payload: payload || {}, session, stats: data.stats })) unlock(def);
      } catch (e) { /* достижение не должно ломать приложение */ }
    });
  }

  /* ---------------------------------------------------------------------
     ОБРАБОТКА СОБЫТИЙ ИЗ ПРИЛОЖЕНИЯ
     --------------------------------------------------------------------- */
  function track(eventName, payload = {}) {
    switch (eventName) {
      case 'gameStart': {
        resetSession(payload);
        data.stats.gamesPlayed++;
        if (payload.mode === 'characters' && payload.character && payload.character.name) {
          const set = new Set(data.stats.charactersPlayed);
          set.add(payload.character.name);
          data.stats.charactersPlayed = Array.from(set);
        }
        if (payload.mode) {
          const modes = new Set(data.stats.modesPlayed);
          modes.add(payload.mode);
          data.stats.modesPlayed = Array.from(modes);
        }
        saveData();
        break;
      }
      case 'move': {
        handleMove(payload);
        break;
      }
      case 'gameEnd': {
        handleGameEnd(payload);
        break;
      }
      case 'analysis': {
        data.stats.analysesCount++;
        saveData();
        break;
      }
      // Серия дней с сервера (js/push.js) — учитывает партии с других устройств
      case 'dayStreak': {
        const streak = Number(payload.streak) || 0;
        const s = data.stats;
        s.bestDayStreak = Math.max(s.bestDayStreak || 0, streak);
        if (payload.playedToday && streak > (s.lastPlayDay === localDay() ? s.dayStreak || 0 : 0)) {
          s.dayStreak = streak;
          s.lastPlayDay = localDay();
        }
        saveData();
        break;
      }
      case 'homeEnemyKill': {
        data.stats.homeEnemiesKilled = (data.stats.homeEnemiesKilled || 0) + 1;
        saveData();
        break;
      }
      default: break;
    }
    runChecks(eventName, payload);
  }

  function handleMove(payload) {
    const move = payload.move;
    const isPlayerSide = payload.mode === 'friend' ? true : (move.color === payload.playerColor);
    session.moveCount++;

    // Рокировка
    if (move.flags && (move.flags.includes('k') || move.flags.includes('q')) && isPlayerSide) {
      session.castled = true;
    }
    // Король
    if (move.piece === 'k' && !(move.flags && (move.flags.includes('k') || move.flags.includes('q')))) {
      if (isPlayerSide) {
        session.kingMoves++;
        const [r2] = rcOf(move.to);
        const homeRank = payload.playerColor === 'w' ? 7 : 0;
        if (Math.abs(r2 - homeRank) >= 4) session.kingWalked = true;
      }
    }
    // Превращение
    if (move.flags && move.flags.includes('p')) {
      payload.promotion = move.promotion;
      if (isPlayerSide && move.promotion === 'n') session.promotedToKnight = true;
    }
    // Взятие на проходе
    if (move.flags && move.flags.includes('e')) {
      payload.enPassant = true;
    }
    // Ферзь игрока хоть раз сходил
    if (isPlayerSide && move.piece === 'q') session.queenEverMoved = true;
    // Рокировка: запоминаем момент (для "мгновенной расправы" и "ранней рокировки")
    if (isPlayerSide && move.flags && (move.flags.includes('k') || move.flags.includes('q'))) {
      session.castlePly = session.moveCount;
      session.castleFullMove = Math.ceil(session.moveCount / 2);
    }
    // Потеря фигур игроком
    if (move.captured && isPlayerSide === false && payload.mode !== 'friend') {
      session.playerPiecesLost++;
      if (move.captured === 'q') session.queenLostPly = session.moveCount;
      if (move.captured === 'r') session.playerRooksLost++;
    }
    // Взятия, сделанные игроком: "Хищник", "Снайпер", "Один за всех"
    if (isPlayerSide && move.captured) {
      session.opponentPiecesLost++;
      session.playerHasCapturedAny = true;
      session.capturePieceStreak++;
      if (session.samePieceSquare && move.from === session.samePieceSquare) {
        session.samePieceStreak++;
      } else {
        session.samePieceStreak = 1;
      }
      session.samePieceSquare = move.to;
    } else if (isPlayerSide) {
      session.capturePieceStreak = 0;
      if (session.samePieceSquare && move.from === session.samePieceSquare) {
        session.samePieceSquare = null;
        session.samePieceStreak = 0;
      }
    }
    // Скорость ходов игрока подряд ("Скорость света")
    if (isPlayerSide) {
      const now = Date.now();
      if (session.lastPlayerMoveTs != null && (now - session.lastPlayerMoveTs) < 500) {
        session.fastMoveStreak++;
      } else {
        session.fastMoveStreak = 1;
      }
      session.lastPlayerMoveTs = now;
    }
    // Жертва: игрок только что сходил на клетку, где фигуру только что взяли
    if (isPlayerSide && payload.mode !== 'friend') {
      session.lastUserMove = { to: move.to, piece: move.piece };
    } else if (move.captured && session.lastUserMove && move.to === session.lastUserMove.to
      && PIECE_VALUE[session.lastUserMove.piece] >= 3) {
      session.sacrificeFlag = true;
    }
    // История шахов игрока (для "мат в два хода" и "невидимой угрозы")
    if (isPlayerSide) {
      session.playerMoveChecks.push(!!payload.givesCheck);
    }
    // Типы фигур, которыми игрок когда-либо давал шах (по всем партиям)
    if (isPlayerSide && payload.givesCheck && move.piece !== 'k' && !data.stats.checkTypesGiven.includes(move.piece)) {
      data.stats.checkTypesGiven = data.stats.checkTypesGiven.concat(move.piece);
      saveData();
    }
    // Состояние доски: продвижение пешек
    if (payload.board && !session.allPawnsAdvanced && checkAllPawnsAdvanced(payload.board, session.playerColor)) {
      session.allPawnsAdvanced = true;
    }
    // Тактика
    if (isPlayerSide && payload.board) {
      const forkRes = detectForkAndDouble(payload.board, move.to, move.piece, move.color);
      const pinRes = detectPinAndSkewer(payload.board, move.to, move.piece, move.color);
      if (forkRes.fork) session.forkCount++;
      if (forkRes.fork || forkRes.doubleAttack || pinRes.pin || pinRes.skewer) {
        runChecks('tactic', {
          fork: forkRes.fork, doubleAttack: forkRes.doubleAttack, pin: pinRes.pin, skewer: pinRes.skewer,
        });
      }
    }
  }

  // ГГГГ-ММ-ДД по местному времени — как серия в профиле (её считает сервер по часовому поясу игрока)
  function localDay(d = new Date()) { return d.toLocaleDateString('sv-SE'); }
  function yesterdayDay() {
    const now = new Date();
    return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  }
  // Доиграна партия: первая за день продлевает серию, если вчера тоже играли, иначе серия с 1
  function notePlayDay() {
    const s = data.stats;
    const today = localDay();
    if (s.lastPlayDay === today) return;
    s.dayStreak = s.lastPlayDay === yesterdayDay() ? (s.dayStreak || 0) + 1 : 1;
    s.lastPlayDay = today;
    s.bestDayStreak = Math.max(s.bestDayStreak || 0, s.dayStreak);
  }
  // Текущая серия для прогресс-бара: пропущен вчерашний день — серии уже нет
  function activeDayStreak(s) {
    return s.lastPlayDay === localDay() || s.lastPlayDay === yesterdayDay() ? (s.dayStreak || 0) : 0;
  }

  function handleGameEnd(payload) {
    notePlayDay();
    const elapsedMs = session.startTime ? Date.now() - session.startTime : null;
    payload.elapsedMs = elapsedMs;
    payload.totalFullMoves = payload.totalFullMoves != null ? payload.totalFullMoves : Math.ceil(session.moveCount / 2);

    if (payload.outcome === 'win') {
      data.stats.winsTotal++;
      data.stats.currentWinStreak++;
      data.stats.bestWinStreak = Math.max(data.stats.bestWinStreak, data.stats.currentWinStreak);
    } else if (payload.mode !== 'friend' && (payload.outcome === 'loss' || payload.outcome === 'draw')) {
      // Серию прерывают и поражение, и ничья — bestWinStreak сохраняет исторический максимум.
      // Партия с другом всегда приходит как ничья и на серию не влияет.
      data.stats.currentWinStreak = 0;
    }
    // Серия побед подряд именно против Stockfish ("Терминатор")
    if (payload.mode === 'ai') {
      if (payload.outcome === 'win') {
        data.stats.aiWinStreak = (data.stats.aiWinStreak || 0) + 1;
      } else if (payload.outcome === 'loss' || payload.outcome === 'draw') {
        data.stats.aiWinStreak = 0;
      }
    }
    saveData();

    // сохраняем контекст последней партии — используется при последующем анализе
    lastGameContext = {
      outcome: payload.outcome,
      playerColor: session.playerColor,
    };
  }

  let lastGameContext = null;

  // Вызывается из приложения после завершения анализа партии движком
  function trackAnalysis(info) {
    // Повторный анализ той же партии ничего не даёт и в счётчик не идёт
    if (lastGameContext && lastGameContext.analyzed) return;
    if (lastGameContext) lastGameContext.analyzed = true;

    const playerColor = (lastGameContext && lastGameContext.playerColor) || session.playerColor || 'w';
    const outcome = (lastGameContext && lastGameContext.outcome) || 'draw';
    const playerAccuracy = playerColor === 'w' ? info.accuracyWhite : info.accuracyBlack;
    const playerElo = playerColor === 'w' ? info.eloWhite : info.eloBlack;
    const playerMoves = (info.moveAnalysis || []).filter(m => m.move.color === playerColor);
    const playerHasMistake = playerMoves.some(m => m.delta < -100);

    // Дебютная подготовка: первые 15 ходов игрока практически не теряли в оценке
    // (т.е. фактически совпадали с лучшей линией движка)
    const openingMoves = playerMoves.slice(0, 15);
    const openingPerfect = openingMoves.length >= 15 && openingMoves.every(m => m.delta >= -20);

    // минимальная оценка позиции с точки зрения игрока (по белым конвертируем на игрока)
    let minPlayerEval = null;
    if (Array.isArray(info.evaluationsAbsoluteWhite)) {
      info.evaluationsAbsoluteWhite.forEach((whiteScore) => {
        if (whiteScore == null) return;
        const playerScore = playerColor === 'w' ? whiteScore : -whiteScore;
        if (minPlayerEval === null || playerScore < minPlayerEval) minPlayerEval = playerScore;
      });
    }

    // Точность и Elo короткой партии ничего не значат: один верный ход — уже 100%
    const enoughMoves = playerMoves.length >= MIN_RATED_MOVES;
    track('analysis', {
      playerAccuracy: enoughMoves ? playerAccuracy : null,
      playerElo: enoughMoves ? playerElo : null,
      playerHasMistake: enoughMoves ? playerHasMistake : null,
      minPlayerEval, outcome, openingPerfect,
    });
  }

  function trackBestMoveView() {
    track('bestMoveView', {});
  }

  /* ---------------------------------------------------------------------
     Сводные счётчики — используются Achievements View в боковой панели
     (см. getSummary() ниже). Отдельная модалка/кнопки достижений убраны:
     доступ к достижениям теперь только через раздел «Достижения» в настройках.
     --------------------------------------------------------------------- */
  function totalUnlockedCount() { return ACHIEVEMENTS.filter(a => isUnlocked(a.id)).length; }
  function totalCount() { return ACHIEVEMENTS.length; }

  function init() {
    // Кнопки/модалка достижений больше не создаются — единственная точка
    // входа теперь раздел «Достижения» в настройках (см. renderAchievementsGrid()
    // и #view-achievements в app.js/index.html).
  }

  return {
    getAchievements: () => ACHIEVEMENTS.slice(),
    isUnlocked: (id) => isUnlocked(id),
    init, track, trackAnalysis, trackBestMoveView, setUser,
    getStats: () => ({ ...data.stats }),
    // Краткая сводка прогресса — используется Achievements View в боковой панели.
    getSummary: () => ({ unlocked: totalUnlockedCount(), total: totalCount() }),
    getUnlockDate: (id) => data.unlocked[id]?.date || null,
  };
})();
window.Achievements = Achievements;
