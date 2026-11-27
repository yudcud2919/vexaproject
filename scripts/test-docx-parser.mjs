import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { generateSampleDocxBuffer } from '../server/sampleDocx.mjs';
import { parseDocxExam, runExamFsmFromBlocks } from '../server/docxParser.mjs';
import { parsePdfExam } from '../server/pdfParser.mjs';

/** Build a valid minimal PDF 1.4 binary containing 3 exam parts + red answer cue + page footer */
function buildSamplePdfBuffer() {
  const ops = [
    'BT /F1 12 Tf 50 760 Td (DE THI THU THPT 2026 - PDF TEST) Tj ET',
    'BT /F1 11 Tf 50 735 Td (PHAN I. Trac nghiem nhieu phuong an lua chon) Tj ET',
    'BT /F1 11 Tf 50 715 Td (Cau 1. Tinh 2 + 2 bang:) Tj ET',
    'BT /F1 11 Tf 0 0 0 rg 50 695 Td (A. 3) Tj ET',
    'BT /F1 11 Tf 0.85 0.05 0.05 rg 140 695 Td (B. 4) Tj ET',
    'BT /F1 11 Tf 0 0 0 rg 230 695 Td (C. 5) Tj ET',
    'BT /F1 11 Tf 0 0 0 rg 320 695 Td (D. 6) Tj ET',
    'BT /F1 11 Tf 0 0 0 rg 50 665 Td (PHAN II. Cau trac nghiem dung sai) Tj ET',
    'BT /F1 11 Tf 50 645 Td (Cau 1. Xet cac menh de sau:) Tj ET',
    'BT /F1 11 Tf 50 625 Td (a\\) 1 + 1 = 2 \\(D\\)) Tj ET',
    'BT /F1 11 Tf 50 605 Td (b\\) 2 + 2 = 5 \\(S\\)) Tj ET',
    'BT /F1 11 Tf 50 585 Td (c\\) 3 + 3 = 6 \\(D\\)) Tj ET',
    'BT /F1 11 Tf 50 565 Td (d\\) 4 + 4 = 9 \\(S\\)) Tj ET',
    'BT /F1 11 Tf 50 535 Td (PHAN III. Tra loi ngan) Tj ET',
    'BT /F1 11 Tf 50 515 Td (Cau 1. Gia tri cua 7 * 6 bang bao nhieu?) Tj ET',
    'BT /F1 11 Tf 50 495 Td (Dap an: 42) Tj ET',
    'BT /F1 10 Tf 270 30 Td (Trang 1/1) Tj ET',
  ].join('\n');

  const streamContent = ops + '\n';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'latin1')} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const execFileAsync = promisify(execFile);

/** Generate a real small EMF (MathType-like inline equation) on Windows using System.Drawing */
async function generateRealEmfBuffer() {
  const tmpFile = path.join(os.tmpdir(), `wmcp-test-eq-${Date.now()}.emf`);
  const ps = `
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap(1, 1)
$refG = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $refG.GetHdc()
$mf = New-Object System.Drawing.Imaging.Metafile('${tmpFile.replace(/'/g, "''")}', $hdc, (New-Object System.Drawing.Rectangle(0, 0, 80, 28)), [System.Drawing.Imaging.MetafileFrameUnit]::Pixel)
$g = [System.Drawing.Graphics]::FromImage($mf)
$font = New-Object System.Drawing.Font('Times New Roman', 14, [System.Drawing.FontStyle]::Italic)
$g.DrawString("f'(x)", $font, [System.Drawing.Brushes]::Black, 2, 2)
$g.Dispose()
$mf.Dispose()
$refG.ReleaseHdc($hdc)
$refG.Dispose()
$bmp.Dispose()
`;
  try {
    await execFileAsync('powershell', ['-NoProfile', '-Command', ps], { timeout: 15000 });
    return await fs.readFile(tmpFile);
  } finally {
    await fs.rm(tmpFile, { force: true }).catch(() => {});
  }
}

