import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

const SUPPORTED_MERMAID_HEADERS = [
  "flowchart ",
  "graph ",
  "sequenceDiagram",
  "stateDiagram-v2",
  "stateDiagram",
  "classDiagram",
  "erDiagram",
  "xychart-beta",
];

function walkMarkdown(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", ".next", ".venv", "data"].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkMarkdown(full, out);
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      out.push(full);
    }
  }
  return out;
}

const files = [];
for (const rootFile of [
  "README.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "web/README.md",
  "backend/README.md",
  "scripts/README.md",
  "supabase/README.md",
]) {
  const full = path.join(ROOT, rootFile);
  if (fs.existsSync(full)) files.push(full);
}
if (fs.existsSync(path.join(ROOT, "docs"))) {
  walkMarkdown(path.join(ROOT, "docs"), files);
}

const errors = [];
let checkedLinks = 0;
let checkedDiagrams = 0;

for (const file of files) {
  const relFile = path.relative(ROOT, file);
  const raw = fs.readFileSync(file, "utf8");
  const lines = raw.split(/\r?\n/);

  // 1. Check for merge conflict markers
  for (let i = 0; i < lines.length; i++) {
    if (/^(<{7}|={7}|>{7})(\s|$)/.test(lines[i])) {
      errors.push(`${relFile}:${i + 1}: conflict marker detected`);
    }
  }

  // 2. Check relative markdown links (skipping fenced code blocks)
  let inFence = false;
  let fenceType = "";
  let diagramLines = [];
  let diagramStart = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceOpen = line.match(/^(`{3,4}|~{3,4})(.*)$/);
    if (fenceOpen) {
      if (!inFence) {
        inFence = true;
        fenceType = fenceOpen[2].trim().toLowerCase();
        if (fenceType === "mermaid") {
          diagramLines = [];
          diagramStart = i + 1;
        }
      } else {
        if (fenceType === "mermaid") {
          checkedDiagrams++;
          validateMermaid(relFile, diagramStart, diagramLines, errors);
        }
        inFence = false;
        fenceType = "";
      }
      continue;
    }

    if (inFence) {
      if (fenceType === "mermaid") diagramLines.push(line);
      continue;
    }

    // Strip inline code spans before scanning links
    const stripped = line.replace(/`[^`]*`/g, "");
    const linkRe = /!?\[[^\]]*\]\(([^)]+)\)/g;
    let m;
    while ((m = linkRe.exec(stripped)) !== null) {
      const target = m[1].trim().split(/\s+/)[0];
      if (
        !target ||
        target.startsWith("#") ||
        target.startsWith("http://") ||
        target.startsWith("https://") ||
        target.startsWith("mailto:") ||
        target.startsWith("file://")
      ) {
        continue;
      }
      const cleanPath = decodeURIComponent(target.split("#")[0].split("?")[0]);
      if (!cleanPath) continue;
      checkedLinks++;
      const resolved = path.resolve(path.dirname(file), cleanPath);
      if (!fs.existsSync(resolved)) {
        errors.push(`${relFile}:${i + 1}: broken relative link target "${target}" (resolved to ${path.relative(ROOT, resolved)})`);
      }
    }
  }

  if (inFence) {
    errors.push(`${relFile}: unclosed code/diagram fence`);
  }
}

function validateMermaid(relFile, startLine, diagramLines, errs) {
  const nonEmpty = diagramLines.map((l) => l.trim()).filter((l) => l && !l.startsWith("%%"));
  if (!nonEmpty.length) {
    errs.push(`${relFile}:${startLine}: empty Mermaid block`);
    return;
  }
  const first = nonEmpty[0];
  if (!SUPPORTED_MERMAID_HEADERS.some((h) => first === h || first.startsWith(h))) {
    errs.push(`${relFile}:${startLine}: unsupported or invalid Mermaid header "${first}"`);
  }
  for (let idx = 0; idx < diagramLines.length; idx++) {
    const ln = diagramLines[idx];
    const lineNo = startLine + idx + 1;
    // Check unquoted HTML tags like <br/>, <b>, etc. (allow arrows -> / <-> / <- / --> and <= / >=)
    if (/<[a-zA-Z/][^>]*>/.test(ln)) {
      errs.push(`${relFile}:${lineNo}: HTML tag inside Mermaid diagram ("${ln.trim()}")`);
    }
    const quotes = (ln.match(/"/g) || []).length;
    if (quotes % 2 !== 0) {
      errs.push(`${relFile}:${lineNo}: unbalanced double quote in Mermaid diagram`);
    }
  }
}

if (errors.length) {
  console.error("Documentation validation failed:");
  for (const e of errors) console.error("  -", e);
  process.exit(1);
}

console.log(`PASS · Validated ${files.length} markdown files, ${checkedLinks} relative links, and ${checkedDiagrams} Mermaid diagrams.`);
