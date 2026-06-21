type ReportMetricValue = string | number | boolean | null | undefined;
type ReportRow = { label: string; value: number };

type ReportPdfInput = {
  title: string;
  organizationName: string;
  periodStart: Date;
  periodEnd: Date;
  createdByName?: string | null;
  summary: string;
  metrics: Record<string, ReportMetricValue>;
  breakdowns: Record<string, ReportRow[]>;
  suggestions: string[];
};

const pageWidth = 595;
const pageHeight = 842;
const marginX = 48;
const topY = 790;
const bottomY = 58;
const lineHeight = 17;

function formatDate(value: Date) {
  return new Intl.DateTimeFormat("ja-JP").format(value);
}

function formatCurrency(value: ReportMetricValue) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(
    Number.isFinite(amount) ? amount : 0,
  );
}

function metricText(value: ReportMetricValue) {
  if (value === null || value === undefined) return "-";
  return String(value);
}

function toRows(value: unknown) {
  return Array.isArray(value)
    ? value.filter(
        (item): item is ReportRow =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as ReportRow).label === "string" &&
          typeof (item as ReportRow).value === "number",
      )
    : [];
}

function wrapText(value: string, maxChars = 42) {
  const chars = Array.from(value.replace(/\s+/g, " ").trim());
  const lines: string[] = [];
  for (let index = 0; index < chars.length; index += maxChars) {
    lines.push(chars.slice(index, index + maxChars).join(""));
  }
  return lines.length > 0 ? lines : ["-"];
}

function hexText(value: string) {
  const bytes: number[] = [];
  for (const char of Array.from(value)) {
    const code = char.codePointAt(0) ?? 0x20;
    const safeCode = code > 0xffff ? 0x25a1 : code;
    bytes.push((safeCode >> 8) & 0xff, safeCode & 0xff);
  }
  return Buffer.from(bytes).toString("hex").toUpperCase();
}

function pdfLine(text: string, x: number, y: number, fontSize = 10) {
  return `BT /F1 ${fontSize} Tf ${x} ${y} Td <${hexText(text)}> Tj ET`;
}

function paginate(lines: { text: string; fontSize?: number; indent?: number }[]) {
  const pages: string[][] = [];
  let current: string[] = [];
  let y = topY;

  for (const line of lines) {
    if (y < bottomY) {
      pages.push(current);
      current = [];
      y = topY;
    }
    current.push(pdfLine(line.text, marginX + (line.indent ?? 0), y, line.fontSize ?? 10));
    y -= line.fontSize && line.fontSize >= 14 ? lineHeight + 5 : lineHeight;
  }

  if (current.length > 0) {
    pages.push(current);
  }
  return pages.length > 0 ? pages : [[pdfLine("-", marginX, topY)]];
}

function pdfObject(id: number, body: string) {
  return `${id} 0 obj\n${body}\nendobj\n`;
}

