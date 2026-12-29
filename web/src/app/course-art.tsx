export default function CourseArt({ returning }: { returning: boolean }) {
  return (
    <svg
      className="course-art"
      viewBox="0 0 240 240"
      aria-hidden="true"
      stroke="#664958"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    >
      <path d="M11 188H229" strokeDasharray="4 9" />
      <path
        d="M29 143L23 186H33L41 143M80 144L86 186H96L92 144"
        fill="#c9a9b7"
      />
      <path
        d="M27 146L12 68Q12 54 25 54Q35 54 37 67L47 121H92Q106 121 102 145Z"
        fill="#bed7fb"
      />
      <path d="M30 135H101M39 97H83V121" />
      <rect x="29" y="90" width="63" height="13" rx="6" fill="white" />
      <path d="M179 182L201 113Q205 106 210 113L229 182Z" fill="white" />
      <path
        d="M192 142L196 130H215L219 142ZM185 166L189 154H222L225 166Z"
        fill="#f8bfd1"
      />
      <rect x="173" y="178" width="62" height="10" rx="4" fill="#bed7fb" />
      {returning ? (
        <>
          <path d="M88 43H173C220 43 212 95 174 95H118" strokeDasharray="7 8" />
          <path d="M130 80L113 95L130 110" />
        </>
      ) : (
        <>
          <path d="M64 62V78M64 70H207M207 62V78" />
          <text
            x="135"
            y="53"
            textAnchor="middle"
            fontFamily="inherit"
            fontSize="32"
            fontWeight="650"
            stroke="none"
            fill="#664958"
          >
            3 m
          </text>
        </>
      )}
    </svg>
  );
}
