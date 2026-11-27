export type QuestionType = 'mcq' | 'true_false' | 'short_answer';

export interface McqOption {
  key: 'A' | 'B' | 'C' | 'D';
  content: string;
}

export interface TrueFalseStatement {
  key: 'a' | 'b' | 'c' | 'd';
  content: string;
}

export interface ExamQuestion {
  id: number;
  part: 1 | 2 | 3;
  type: QuestionType;
  prompt: string;
  formula?: string;
  options?: McqOption[];
  statements?: TrueFalseStatement[];
  placeholder?: string;
  correctAnswer?: string | Record<'a' | 'b' | 'c' | 'd', boolean>;
  explanation?: string;
}

export interface ExamMeta {
  id: string;
  title: string;
  subject: string;
  code: string;
  durationMinutes: number;
  totalQuestions: number;
  teacher: string;
  school: string;
  attemptsAllowed: number;
  createdAt: string;
  submissionsCount: number;
  status: 'active' | 'draft' | 'closed';
}

export const SAMPLE_EXAMS: ExamMeta[] = [
  {
    id: 'a4k9-m2x7',
    title: 'Đề thi thử Tốt nghiệp THPT 2026 - Môn Toán',
    subject: 'Toán học 12',
    code: '101',
    durationMinutes: 90,
    totalQuestions: 18,
    teacher: 'Thầy Nguyễn Minh Tuấn',
    school: 'THPT Chuyên Khoa học Tự nhiên',
    attemptsAllowed: 1,
    createdAt: '25/11/2026',
    submissionsCount: 142,
    status: 'active',
  },
  {
    id: 'v8p3-q5n1',
    title: 'Kiểm tra 45 phút Vật Lý 12 - Khí lý tưởng & Nhiệt học',
    subject: 'Vật lý 12',
    code: '204',
    durationMinutes: 45,
    totalQuestions: 28,
    teacher: 'Cô Trần Thu Hương',
    school: 'THPT Chu Văn An',
    attemptsAllowed: 2,
    createdAt: '23/11/2026',
    submissionsCount: 86,
    status: 'active',
  },
  {
    id: 'e2t6-r9b4',
    title: 'Đề kiểm tra giữa học kỳ I - Tiếng Anh 12 (Global Success)',
    subject: 'Tiếng Anh 12',
    code: '305',
    durationMinutes: 50,
    totalQuestions: 40,
    teacher: 'Cô Lê Hải Yến',
    school: 'THPT Việt Đức',
    attemptsAllowed: 1,
    createdAt: '20/11/2026',
    submissionsCount: 215,
    status: 'active',
  },
  {
    id: 'h5c1-w3z8',
    title: 'Luyện tập trắc nghiệm Hóa học 12 - Ester & Lipid',
    subject: 'Hóa học 12',
    code: '112',
    durationMinutes: 30,
    totalQuestions: 20,
    teacher: 'Thầy Phạm Quốc Bảo',
    school: 'THPT Yên Hòa',
    attemptsAllowed: 3,
    createdAt: '18/11/2026',
    submissionsCount: 64,
    status: 'draft',
  },
];

