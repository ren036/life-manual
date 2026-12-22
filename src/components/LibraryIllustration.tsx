function Leaves() {
  return (
    <g fill="#5d875e">
      <path d="M26 119Q19 67 74 49Q80 101 26 119M53 143Q43 86 99 81Q94 131 53 143" />
      <path d="M29 110Q-2 85 18 57Q47 79 29 110M29 134Q-5 135 1 99Q31 102 29 134" fill="#87a564" />
      <path
        d="M39 163Q28 108 62 68M36 135L21 89M36 148L80 97M34 151L12 113"
        stroke="#385e44"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
}
function Folder() {
  return (
    <g>
      <path
        d="M77 144L63 61Q62 52 73 52H132L146 64H236Q246 64 246 74L255 155H91Q80 155 77 144Z"
        fill="#b57238"
      />
      <g transform="rotate(-11 151 99)">
        <rect
          x="88"
          y="34"
          width="128"
          height="110"
          rx="5"
          fill="#f8e6c0"
          stroke="#d8be91"
          strokeWidth="2"
        />
        <path d="M107 49H149M107 61H182" stroke="#bb8852" strokeWidth="4" />
      </g>
      <g transform="rotate(7 175 106)">
        <rect
          x="118"
          y="39"
          width="116"
          height="97"
          rx="6"
          fill="#fffbee"
          stroke="#dfcba8"
          strokeWidth="2"
        />
        <circle cx="140" cy="58" r="9" fill="#d57145" />
        <path
          d="M159 55H206M159 64H190M132 79H213M132 92H176"
          fill="none"
          stroke="#a0ac87"
          strokeWidth="4"
        />
      </g>
      <path
        d="M78 148L99 84Q102 78 110 78H163L171 88H269Q278 88 275 97L259 150Q257 158 247 158H84Q74 158 78 148Z"
        fill="#e7ad5d"
      />
      <path
        d="M92 144L110 89H157"
        stroke="#f5ce8e"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M82 149H255L269 114L258 152Q256 158 246 158H84Q76 158 82 149" fill="#d09148" />
      <path d="M149 108H212L206 130H143Z" fill="#fff3d9" />
      <path d="M158 119H195" stroke="#b8894c" strokeWidth="3" strokeLinecap="round" />
      <g transform="translate(226 138) rotate(11)">
        <rect width="54" height="23" rx="11" fill="none" stroke="#844b33" strokeWidth="4" />
        <path
          d="M-9 8H39Q50 8 43 15H9"
          fill="none"
          stroke="#bf744c"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}
function Journal() {
  return (
    <g>
      <path d="M65 69L218 47L270 144L106 174Z" fill="#265743" />
      <path d="M69 61L221 49L265 137L104 167Z" fill="#dbb881" />
      <path
        d="M68 60Q105 28 150 50Q178 25 221 43L264 130Q218 117 183 151Q148 129 103 160Z"
        fill="#fff5dc"
        stroke="#dbbf92"
        strokeWidth="2"
      />
      <path d="M150 50L183 151Q204 116 216 118L181 136Z" fill="#eed9af" />
      <path d="M150 50L180 144L162 174L178 168L182 181L192 146L159 46Z" fill="#c75f37" />
      <path
        d="M90 73Q115 57 138 67M95 87Q118 72 144 82M101 101Q125 88 149 97M108 115Q125 106 140 108M114 132Q135 119 157 125"
        fill="none"
        stroke="#bcac88"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M202 112Q209 91 201 71" fill="none" stroke="#386445" strokeWidth="2" />
      <path
        d="M205 103Q206 84 225 82Q220 102 205 103M204 95Q187 91 185 77Q202 81 204 95"
        fill="#73935c"
      />
      <path d="M202 80Q188 79 188 59L197 63L201 54L206 61L212 55Q216 77 202 80" fill="#dc7850" />
      <g transform="translate(264 60) rotate(26)">
        <path d="M0 0H13V100L6 118L0 100Z" fill="#ecb353" />
        <path d="M8 0H13V100H8Z" fill="#b87535" />
        <path d="M0 100H13L6 118Z" fill="#f6cf91" />
        <path d="M3 111H9L6 118ZM0 0H13V12H0Z" fill="#334e3b" />
      </g>
    </g>
  );
}
export function LibraryIllustration({ kind }: { kind: 'note' | 'document' | 'all' }) {
  return (
    <svg className="library-illustration" viewBox="0 0 340 200" fill="none" aria-hidden="true">
      <path d="M37 147Q67 37 161 31Q271 18 302 149Z" fill="#dba466" opacity=".12" />
      <ellipse cx="171" cy="157" rx="155" ry="15" fill="#95653c" opacity=".14" />
      <g transform="translate(20 8) scale(.88)">
        <Leaves />
      </g>
      <g transform="translate(325 40) scale(-.72 .72)">
        <Leaves />
      </g>
      {kind === 'note' ? <Journal /> : <Folder />}
      <path
        d="M83 45L75 38M98 36L95 26M249 49L254 39M262 56L271 50"
        stroke="#bd7942"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
