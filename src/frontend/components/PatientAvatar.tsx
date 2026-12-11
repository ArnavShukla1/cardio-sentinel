"use client";

/**
 * Warm, dignified illustrated sample patient portrait for quick visual identification
 * on hover preview cards and inside the patient chart header.
 */
interface AvatarSpec {
  bg: string;
  skin: string;
  skinShade: string;
  hair: string;
  shirt: string;
  hairStyle: "bob" | "bun" | "short" | "sidepart" | "turban" | "receding";
  glasses?: boolean;
  beard?: boolean;
  mustache?: boolean;
}

const NAMED_PORTRAITS: Record<string, AvatarSpec> = {
  "margaret chen": {
    bg: "#f5e3dc",
    skin: "#f0c8a8",
    skinShade: "#dfb08e",
    hair: "#8c8784",
    shirt: "#8e4a36",
    hairStyle: "bob",
    glasses: true,
  },
  "rajesh patel": {
    bg: "#f2e5d8",
    skin: "#c68b63",
    skinShade: "#b0744e",
    hair: "#362b26",
    shirt: "#4f6d7a",
    hairStyle: "short",
    mustache: true,
  },
  "eleanor roy": {
    bg: "#f7e8e3",
    skin: "#f4d4be",
    skinShade: "#e3bca1",
    hair: "#d7d2ce",
    shirt: "#6d597a",
    hairStyle: "bun",
    glasses: true,
  },
  "harjit gill": {
    bg: "#f3e6da",
    skin: "#bd835b",
    skinShade: "#a56c46",
    hair: "#b5afa9",
    shirt: "#3d6b52",
    hairStyle: "turban",
    beard: true,
  },
  "sunita sharma": {
    bg: "#f6e4de",
    skin: "#c98f68",
    skinShade: "#b27852",
    hair: "#4c4340",
    shirt: "#a35642",
    hairStyle: "bun",
  },
  "michel tremblay": {
    bg: "#efe4df",
    skin: "#ecc6ab",
    skinShade: "#d8ae91",
    hair: "#6e6560",
    shirt: "#4a5d6e",
    hairStyle: "receding",
    glasses: true,
  },
};

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function resolveAvatar(name?: string | null, sex?: "M" | "F" | null, age?: number | null): AvatarSpec {
  const key = (name ?? "").trim().toLowerCase();
  if (key && NAMED_PORTRAITS[key]) return NAMED_PORTRAITS[key];

  // Deterministic warm fallback for newly admitted patients (e.g. Mr. Shah)
  const h = hashString(`${key}:${sex ?? ""}:${age ?? ""}`);
  const skins: [string, string][] = [
    ["#c68b63", "#af734d"],
    ["#ecc6ab", "#d8ae91"],
    ["#a86e4c", "#905a3b"],
    ["#f0c8a8", "#ddb08d"],
  ];
  const shirts = ["#8e4a36", "#3d6b52", "#4f6d7a", "#6d597a", "#7a5c43"];
  const [skin, skinShade] = skins[h % skins.length];
  const older = (age ?? 62) >= 66;
  const female = sex === "F";

  return {
    bg: "#efebe3",
    skin,
    skinShade,
    hair: older ? "#9c9691" : "#3a2e28",
    shirt: shirts[h % shirts.length],
    hairStyle: female ? (h % 2 === 0 ? "bob" : "bun") : older ? "receding" : "sidepart",
    glasses: older && h % 2 === 0,
    mustache: !female && h % 3 === 0,
  };
}

