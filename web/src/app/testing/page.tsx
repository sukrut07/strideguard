import Link from "next/link";
export default function Testing() {
  return (
    <article className="public">
      <h1>Testing and evidence</h1>
      <p>
        StrideGuard is a research prototype. The project has no documented
        physician validation or regulatory clearance. Use test data only.
      </p>
      <h2>Published mobility tests</h2>
      <p>
        The original study evaluated the Timed Up and Go test in 60 older
        patients. It did not evaluate StrideGuard or its camera measurements.
      </p>
      <ul>
        <li>
          <a href="https://pubmed.ncbi.nlm.nih.gov/1991946/">
            Podsiadlo and Richardson, 1991 · Timed Up and Go study
          </a>
        </li>
        <li>
          <a href="https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-TUG-508.pdf">
            CDC · Timed Up and Go protocol (PDF)
          </a>
        </li>
        <li>
          <a href="https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-30Sec-508.pdf">
            CDC · 30-second chair stand protocol (PDF)
          </a>
        </li>
      </ul>
      <h2>StrideGuard software tests</h2>
      <p>
        The v2 squat classifier ran on 6,208 held-out exercise frames in source
        order. Of 1,000 labeled squat frames, it identified 679 and missed 321.
        It also flagged 253 of 5,208 other frames.
      </p>
      <p>
        <strong>Precision 72.9% · Recall 67.9% · F1 70.3%</strong>
      </p>
      <p>
        These scores describe exercise labels only. They cannot establish the
        accuracy of walking times, fall risk estimates or patient outcomes. The
        app keeps experimental squat scores out of clinical reports.
      </p>
      <ul>
        {[
          ["optimization-report.md", "Benchmark methods"],
          ["evaluation.json", "Saved test statistics (JSON)"],
          ["verification.md", "Software verification steps"],
          ["model-card.md", "Model limitations"],
        ].map(([file, title]) => (
          <li key={file}>
            <a
              href={
                "https://github.com/sukrut07/strideguard/blob/main/docs/" + file
              }
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
      <h2>Before clinical use</h2>
      <p>
        Confirm the intended use, local regulatory requirements, patient consent
        and data handling with your institution. Published protocols alone do
        not establish permission to deploy this software.
      </p>
      <Link href="/documentation">Read the app documentation</Link>
    </article>
  );
}