async function buildMathTypeEmfDocx() {
  const emfBuf = await generateRealEmfBuffer();
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="emf" ContentType="image/x-emf"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId45" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image45.emf"/>
</Relationships>`
  );
  zip.file('word/media/image45.emf', emfBuf);
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:v="urn:schemas-microsoft-com:vml"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:r><w:t>PHẦN I. Trắc nghiệm</w:t></w:r></w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">Câu 1. Cho hàm số </w:t></w:r>
      <w:r><w:object><v:shape style="width:27pt;height:14.25pt"><v:imagedata r:id="rId45"/></v:shape></w:object></w:r>
      <w:r><w:t xml:space="preserve"> có bảng xét dấu như sau:</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>A.</w:t><w:object><v:shape style="width:24pt;height:14pt"><v:imagedata r:id="rId45"/></v:shape></w:object></w:r>
      <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>B.</w:t></w:r><w:r><w:object><v:shape style="width:24pt;height:14pt"><v:imagedata r:id="rId45"/></v:shape></w:object></w:r>
      <w:r><w:t>C.</w:t><w:object><v:shape style="width:24pt;height:14pt"><v:imagedata r:id="rId45"/></v:shape></w:object></w:r>
      <w:r><w:t>D.</w:t><w:object><v:shape style="width:24pt;height:14pt"><v:imagedata r:id="rId45"/></v:shape></w:object></w:r>
    </w:p>
  </w:body>
</w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function buildOutOfOrderDocxWithoutPart2Header() {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <!-- Short Answer appears FIRST -->
    <w:p><w:r><w:t>PHẦN III. Trả lời ngắn</w:t></w:r></w:p>
    <w:p><w:r><w:t>Câu 1. Tính 2 + 3 = ?</w:t></w:r></w:p>
    <w:p><w:r><w:t>Đáp án: 5</w:t></w:r></w:p>

    <!-- True/False appears SECOND with NO PHẦN II header at all! -->
    <w:p><w:r><w:t>Câu 2. Xét các mệnh đề sau:</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/><w:u w:val="single"/></w:rPr><w:t>a)</w:t></w:r><w:r><w:t xml:space="preserve"> 1 + 1 = 2.</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>b)</w:t></w:r><w:r><w:t xml:space="preserve"> 2 + 2 = 5.</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/><w:u w:val="single"/></w:rPr><w:t>c)</w:t></w:r><w:r><w:t xml:space="preserve"> 3 + 3 = 6.</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>d)</w:t></w:r><w:r><w:t xml:space="preserve"> 4 + 4 = 9.</w:t></w:r></w:p>

    <!-- MCQ appears LAST -->
    <w:p><w:r><w:t>PHẦN I. Trắc nghiệm nhiều phương án lựa chọn</w:t></w:r></w:p>
    <w:p><w:r><w:t>Câu 3. Thủ đô của Việt Nam là:</w:t></w:r></w:p>
    <w:p>
      <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>A.</w:t></w:r><w:r><w:t xml:space="preserve"> Hà Nội</w:t><w:tab/></w:r>
      <w:r><w:t xml:space="preserve">B. Huế</w:t><w:tab/></w:r>
      <w:r><w:t xml:space="preserve">C. Đà Nẵng</w:t><w:tab/></w:r>
      <w:r><w:t xml:space="preserve">D. Cần Thơ</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function main() {
  // Test 1: Standard Sample Docx
  const buf = await generateSampleDocxBuffer();
  assert.ok(buf.length > 500, 'Generated sample .docx should be non-empty');

  const result = await parseDocxExam(buf, 'de-thi-mau-thpt-2026.docx');
  console.log('Test 1 Stats:', JSON.stringify(result.stats));

  assert.equal(result.questions.length, 5, 'Should parse 5 questions');
  assert.equal(result.questions[0].type, 'mcq');
  assert.equal(result.questions[0].correctAnswer, 'B');
  assert.equal(result.questions[1].correctAnswer, 'A');
  assert.equal(result.questions[2].correctAnswer, 'C');
  assert.equal(result.questions[3].type, 'true_false');
  assert.deepEqual(result.questions[3].correctAnswer, { a: true, b: true, c: false, d: false });
  assert.equal(result.questions[4].type, 'short_answer');
  assert.equal(result.questions[4].correctAnswer, '8');
  assert.equal(result.stats.warningCount, 0);
  assert.ok(result.sourceText.includes('[!b:$PHẦN I.'), 'sourceText should contain PHẦN I');
  assert.ok(result.sourceText.includes('[!b:$PHẦN II.'), 'sourceText should contain PHẦN II');
  assert.ok(result.sourceText.includes('[!b:$PHẦN III.'), 'sourceText should contain PHẦN III');
  assert.ok(result.sourceText.includes('*B. y = 2'), 'sourceText should mark correct MCQ option with *');
  assert.ok(result.sourceText.includes('*a) Tập xác định'), 'sourceText should mark true statement with *');
  assert.ok(!result.sourceText.includes('[!u:$'), 'sourceText should not use legacy [!u:$ syntax');

  // Test 2: Out-of-order + Missing PHẦN II header -> must auto-detect True/False & sort I -> II -> III
  const mixedBuf = await buildOutOfOrderDocxWithoutPart2Header();
  const mixed = await parseDocxExam(mixedBuf, 'mixed.docx');
  console.log('Test 2 Types Order:', mixed.questions.map((q) => q.type));

  assert.equal(mixed.questions.length, 3);
  assert.deepEqual(
    mixed.questions.map((q) => q.type),
    ['mcq', 'true_false', 'short_answer'],
    'Questions must be sorted strictly: mcq -> true_false -> short_answer'
  );
  assert.deepEqual(mixed.questions[1].correctAnswer, { a: true, b: false, c: true, d: false });
  assert.equal(mixed.questions[0].correctAnswer, 'A');
  assert.equal(mixed.questions[2].correctAnswer, '5');

  const idxP1 = mixed.sourceText.indexOf('PHẦN I');
  const idxP2 = mixed.sourceText.indexOf('PHẦN II');
  const idxP3 = mixed.sourceText.indexOf('PHẦN III');
  assert.ok(idxP1 < idxP2 && idxP2 < idxP3, 'sourceText must be ordered PHẦN I -> PHẦN II -> PHẦN III');

  // Test 3: MathType EMF/WMF inline equation in prompt AND in all 4 MCQ options
  if (process.platform === 'win32') {
    const mtBuf = await buildMathTypeEmfDocx();
    const mtRes = await parseDocxExam(mtBuf, 'mathtype.docx');
    const img = mtRes.images.IMG_1;
    assert.ok(img, 'Should extract MathType EMF image');
    assert.equal(img.unsupported, false, 'MathType EMF should be converted to PNG, not unsupported');
    assert.ok(img.dataUrl?.startsWith('data:image/png;base64,'), 'Converted image should be PNG dataUrl');
    assert.equal(img.isInlineMath, true, 'Compact MathType equation should be marked isInlineMath=true');
    assert.equal(mtRes.questions[0].options.length, 4, 'Should split all 4 MCQ options containing MathType images');
    assert.equal(mtRes.questions[0].correctAnswer, 'B', 'Should detect underlined B option with MathType');
    assert.ok(mtRes.sourceText.includes('[img:$IMG_1$]'), `sourceText must contain [img:$IMG_1$], got: ${mtRes.sourceText}`);
    assert.ok(!mtRes.sourceText.includes('[img:$1$]'), 'sourceText must NOT have broken [img:$1$] replacement');
    assert.equal(mtRes.stats.warningCount, 0, 'Converted MathType exam should have 0 warnings');
    console.log(`Test 3 MathType MCQ + EMF -> PNG OK (${img.width}x${img.height}, inline=${img.isInlineMath}, 4/4 options)`);
  }

  // Test 4: Blue-styled labels (Image 1 bug) + single-space / unlabeled 1x4 table options (Image 2 bug)
  const edgeZip = new JSZip();
  edgeZip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  edgeZip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  edgeZip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>PHẦN I. Trắc nghiệm nhiều phương án lựa chọn</w:t></w:r></w:p>
    <!-- All 4 labels colored blue #0070C0, only C. is underlined, single-space separated -->
    <w:p><w:r><w:t>Câu 1. Giá trị của m + M bằng:</w:t></w:r></w:p>
    <w:p>
      <w:r><w:rPr><w:color w:val="0070C0"/></w:rPr><w:t>      A.</w:t></w:r><w:r><w:t xml:space="preserve"> -1 </w:t></w:r>
      <w:r><w:rPr><w:color w:val="0070C0"/></w:rPr><w:t>B.</w:t></w:r><w:r><w:t xml:space="preserve"> 0 </w:t></w:r>
      <w:r><w:rPr><w:color w:val="0070C0"/><w:u w:val="single"/></w:rPr><w:t>C.</w:t></w:r><w:r><w:t xml:space="preserve"> 1 </w:t></w:r>
      <w:r><w:rPr><w:color w:val="0070C0"/></w:rPr><w:t>D.</w:t></w:r><w:r><w:t xml:space="preserve"> 4</w:t></w:r>
    </w:p>

    <!-- Unlabeled 1x4 option table (when Word style/numbering hides A-D) -->
    <w:p><w:r><w:t>Câu 2. Nghiệm của phương trình 2x = 6 là:</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>3</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>4</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>6</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>

    <!-- Part 2: All 4 labels colored blue, only a) and d) underlined -->
    <w:p><w:r><w:t>PHẦN II. Câu trắc nghiệm đúng sai</w:t></w:r></w:p>
    <w:p><w:r><w:t>Câu 1. Xét hàm số f(x):</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:color w:val="0070C0"/><w:u w:val="single"/></w:rPr><w:t>a)</w:t></w:r><w:r><w:t> Ý đúng 1</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:color w:val="0070C0"/></w:rPr><w:t>b)</w:t></w:r><w:r><w:t> Ý sai 1</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:color w:val="0070C0"/></w:rPr><w:t>c)</w:t></w:r><w:r><w:t> Ý sai 2</w:t></w:r></w:p>
    <w:p><w:r><w:rPr><w:color w:val="0070C0"/><w:u w:val="single"/></w:rPr><w:t>d)</w:t></w:r><w:r><w:t> Ý đúng 2</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );
  const edgeRes = await parseDocxExam(await edgeZip.generateAsync({ type: 'nodebuffer' }), 'edge.docx');
  assert.equal(edgeRes.questions.length, 3);
  assert.equal(edgeRes.questions[0].options.length, 4, 'Indented single-space MCQ should parse 4/4 options');
  assert.equal(edgeRes.questions[0].correctAnswer, 'C', 'Blue labels + underlined C must detect C (not A!)');
  assert.equal(edgeRes.questions[1].options.length, 4, 'Unlabeled 1x4 option table should parse 4/4 options');
  assert.equal(edgeRes.questions[1].correctAnswer, 'B', 'Red cell in 1x4 table should detect B');
  assert.deepEqual(
    edgeRes.questions[2].correctAnswer,
    { a: true, b: false, c: false, d: true },
    'Blue T/F labels + underlined a,d must NOT produce ĐĐĐĐ'
  );
  console.log('Test 4 Blue-label differential + unlabeled 1x4 table + single-space options OK!');

  // Test 5: Pure PDF Exam Parsing (pdfjs-dist + layout + red answer cue + FSM + sorting)
  const pdfBuf = buildSamplePdfBuffer();
  const pdfRes = await parsePdfExam(pdfBuf, 'de-thi-thu.pdf');
  assert.equal(pdfRes.sourceType, 'pdf');
  assert.equal(pdfRes.stats.pageCount, 1);
  assert.equal(pdfRes.questions.length, 3, `Expected 3 PDF questions, got ${pdfRes.questions.length}`);
  assert.deepEqual(
    pdfRes.questions.map((q) => q.type),
    ['mcq', 'true_false', 'short_answer']
  );
  assert.equal(pdfRes.questions[0].options.length, 4, 'PDF MCQ should split all 4 column-spaced options');
  assert.equal(pdfRes.questions[0].correctAnswer, 'B', 'PDF MCQ should detect red B option');
  assert.equal(pdfRes.questions[1].statements.length, 4, 'PDF T/F should extract 4 statements');
  assert.equal(pdfRes.questions[2].correctAnswer, '42', 'PDF Short Answer should extract 42');
  console.log(`Test 5 PDF Parser OK (${pdfRes.stats.pageCount} page, 3/3 questions, ${pdfRes.stats.parseTimeMs}ms)!`);

  // Test 6: Multi-code exam (Mã đề 132 + Mã đề 209) + PHẦN IV Tự luận + HƯỚNG DẪN CHẤM multi-column table + MA TRẬN ĐỀ
  const mkPara = (txt) => ({
    kind: 'paragraph',
    text: txt,
    trimmed: txt.replace(/\t+/g, ' ').replace(/\s+/g, ' ').trim(),
    spans: [{ start: 0, end: txt.length, isBold: false, isUnderline: false, isRed: false, color: null, isHighlight: false }],
    images: [],
    hasUnsupportedImage: false,
  });
  const multiCodeBlocks = [
    mkPara('SỞ GD&ĐT THÀNH PHỐ HUẾ - ĐỀ KIỂM TRA CUỐI KỲ I'),
    mkPara('Họ và tên học sinh: ....... Mã đề 132'),
    mkPara('PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.'),
    mkPara('Câu 1. Cho hình hộp ABCD.A\'B\'C\'D\'. Chọn đáp án đúng:'),
    mkPara('A. A\'C\'\tB. DB\tC. BD\tD. D\'B\''),
    mkPara('Câu 2. Tiệm cận đứng của đồ thị hàm số là:'),
    mkPara('A. x = 2\tB. x = 3\tC. y = 3\tD. y = 2'),
    mkPara('Câu 3. Chọn khẳng định đúng:'),
    mkPara('A. 1\tB. 2\tC. 3\tD. 4'),
    mkPara('Câu 4. Chọn khẳng định sai:'),
    mkPara('A. 1\tB. 2\tC. 3\tD. 4'),
    mkPara('PHẦN II. Câu trắc nghiệm đúng sai.'),
    mkPara('Câu 1. Xét hình hộp chữ nhật:'),
    mkPara('a) Mệnh đề a'),
    mkPara('b) Mệnh đề b'),
    mkPara('c) Mệnh đề c'),
    mkPara('d) Mệnh đề d'),
    mkPara('PHẦN III. Câu trắc nghiệm trả lời ngắn.'),
    mkPara('Câu 1. Tích vô hướng bằng bao nhiêu?'),
    mkPara('PHẦN IV. Tự luận.'),
    mkPara('Câu 1. (0,75 điểm) Tự luận phải bị bỏ qua.'),
    // Second shuffled exam code (must be skipped!)
    mkPara('Họ và tên học sinh: ....... Mã đề 209'),
    mkPara('PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.'),
    mkPara('Câu 1. Câu trùng của mã đề 209 phải bị bỏ qua.'),
    mkPara('A. 1\tB. 2\tC. 3\tD. 4'),
    // HƯỚNG DẪN CHẤM with multi-column answer table
    mkPara('HƯỚNG DẪN CHẤM'),
    mkPara('Phần I. Câu trắc nghiệm nhiều phương án lựa chọn.'),
    mkPara('Câu Mã đề 132 Mã đề 209 Mã đề 357 Mã đề 485'),
    mkPara('1 C A C A'),
    mkPara('2 A D D D'),
    mkPara('3 B A D D'),
    mkPara('4 D B B B'),
    mkPara('Phần II. Câu trắc nghiệm đúng sai.'),
    mkPara('Câu Mã đề 132 Mã đề 209 Mã đề 357 Mã đề 485'),
    mkPara('1 ĐSSS ĐSSS SSĐĐ ĐSSS'),
    mkPara('HƯỚNG DẪN GIẢI CHI TIẾT'),
    mkPara('Phần III. Câu trắc nghiệm trả lời ngắn.'),
    mkPara('Câu Mã đề 132 Mã đề 209 Mã đề 357 Mã đề 485'),
    mkPara('1 6 510 510 510'),
    mkPara('MĐ 132:'),
    mkPara('Câu 1. Lời giải chi tiết không được tạo thành câu mới.'),
    mkPara('MA TRẬN ĐỀ KIỂM TRA CUỐI KỲ I'),
    mkPara('Câu 1. Ma trận không được tạo thành câu mới.'),
  ];
  const multiRes = runExamFsmFromBlocks(multiCodeBlocks, { fileName: 'toanmath.pdf', sourceType: 'pdf' });
  assert.equal(multiRes.questions.length, 6, `Expected 6 questions (4 P1 + 1 P2 + 1 P3), got ${multiRes.questions.length}`);
  assert.deepEqual(
    multiRes.questions.slice(0, 4).map((q) => q.correctAnswer),
    ['C', 'A', 'B', 'D'],
    'Should backfill Part I answers for Mã đề 132 from HƯỚNG DẪN CHẤM'
  );
  assert.deepEqual(
    multiRes.questions[4].correctAnswer,
    { a: true, b: false, c: false, d: false },
    'Should backfill Part II ĐSSS for Mã đề 132 from HƯỚNG DẪN CHẤM'
  );
  assert.equal(multiRes.questions[5].correctAnswer, '6', 'Should backfill Part III answer 6 for Mã đề 132');
  assert.equal(multiRes.stats.warningCount, 0, 'All 6 questions should have 0 warnings');
  console.log('Test 6 Multi-code PDF + Part IV skip + HƯỚNG DẪN CHẤM multi-column backfill OK!');

  console.log('ALL DOCX + PDF PARSER ASSERTIONS PASSED!');
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
