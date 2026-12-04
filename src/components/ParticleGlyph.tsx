import type { ParticleKind } from "@/lib/particles";

/** A small mark for a particle's kind, drawn like the map key. */
export function ParticleGlyph({ kind, size = 14, colour = "currentColor" }: { kind: ParticleKind; size?: number; colour?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" data-kind={kind} className="shrink-0">
      {kind === "field" && (
        <>
          <circle cx="8" cy="8" r="7" fill={colour} opacity="0.18" />
          <circle cx="8" cy="8" r="6.2" fill="none" stroke={colour} strokeWidth="1" opacity="0.6" />
          <circle cx="8" cy="8" r="3.2" fill={colour} />
        </>
      )}
      {kind === "hadron" && (
        <>
          <circle cx="8" cy="8" r="6.6" fill={colour} fillOpacity="0.16" stroke={colour} strokeWidth="1.2" />
          <circle cx="5.8" cy="9" r="1.6" fill={colour} />
          <circle cx="10.2" cy="7" r="1.6" fill={colour} />
        </>
      )}
      {kind === "quark" && <circle cx="8" cy="8" r="3.4" fill={colour} />}
      {kind === "lepton" && (
        <>
          <circle cx="8" cy="8" r="2.8" fill={colour} />
          <circle cx="8" cy="8" r="5.8" fill="none" stroke={colour} strokeWidth="1.1" />
        </>
      )}
      {kind === "neutrino" && <circle cx="8" cy="8" r="3.4" fill="none" stroke={colour} strokeWidth="1.4" />}
    </svg>
  );
}
