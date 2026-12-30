import { library, site } from "../library";

export function GET() {
  return new Response(
    `# StrideGuard

> Research prototype for clinician-supervised mobility assessment. Automated camera measurements require independent stopwatch timing and clinical review. No diagnosis, disease prediction, or regulatory clearance is claimed.

## Audience & Scope

- Intended audience: Mobility researchers, rehabilitation engineers, and supervising clinicians evaluating test workflows.
- Research-only scope: Experimental ML pose models remain isolated from clinical scoring. No automated output constitutes a medical diagnosis.
- Privacy boundary: Local live detection keeps video on-device. Paired phones stream video to a computer via WebRTC. Guided sessions store confirmed observations. Consented recorded TUG assessments are restricted to authenticated clinician accounts.

## Public guides

- [Home](${site}/): Overview of supervised Timed Up and Go review, live pose tracking, and clinical safety limits.
- [Testing and evidence](${site}/testing): Published TUG references, held-out squat benchmark results, and software verification scope.
${library.map(([slug, title, summary]) => "- [" + title + "](" + site + "/" + slug + "): " + summary).join("\n")}

## Clinical references

- [CDC STEADI Timed Up and Go](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf)
- [CDC STEADI 30-second Chair Stand](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-30sec-508.pdf)

## Crawling & indexing boundaries

Use public guides only. Exclude pairing pages, invitations, sign-in pages, the live camera studio, clinician workspace, patient records, reports, recordings, and backend API endpoints. This file documents scope and does not guarantee search engine indexing or rankings.
`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}
