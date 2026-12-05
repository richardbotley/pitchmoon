export function LandingArt() {
  return (
    <svg className="landing-art" viewBox="0 0 960 640" role="img" aria-label="A hare lets a balloon rise toward the moon">
      <defs>
        <radialGradient id="sky-glow" cx="72%" cy="18%" r="48%">
          <stop offset="0%" stopColor="#f6f1e7" stopOpacity="0.35" />
          <stop offset="55%" stopColor="#1b3a2f" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#10241c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1b3a2f" />
          <stop offset="100%" stopColor="#10241c" />
        </linearGradient>
      </defs>
      <rect width="960" height="640" fill="#10241c" />
      <rect width="960" height="640" fill="url(#sky-glow)" />
      <circle cx="120" cy="90" r="2.2" fill="#f6f1e7" opacity="0.55" />
      <circle cx="210" cy="140" r="1.6" fill="#f6f1e7" opacity="0.4" />
      <circle cx="300" cy="70" r="1.8" fill="#f6f1e7" opacity="0.45" />
      <circle cx="420" cy="120" r="1.4" fill="#f6f1e7" opacity="0.35" />
      <circle cx="540" cy="55" r="2" fill="#f6f1e7" opacity="0.5" />
      <circle cx="650" cy="160" r="1.5" fill="#f6f1e7" opacity="0.35" />
      <circle cx="780" cy="95" r="1.7" fill="#f6f1e7" opacity="0.45" />
      <circle cx="860" cy="150" r="1.3" fill="#f6f1e7" opacity="0.3" />
      <g className="landing-moon">
        <circle cx="720" cy="140" r="54" fill="#f6f1e7" />
        <circle cx="742" cy="126" r="46" fill="#10241c" />
      </g>
      <path d="M0 470 C180 430 320 500 480 460 C640 420 780 500 960 450 L960 640 L0 640 Z" fill="url(#ground)" />
      <path d="M40 500 C120 470 180 520 260 495" fill="none" stroke="#3f4f32" strokeWidth="8" strokeLinecap="round" />
      <path d="M700 510 C780 480 840 530 920 505" fill="none" stroke="#3f4f32" strokeWidth="8" strokeLinecap="round" />
      <g className="landing-balloon">
        <ellipse cx="430" cy="210" rx="34" ry="44" fill="#8d3a45" />
        <path d="M416 250 L430 262 L444 250" fill="#c6a15b" />
        <path d="M430 262 C438 310 360 360 348 392" fill="none" stroke="#c6a15b" strokeWidth="2" strokeLinecap="round" />
      </g>
      <g className="landing-hare">
        <ellipse cx="300" cy="470" rx="78" ry="42" fill="#f3eee4" />
        <ellipse cx="250" cy="430" rx="42" ry="36" fill="#f3eee4" />
        <path d="M228 390 C220 330 236 300 248 350" fill="#f3eee4" />
        <path d="M258 390 C268 325 290 305 278 352" fill="#f3eee4" />
        <path d="M228 390 C224 350 236 330 244 360" fill="#e4c36a" opacity="0.55" />
        <path d="M258 390 C262 345 278 325 274 360" fill="#e4c36a" opacity="0.55" />
        <ellipse cx="236" cy="426" rx="4" ry="4.5" fill="#10241c" />
        <path d="M214 432 C206 434 206 440 214 438" fill="none" stroke="#8d3a45" strokeWidth="2" strokeLinecap="round" />
        <path d="M340 450 C360 430 390 410 348 392" fill="none" stroke="#f3eee4" strokeWidth="14" strokeLinecap="round" />
        <ellipse cx="348" cy="392" rx="10" ry="8" fill="#f3eee4" />
        <ellipse cx="270" cy="500" rx="16" ry="10" fill="#e8dcc8" />
        <ellipse cx="330" cy="502" rx="16" ry="10" fill="#e8dcc8" />
      </g>
    </svg>
  )
}

export function Snow() {
  const flakes = [
    [8, 4, 1.1, 18],
    [18, 12, 0.8, 24],
    [28, 2, 1.3, 16],
    [38, 20, 0.7, 28],
    [48, 8, 1, 20],
    [58, 16, 0.9, 22],
    [68, 6, 1.2, 17],
    [78, 22, 0.75, 26],
    [88, 10, 1.05, 19],
    [14, 28, 0.85, 23],
    [44, 30, 1.15, 21],
    [74, 32, 0.7, 27],
  ] as const
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map(([left, delay, size, duration], index) => (
        <span
          key={index}
          className="flake"
          style={{
            left: `${left}%`,
            animationDelay: `${delay}s`,
            animationDuration: `${duration}s`,
            width: `${size * 4}px`,
            height: `${size * 4}px`,
          }}
        />
      ))}
    </div>
  )
}
