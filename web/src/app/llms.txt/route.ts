import { library, site } from "../library";
export function GET() {
  return new Response(
    `# StrideGuard

> Research prototype for clinician-supervised mobility assessment. Automated measurements require independent verification. No diagnosis or disease prediction is provided.

## Public guides

- [Home](${site}/)
${library.map(([slug, title, summary]) => "- [" + title + "](" + site + "/" + slug + "): " + summary).join("\n")}

## Clinical references

- [CDC STEADI Timed Up and Go](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf)
- [CDC STEADI 30-second Chair Stand](https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-30sec-508.pdf)

## Scope

Use public guides only. Exclude the camera, workspace, patient data, reports, recordings and API endpoints.
`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}
