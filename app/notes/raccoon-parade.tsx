// A decorative strip of full-body raccoons under the header: two run from left to
// right, two stand up and dance. Pure CSS animation (see `.raccoon-*` in globals.css),
// so it needs no JavaScript, is hidden from screen readers, and stops moving for people
// who prefer reduced motion.

const FUR = "#9ba0a9";
const FUR_LIGHT = "#d7dae0";
const DARK = "#33363c";
const DARK_FAR = "#555a62";

// Side view, facing right. Four legs swing in opposite pairs; the tail wags.
function RunnerRaccoon() {
  return (
    <svg viewBox="0 0 68 40" width="56" height="33" className="raccoon-svg">
      {/* far-side legs (darker) */}
      <g transform="translate(22 27)">
        <g className="raccoon-leg raccoon-leg-b">
          <rect x="-2.2" y="0" width="4.4" height="11" rx="2.2" fill={DARK_FAR} />
        </g>
      </g>
      <g transform="translate(45 27)">
        <g className="raccoon-leg raccoon-leg-a">
          <rect x="-2.2" y="0" width="4.4" height="11" rx="2.2" fill={DARK_FAR} />
        </g>
      </g>

      {/* tail with dark rings */}
      <g className="raccoon-tail">
        <path
          d="M19 23 C9 25 1 18 3 8 C4 5 8 5 9 8 C10 13 14 17 21 18 Z"
          fill={FUR}
        />
        <path
          d="M11.5 19.5 L15 15.5 M6 14.5 L10.5 12 M3.2 9.6 L8 8.2"
          stroke={DARK}
          strokeWidth="2.2"
          fill="none"
        />
        <circle cx="5.6" cy="6.2" r="2.1" fill={DARK} />
      </g>

      {/* body */}
      <ellipse cx="33" cy="22" rx="18" ry="9" fill={FUR} />
      <ellipse cx="33" cy="26" rx="13" ry="4.5" fill={FUR_LIGHT} />

      {/* near-side legs */}
      <g transform="translate(20 27)">
        <g className="raccoon-leg raccoon-leg-a">
          <rect x="-2.4" y="0" width="4.8" height="12" rx="2.4" fill={DARK} />
        </g>
      </g>
      <g transform="translate(47 27)">
        <g className="raccoon-leg raccoon-leg-b">
          <rect x="-2.4" y="0" width="4.8" height="12" rx="2.4" fill={DARK} />
        </g>
      </g>

      {/* head */}
      <path d="M44 11 L45.5 4.5 L50.5 9.5 Z" fill={DARK} />
      <path d="M52 9 L56.5 4.5 L57 11 Z" fill={DARK} />
      <circle cx="51" cy="17" r="8.5" fill={FUR} />
      <ellipse cx="58" cy="20.5" rx="5.2" ry="3.6" fill={FUR_LIGHT} />
      <ellipse cx="52.5" cy="16" rx="6.2" ry="2.8" fill={DARK} />
      <circle cx="54.2" cy="15.8" r="1.5" fill="#fff" />
      <circle cx="54.7" cy="15.8" r="0.8" fill="#111" />
      <circle cx="62" cy="19.6" r="1.5" fill="#111" />
    </svg>
  );
}

// Front view, standing on hind legs with both arms waving.
function DancerRaccoon() {
  return (
    <svg viewBox="0 0 44 46" width="38" height="40" className="raccoon-svg">
      {/* tail curling up behind */}
      <g className="raccoon-tail raccoon-tail-dance">
        <path
          d="M28 38 C40 38 44 28 40 18 C38 14 34 15 35 19 C37 26 33 31 26 32 Z"
          fill={FUR}
        />
        <path
          d="M30 36.2 L33.6 32.4 M36.4 31.2 L40.6 29.2 M38.4 23.6 L43 22.2"
          stroke={DARK}
          strokeWidth="2.2"
          fill="none"
        />
        <circle cx="37.6" cy="16.6" r="2.2" fill={DARK} />
      </g>

      {/* feet */}
      <ellipse cx="16" cy="43" rx="4.6" ry="2.6" fill={DARK} />
      <ellipse cx="28" cy="43" rx="4.6" ry="2.6" fill={DARK} />

      {/* body */}
      <ellipse cx="22" cy="32" rx="10" ry="11.5" fill={FUR} />
      <ellipse cx="22" cy="34" rx="6" ry="8.5" fill={FUR_LIGHT} />

      {/* arms, raised and waving */}
      <g transform="translate(13 27) rotate(-38)">
        <g className="raccoon-arm">
          <rect x="-2.3" y="-12" width="4.6" height="12" rx="2.3" fill={DARK} />
        </g>
      </g>
      <g transform="translate(31 27) rotate(38)">
        <g className="raccoon-arm raccoon-arm-right">
          <rect x="-2.3" y="-12" width="4.6" height="12" rx="2.3" fill={DARK} />
        </g>
      </g>

      {/* head */}
      <path d="M12.5 12 L12 3.5 L19 8 Z" fill={DARK} />
      <path d="M31.5 12 L32 3.5 L25 8 Z" fill={DARK} />
      <circle cx="22" cy="15" r="10" fill={FUR} />
      <ellipse cx="16.4" cy="14.4" rx="3.9" ry="3" fill={DARK} transform="rotate(-14 16.4 14.4)" />
      <ellipse cx="27.6" cy="14.4" rx="3.9" ry="3" fill={DARK} transform="rotate(14 27.6 14.4)" />
      <circle cx="16.8" cy="14" r="1.5" fill="#fff" />
      <circle cx="27.2" cy="14" r="1.5" fill="#fff" />
      <circle cx="17" cy="14.2" r="0.8" fill="#111" />
      <circle cx="27" cy="14.2" r="0.8" fill="#111" />
      <ellipse cx="22" cy="19.6" rx="4.6" ry="3.4" fill={FUR_LIGHT} />
      <ellipse cx="22" cy="18" rx="1.9" ry="1.2" fill="#111" />
      <path d="M19.6 21 Q22 23.2 24.4 21" stroke="#111" strokeWidth="0.9" fill="none" />
    </svg>
  );
}

export function RaccoonParade() {
  return (
    <div
      aria-hidden="true"
      className="raccoon-stage pointer-events-none relative h-12 shrink-0 overflow-hidden border-b select-none"
    >
      {/* Runners: both cross the strip from left to right, at different speeds. */}
      <span className="raccoon-runner" style={{ animationDuration: "13s" }}>
        <span className="raccoon-bounce">
          <RunnerRaccoon />
        </span>
      </span>
      <span
        className="raccoon-runner"
        style={{ animationDuration: "9s", animationDelay: "-5s" }}
      >
        <span className="raccoon-bounce" style={{ animationDelay: "-0.12s" }}>
          <RunnerRaccoon />
        </span>
      </span>

      {/* Dancers */}
      <span className="raccoon-dancer" style={{ left: "24%" }}>
        <DancerRaccoon />
        <span className="raccoon-note">♪</span>
      </span>
      <span className="raccoon-dancer" style={{ left: "68%", animationDelay: "-0.35s" }}>
        <DancerRaccoon />
        <span className="raccoon-note" style={{ animationDelay: "-0.8s" }}>
          ♫
        </span>
      </span>
    </div>
  );
}
