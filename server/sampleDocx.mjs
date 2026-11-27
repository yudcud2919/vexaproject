import JSZip from 'jszip';

/**
 * Generates a valid, ready-to-open Vietnamese THPT 2026 sample .docx exam file.
 * Demonstrates:
 *  - Part 1 (MCQ): Word OMML math equations, underlined/red correct answers, 2x2 option table
 *  - Part 2 (True/False): a, b, c, d statements with underlined true statements + explicit answer line
 *  - Part 3 (Short Answer): math formulas + explicit "Đáp án:" lines
 *  - End-of-document Answer Key Table (BẢNG ĐÁP ÁN)
 */

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

const RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`;

const SAMPLE_DOCUMENT_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
  <w:body>
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>ĐỀ THI THỬ TỐT NGHIỆP THPT 2026 - MÔN TOÁN (FILE MẪU CHUẨN)</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn.</w:t></w:r>
    </w:p>

    <!-- Câu 1: Có công thức OMML + đáp án gạch chân B -->
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Câu 1. </w:t></w:r>
      <w:r><w:t xml:space="preserve">Tiệm cận ngang của đồ thị hàm số </w:t></w:r>
      <m:oMath>
        <m:r><m:t>y=</m:t></m:r>
        <m:f>
          <m:num><m:r><m:t>2x-1</m:t></m:r></m:num>
          <m:den><m:r><m:t>x+3</m:t></m:r></m:den>
        </m:f>
      </m:oMath>
      <w:r><w:t xml:space="preserve"> là đường thẳng có phương trình:</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t xml:space="preserve">A. y = -3</w:t><w:tab/></w:r>
      <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>B.</w:t></w:r>
      <w:r><w:t xml:space="preserve"> y = 2</w:t><w:tab/></w:r>
      <w:r><w:t xml:space="preserve">C. y = -1/3</w:t><w:tab/></w:r>
      <w:r><w:t xml:space="preserve">D. y = 1</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>Lời giải: Ta có giới hạn khi x tiến ra vô cùng bằng tỉ số hệ số bậc cao nhất 2/1 = 2.</w:t></w:r>
    </w:p>

    <!-- Câu 2: Đáp án nằm trong Table 2x2 + tô đỏ đáp án A -->
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Câu 2. </w:t></w:r>
      <w:r><w:t xml:space="preserve">Tính tích phân </w:t></w:r>
      <m:oMath>
        <m:nary>
          <m:naryPr><m:chr m:val="∫"/></m:naryPr>
          <m:sub><m:r><m:t>0</m:t></m:r></m:sub>
          <m:sup><m:r><m:t>2</m:t></m:r></m:sup>
          <m:e><m:r><m:t>3</m:t></m:r><m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>2</m:t></m:r></m:sup></m:sSup><m:r><m:t>dx</m:t></m:r></m:e>
        </m:nary>
      </m:oMath>
      <w:r><w:t xml:space="preserve"> bằng:</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>A.</w:t></w:r><w:r><w:t xml:space="preserve"> 8</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>B. 4</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>C. 12</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>D. 6</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>

    <!-- Câu 3: Đáp án mỗi dòng 1 phương án, lấy đáp án từ Bảng đáp án cuối đề -->
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Câu 3. </w:t></w:r>
      <w:r><w:t xml:space="preserve">Giá trị của </w:t></w:r>
      <m:oMath>
        <m:rad><m:e><m:r><m:t>16</m:t></m:r></m:e></m:rad>
        <m:r><m:t>+</m:t></m:r>
        <m:sSub><m:e><m:r><m:t>log</m:t></m:r></m:e><m:sub><m:r><m:t>2</m:t></m:r></m:sub></m:sSub>
        <m:r><m:t>8</m:t></m:r>
      </m:oMath>
      <w:r><w:t xml:space="preserve"> bằng:</w:t></w:r>
    </w:p>
    <w:p><w:r><w:t>A. 5</w:t></w:r></w:p>
    <w:p><w:r><w:t>B. 6</w:t></w:r></w:p>
    <w:p><w:r><w:t>C. 7</w:t></w:r></w:p>
    <w:p><w:r><w:t>D. 8</w:t></w:r></w:p>

    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>PHẦN II. Câu trắc nghiệm đúng sai.</w:t></w:r>
    </w:p>

    <!-- Câu 4: Đúng/Sai với a), b) gạch chân (Đúng), c), d) thường (Sai) -->
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Câu 4. </w:t></w:r>
      <w:r><w:t xml:space="preserve">Cho hàm số </w:t></w:r>
      <m:oMath>
        <m:r><m:t>f(x)=</m:t></m:r>
        <m:sSup><m:e><m:r><m:t>x</m:t></m:r></m:e><m:sup><m:r><m:t>3</m:t></m:r></m:sup></m:sSup>
        <m:r><m:t>-3x+2</m:t></m:r>
      </m:oMath>
      <w:r><w:t xml:space="preserve">. Xét tính đúng sai của các mệnh đề sau:</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>a)</w:t></w:r>
      <w:r><w:t xml:space="preserve"> Tập xác định của hàm số là D = R.</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>b)</w:t></w:r>
      <w:r><w:t xml:space="preserve"> Đạo hàm f'(x) = 3x^2 - 3 có hai nghiệm phân biệt.</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>c) Hàm số đồng biến trên khoảng (-1; 1).</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>d) Giá trị cực tiểu của hàm số bằng 4.</w:t></w:r>
    </w:p>

    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>PHẦN III. Câu trắc nghiệm trả lời ngắn.</w:t></w:r>
    </w:p>

    <!-- Câu 5: Trả lời ngắn -->
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">Câu 5. </w:t></w:r>
      <w:r><w:t xml:space="preserve">Có bao nhiêu giá trị nguyên của tham số m thuộc đoạn [-10; 10] để hàm số đồng biến trên R?</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>Đáp án: 8</w:t></w:r>
    </w:p>

    <!-- Bảng đáp án cuối đề -->
    <w:p>
      <w:r><w:rPr><w:b/></w:rPr><w:t>BẢNG ĐÁP ÁN</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>1B</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>2A</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>3C</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>`;

export async function generateSampleDocxBuffer() {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES_XML);
  zip.file('_rels/.rels', RELS_XML);
  zip.file('word/_rels/document.xml.rels', DOC_RELS_XML);
  zip.file('word/document.xml', SAMPLE_DOCUMENT_XML);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