function createPdf(objects: string[], rootId: number) {
  const header = "%PDF-1.7\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [0];
  let body = "";

  for (const object of objects) {
    offsets.push(Buffer.byteLength(header + body, "binary"));
    body += object;
  }

  const xrefOffset = Buffer.byteLength(header + body, "binary");
  const xref = [
    "xref",
    `0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objects.length + 1} /Root ${rootId} 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
  ].join("\n");

  return Buffer.from(header + body + xref, "binary");
}

export function buildReportPdf(input: ReportPdfInput) {
  const lines: { text: string; fontSize?: number; indent?: number }[] = [
    { text: input.title, fontSize: 16 },
    { text: `${input.organizationName} / ${formatDate(input.periodStart)} - ${formatDate(input.periodEnd)}` },
    { text: `作成者: ${input.createdByName ?? "不明"}` },
    { text: "" },
    { text: "サマリー", fontSize: 13 },
    ...wrapText(input.summary, 46).map((text) => ({ text, indent: 10 })),
    { text: "" },
    { text: "主要指標", fontSize: 13 },
    { text: `AI利用件数: ${metricText(input.metrics.usageLogs)}件` },
    { text: `利用ユーザー数: ${metricText(input.metrics.activeUsers)}人` },
    { text: `総削減時間: ${metricText(input.metrics.hoursSaved)}h` },
    { text: `推定削減コスト: ${formatCurrency(input.metrics.estimatedCostSaved)}` },
    { text: `平均品質スコア: ${metricText(input.metrics.qualityScore)}/5` },
    { text: `研修完了率: ${metricText(input.metrics.trainingRate)}%` },
    { text: `高リスク利用件数: ${metricText(input.metrics.highRiskLogs)}件` },
    { text: `広告表現チェック件数: ${metricText(input.metrics.creativeReviews)}件` },
    { text: "" },
    { text: "改善提案", fontSize: 13 },
    ...(input.suggestions.length > 0 ? input.suggestions : ["大きな改善提案はありません。"]).flatMap((suggestion) =>
      wrapText(`・${suggestion}`, 44).map((text) => ({ text, indent: 10 })),
    ),
  ];

  const breakdownSections: [string, ReportRow[], string][] = [
    ["業務別削減時間", toRows(input.breakdowns.workTypes), "分"],
    ["AIツール別利用件数", toRows(input.breakdowns.tools), "件"],
    ["テンプレート別利用件数", toRows(input.breakdowns.templates), "件"],
    ["クライアント別利用件数", toRows(input.breakdowns.clients), "件"],
  ];

  for (const [title, rows, suffix] of breakdownSections) {
    lines.push({ text: "" }, { text: title, fontSize: 13 });
    if (rows.length === 0) {
      lines.push({ text: "データはありません。", indent: 10 });
      continue;
    }
    for (const row of rows.slice(0, 10)) {
      lines.push({ text: `${row.label}: ${row.value}${suffix}`, indent: 10 });
    }
  }

  lines.push(
    { text: "" },
    {
      text: "注意: 広告表現チェックの集計は補助的な検出結果です。法的判断を行うものではありません。",
    },
  );

  const pages = paginate(lines);
  const objects: string[] = [];
  const catalogId = 1;
  const pagesId = 2;
  const fontId = 3;
  const descendantFontId = 4;
  const descriptorId = 5;
  const pageStartId = 6;
  const contentStartId = pageStartId + pages.length;

  const pageIds = pages.map((_, index) => pageStartId + index);
  const contentIds = pages.map((_, index) => contentStartId + index);

  objects.push(pdfObject(catalogId, `<< /Type /Catalog /Pages ${pagesId} 0 R >>`));
  objects.push(
    pdfObject(pagesId, `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`),
  );
  objects.push(
    pdfObject(
      fontId,
      `<< /Type /Font /Subtype /Type0 /BaseFont /HeiseiKakuGo-W5 /Encoding /UniJIS-UCS2-H /DescendantFonts [${descendantFontId} 0 R] >>`,
    ),
  );
  objects.push(
    pdfObject(
      descendantFontId,
      `<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HeiseiKakuGo-W5 /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 5 >> /FontDescriptor ${descriptorId} 0 R >>`,
    ),
  );
  objects.push(
    pdfObject(
      descriptorId,
      "<< /Type /FontDescriptor /FontName /HeiseiKakuGo-W5 /Flags 4 /FontBBox [-92 -250 1010 922] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 709 /StemV 80 >>",
    ),
  );

  for (const [index, pageId] of pageIds.entries()) {
    objects.push(
      pdfObject(
        pageId,
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentIds[index]} 0 R >>`,
      ),
    );
  }

  for (const [index, contentId] of contentIds.entries()) {
    const stream = `${pages[index].join("\n")}\n`;
    objects.push(pdfObject(contentId, `<< /Length ${Buffer.byteLength(stream, "binary")} >>\nstream\n${stream}endstream`));
  }

  return createPdf(objects, catalogId);
}
