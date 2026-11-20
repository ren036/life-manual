export function LibraryIllustration({ kind }: { kind: 'recipe' | 'document' | 'note' | 'all' }) {
  return (
    <svg className="library-illustration" viewBox="0 0 240 170" fill="none" aria-hidden="true">
      <ellipse cx="120" cy="148" rx="81" ry="9" fill="var(--app-accent-soft)" />
      <circle cx="122" cy="80" r="62" fill="var(--app-accent-soft)" opacity=".55" />
      <g stroke="var(--app-accent)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {kind === 'recipe' ? (
          <>
            <path d="M79 93h88v17c0 21-16 32-44 32s-44-11-44-32V93Z" fill="var(--app-surface)" />
            <path d="M75 93h96M79 101H67c-9 0-9 16 0 16h13m87-16h12c9 0 9 16 0 16h-13M91 86c4-25 60-25 64 0M119 67v-5h9v5M97 105v12" />
            <path
              d="M105 48c-8-9 8-12 0-22m19 25c-8-9 8-12 0-22m19 19c-8-9 8-12 0-22"
              opacity=".5"
            />
            <path d="m49 67 4-7 4 7-4 7-4-7Zm139-9h8m-4-4v8" opacity=".6" />
          </>
        ) : kind === 'note' ? (
          <>
            <path d="M77 38h79a6 6 0 0 1 6 6v94H77V38Z" fill="var(--app-surface)" />
            <path d="M86 38v100M102 63h40m-40 16h32m-32 16h25m-25 16h17M72 53h11m-11 18h11m-11 18h11m-11 18h11m-11 18h11" />
            <path d="m147 112 29-58 9 5-29 58-12 10 3-15Z" fill="var(--app-surface)" />
            <path d="m147 112 9 5m20-63 3-6 9 5-3 6M55 67h8m-4-4v8" />
          </>
        ) : (
          <>
            <path d="M75 66V42a5 5 0 0 1 5-5h66l23 23v63H83" fill="var(--app-surface)" />
            <path d="M146 37v24h23M91 75h56m-56 14h43" />
            <path d="M62 83h36l12 12h68l-13 47H73L62 83Z" fill="var(--app-surface)" />
            <path d="M76 108h89m-66 17h30M189 72h10m-5-5v10" />
          </>
        )}
      </g>
    </svg>
  );
}