export function PatientAvatar({
  name,
  sex,
  age,
  size = 38,
  className = "",
}: {
  name?: string | null;
  sex?: "M" | "F" | null;
  age?: number | null;
  size?: number;
  className?: string;
}) {
  const a = resolveAvatar(name, sex, age);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`shrink-0 rounded-full border border-[#ded8cd] ${className}`}
    >
      {/* Warm background */}
      <rect width="64" height="64" rx="32" fill={a.bg} />

      {/* Back hair for bob / bun */}
      {a.hairStyle === "bun" && <circle cx="32" cy="14" r="8.5" fill={a.hair} />}
      {a.hairStyle === "bob" && (
        <path d="M18 30 C18 16 46 16 46 30 L45 42 C45 45 19 45 19 42 Z" fill={a.hair} />
      )}

      {/* Shoulders & hospital/casual top */}
      <path d="M11 64 C13 51 22 46 32 46 C42 46 51 51 53 64 Z" fill={a.shirt} />
      <path d="M26 46 L32 54 L38 46 Z" fill="#fffefb" opacity="0.88" />

      {/* Neck */}
      <rect x="27.5" y="39" width="9" height="10" rx="4" fill={a.skinShade} />

      {/* Ears */}
      <circle cx="20.5" cy="31" r="3" fill={a.skinShade} />
      <circle cx="43.5" cy="31" r="3" fill={a.skinShade} />

      {/* Head */}
      <ellipse cx="32" cy="30" rx="11.5" ry="13.2" fill={a.skin} />

      {/* Hair / Turban */}
      {a.hairStyle === "turban" && (
        <g>
          <path d="M19 26 C19 13 45 13 45 26 C42 23 22 23 19 26 Z" fill="#8e4a36" />
          <path d="M21 21 C26 16 38 16 43 21" stroke="#b06752" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M23 17 C28 13.5 36 13.5 41 17" stroke="#6c3424" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </g>
      )}
      {a.hairStyle === "bob" && (
        <path d="M20 26 C21 16 43 16 44 26 C40 22 24 22 20 26 Z" fill={a.hair} />
      )}
      {a.hairStyle === "bun" && (
        <path d="M20.5 27 C21 16.5 43 16.5 43.5 27 C39 22.5 25 22.5 20.5 27 Z" fill={a.hair} />
      )}
      {a.hairStyle === "short" && (
        <path d="M20.5 26 C21 15.5 43 15.5 43.5 26 C40 22 24 22 20.5 26 Z" fill={a.hair} />
      )}
      {a.hairStyle === "sidepart" && (
        <path d="M20.5 26 C20.5 15 43.5 15.5 43.5 26 C38 21 27 21 20.5 26 Z" fill={a.hair} />
      )}
      {a.hairStyle === "receding" && (
        <path d="M20.5 27 C20.5 21 24 18 28 19 C32 20 36 20 40 19 C43 18 43.5 22 43.5 27 C41 24 23 24 20.5 27 Z" fill={a.hair} />
      )}

      {/* Eyes & gentle eyebrows */}
      <g fill="#2b1e1a">
        <circle cx="27.5" cy="30" r="1.35" />
        <circle cx="36.5" cy="30" r="1.35" />
      </g>
      <path d="M25 27.2 Q27.5 26 30 27.2" stroke="#4a3832" strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <path d="M34 27.2 Q36.5 26 39 27.2" stroke="#4a3832" strokeWidth="1.1" fill="none" strokeLinecap="round" />

      {/* Glasses */}
      {a.glasses && (
        <g stroke="#4a322a" strokeWidth="1.2" fill="rgba(255,251,249,0.22)">
          <rect x="23.5" y="27.5" width="7.2" height="5.2" rx="2.2" />
          <rect x="33.3" y="27.5" width="7.2" height="5.2" rx="2.2" />
          <line x1="30.7" y1="30" x2="33.3" y2="30" />
        </g>
      )}

      {/* Beard / Mustache / Calm smile */}
      {a.beard && (
        <path d="M22 33 C22 42 42 42 42 33 C39 36 25 36 22 33 Z" fill={a.hair} opacity="0.92" />
      )}
      {a.mustache && !a.beard && (
        <path d="M27.5 35.4 Q32 33.8 36.5 35.4" stroke={a.hair} strokeWidth="2" fill="none" strokeLinecap="round" />
      )}
      <path
        d="M28.5 37.2 Q32 39.4 35.5 37.2"
        stroke={a.beard ? "#fffefb" : "#7c4f3d"}
        strokeWidth="1.3"
        fill="none"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
}