export const MOCK_QUESTIONS: ExamQuestion[] = [
  {
    id: 1,
    part: 1,
    type: 'mcq',
    prompt: 'Cho hàm số y = f(x) có bảng biến thiên trên khoảng (-∞; +∞) với đạo hàm f\'(x) = x² - 4x + 3. Hàm số đã cho nghịch biến trên khoảng nào dưới đây?',
    options: [
      { key: 'A', content: '(-∞; 1)' },
      { key: 'B', content: '(1; 3)' },
      { key: 'C', content: '(3; +∞)' },
      { key: 'D', content: '(0; 2)' },
    ],
    correctAnswer: 'B',
    explanation: 'f\'(x) = (x - 1)(x - 3) < 0 khi và chỉ khi 1 < x < 3.',
  },
  {
    id: 2,
    part: 1,
    type: 'mcq',
    prompt: 'Tiệm cận ngang của đồ thị hàm số y = (2x - 1) / (x + 3) là đường thẳng có phương trình:',
    options: [
      { key: 'A', content: 'y = 2' },
      { key: 'B', content: 'x = -3' },
      { key: 'C', content: 'y = -1/3' },
      { key: 'D', content: 'y = 1' },
    ],
    correctAnswer: 'A',
    explanation: 'Giới hạn khi x → ±∞ bằng tỉ số hệ số bậc nhất 2/1 = 2.',
  },
  {
    id: 3,
    part: 1,
    type: 'mcq',
    prompt: 'Trong không gian Oxyz, cho hai điểm A(1; -2; 3) và B(3; 0; -1). Tọa độ trung điểm I của đoạn thẳng AB là:',
    options: [
      { key: 'A', content: 'I(2; -1; 1)' },
      { key: 'B', content: 'I(4; -2; 2)' },
      { key: 'C', content: 'I(1; 1; -2)' },
      { key: 'D', content: 'I(2; 1; 1)' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 4,
    part: 1,
    type: 'mcq',
    prompt: 'Họ tất cả các nguyên hàm của hàm số f(x) = 3x² + cos(x) là:',
    options: [
      { key: 'A', content: 'x³ + sin(x) + C' },
      { key: 'B', content: 'x³ - sin(x) + C' },
      { key: 'C', content: '6x - sin(x) + C' },
      { key: 'D', content: '3x³ + sin(x) + C' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 5,
    part: 1,
    type: 'mcq',
    prompt: 'Với a là số thực dương tùy ý, giá trị của biểu thức log₂(8a³) bằng:',
    options: [
      { key: 'A', content: '3 + 3log₂(a)' },
      { key: 'B', content: '8 + 3log₂(a)' },
      { key: 'C', content: '3 + log₂(a)' },
      { key: 'D', content: '9log₂(a)' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 6,
    part: 1,
    type: 'mcq',
    prompt: 'Tập nghiệm của bất phương trình 2^(x - 1) > 8 là:',
    options: [
      { key: 'A', content: '(4; +∞)' },
      { key: 'B', content: '(3; +∞)' },
      { key: 'C', content: '(-∞; 4)' },
      { key: 'D', content: '[4; +∞)' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 7,
    part: 1,
    type: 'mcq',
    prompt: 'Cho cấp số cộng (uₙ) với u₁ = 2 và công sai d = 5. Giá trị của u₄ bằng:',
    options: [
      { key: 'A', content: '17' },
      { key: 'B', content: '22' },
      { key: 'C', content: '12' },
      { key: 'D', content: '20' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 8,
    part: 1,
    type: 'mcq',
    prompt: 'Cho hình chóp S.ABCD có đáy ABCD là hình vuông cạnh a, cạnh bên SA vuông góc với mặt phẳng đáy và SA = 3a. Thể tích khối chóp S.ABCD bằng:',
    options: [
      { key: 'A', content: 'a³' },
      { key: 'B', content: '3a³' },
      { key: 'C', content: 'a³ / 3' },
      { key: 'D', content: '2a³' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 9,
    part: 1,
    type: 'mcq',
    prompt: 'Trong không gian Oxyz, vectơ nào dưới đây là một vectơ pháp tuyến của mặt phẳng (P): 2x - y + 3z - 5 = 0?',
    options: [
      { key: 'A', content: 'n = (2; -1; 3)' },
      { key: 'B', content: 'n = (2; 1; 3)' },
      { key: 'C', content: 'n = (2; -1; -5)' },
      { key: 'D', content: 'n = (-1; 3; -5)' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 10,
    part: 1,
    type: 'mcq',
    prompt: 'Một mẫu số liệu ghép nhóm có phương sai S² = 16. Độ lệch chuẩn S của mẫu số liệu ghép nhóm đó bằng:',
    options: [
      { key: 'A', content: '4' },
      { key: 'B', content: '8' },
      { key: 'C', content: '256' },
      { key: 'D', content: '2' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 11,
    part: 1,
    type: 'mcq',
    prompt: 'Giá trị lớn nhất của hàm số f(x) = x³ - 3x + 2 trên đoạn [0; 2] bằng:',
    options: [
      { key: 'A', content: '4' },
      { key: 'B', content: '2' },
      { key: 'C', content: '0' },
      { key: 'D', content: '6' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 12,
    part: 1,
    type: 'mcq',
    prompt: 'Cho tích phân ∫₀² f(x)dx = 5 và ∫₀² g(x)dx = -2. Giá trị của ∫₀² [2f(x) - g(x)]dx bằng:',
    options: [
      { key: 'A', content: '12' },
      { key: 'B', content: '8' },
      { key: 'C', content: '10' },
      { key: 'D', content: '6' },
    ],
    correctAnswer: 'A',
  },
  {
    id: 13,
    part: 2,
    type: 'true_false',
    prompt: 'Cho hàm số f(x) = (x² - 2x + 2) / (x - 1). Xét tính đúng sai của các mệnh đề sau:',
    statements: [
      { key: 'a', content: 'Tập xác định của hàm số là D = ℝ \\ {1}.' },
      { key: 'b', content: 'Đồ thị hàm số có đường tiệm cận đứng là x = 1 và tiệm cận xiên là y = x - 1.' },
      { key: 'c', content: 'Hàm số đạt cực đại tại điểm x = 2 và cực tiểu tại điểm x = 0.' },
      { key: 'd', content: 'Tâm đối xứng của đồ thị hàm số là điểm I(1; 0).' },
    ],
    correctAnswer: { a: true, b: true, c: false, d: true },
  },
  {
    id: 14,
    part: 2,
    type: 'true_false',
    prompt: 'Một chất điểm chuyển động thẳng với vận tốc v(t) = 6t - t² (m/s) trong khoảng thời gian t ∈ [0; 6] (giây). Xét các khẳng định sau:',
    statements: [
      { key: 'a', content: 'Gia tốc của chất điểm tại thời điểm t = 2 giây là a(2) = 2 m/s².' },
      { key: 'b', content: 'Vận tốc lớn nhất của chất điểm đạt được trong 6 giây đầu là 9 m/s.' },
      { key: 'c', content: 'Quãng đường chất điểm đi được trong 3 giây đầu tiên là 18 mét.' },
      { key: 'd', content: 'Tại thời điểm t = 6 giây, chất điểm dừng lại.' },
    ],
    correctAnswer: { a: true, b: true, c: true, d: true },
  },
  {
    id: 15,
    part: 3,
    type: 'short_answer',
    prompt: 'Có bao nhiêu giá trị nguyên của tham số m thuộc đoạn [-10; 10] để hàm số y = x³ - 3x² + mx + 1 đồng biến trên ℝ?',
    placeholder: 'Nhập đáp án (VD: 8)',
    correctAnswer: '8',
  },
  {
    id: 16,
    part: 3,
    type: 'short_answer',
    prompt: 'Trong không gian Oxyz, tính khoảng cách từ điểm M(1; 2; -1) đến mặt phẳng (P): 2x - y + 2z + 4 = 0 (làm tròn đến hàng phần trăm).',
    placeholder: 'Nhập đáp án (VD: 0.67)',
    correctAnswer: '0.67',
  },
  {
    id: 17,
    part: 3,
    type: 'short_answer',
    prompt: 'Một hộp chứa 5 bi xanh và 7 bi đỏ. Lấy ngẫu nhiên đồng thời 3 viên bi. Xác suất để lấy được ít nhất 2 viên bi xanh bằng a/b (tối giản). Tính a + b.',
    placeholder: 'Nhập đáp án số nguyên',
    correctAnswer: '62',
  },
  {
    id: 18,
    part: 3,
    type: 'short_answer',
    prompt: 'Tính diện tích hình phẳng giới hạn bởi đồ thị hàm số y = x² - 4x + 3 và trục hoành (làm tròn đến hàng phần trăm).',
    placeholder: 'Nhập đáp án (VD: 1.33)',
    correctAnswer: '1.33',
  },
];
