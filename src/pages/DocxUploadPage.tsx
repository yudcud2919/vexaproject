import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FileText,
  FileUp,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Pencil,
  Scale,
  Search,
  Sigma,
  Sparkles,
  Upload,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { AzotaExamEditor, AzotaExamEditorHandle } from '../components/AzotaExamEditor';
import { ExamConfigStep } from '../components/ExamConfigStep';
import { ParsedImageAsset, RichMathText } from '../components/RichMathText';
import { ThemeToggle } from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { pushNotification } from '../utils/notificationStore';
import {
  ParsedQuestion,
  findQuestionLineInMarkup,
  findQuestionRefAtLine,
  parseAzotaMarkup,
  serializeToAzotaMarkup,
} from '../utils/azotaMarkupParser';
import {
  ExamGeneralConfig,
  SavedExamRecord,
  computeDefaultPartScores,
  fetchExamById,
  formatScore,
  generateExamId,
  getPointsPerQuestion,
  getTotalScore,
  guessGradeFromText,
  guessSubjectFromText,
  rebalancePartScoresToTen,
  round2,
  saveExamToServer,
} from '../utils/examStorage';

interface ParsedDocxResult {
  title: string;
  fileName: string;
  sourceType?: 'docx' | 'pdf';
  sourceText: string;
  questions: ParsedQuestion[];
  images: Record<string, ParsedImageAsset>;
  stats: {
    totalQuestions: number;
    byPart: { 1: number; 2: number; 3: number };
    withAnswers: number;
    warningCount: number;
    imageCount: number;
    equationCount: number;
    pageCount?: number;
    parseTimeMs: number;
  };
}

const PART_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Phần I • Trắc nghiệm',
  2: 'Phần II • Đúng / Sai',
  3: 'Phần III • Trả lời ngắn',
};

type ViewMode = 'split' | 'editor' | 'preview';

export const DocxUploadPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editingExamIdParam = searchParams.get('edit');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<AzotaExamEditorHandle | null>(null);
  const previewListRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ParsedDocxResult | null>(null);
  const [examId, setExamId] = useState<string>(() => generateExamId());
  const [editingMeta, setEditingMeta] = useState<Pick<
    SavedExamRecord,
    'id' | 'code' | 'createdAt' | 'submissionsCount' | 'status'
  > | null>(null);
  const [editorText, setEditorText] = useState('');
  const [workflowStep, setWorkflowStep] = useState<'edit' | 'config'>('edit');
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'preview' : 'split'
  );
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // Exam General Config + 10-Point Per-Part Scoring State
  const [examConfig, setExamConfig] = useState<ExamGeneralConfig>({
    title: '',
    grade: 'Khối 12',
    subject: 'Toán học',
    purpose: '',
    description: '',
    durationMinutes: 90,
    attemptsAllowed: 1,
    shuffleQuestions: false,
    shuffleOptions: false,
    partScores: { 1: 3, 2: 4, 3: 3 },
  });

  // Two-way active focus tracking (Editor <-> Preview)
  const [activeQuestionId, setActiveQuestionId] = useState<number | null>(null);
  const [activeEditorLine, setActiveEditorLine] = useState<number | null>(null);

  // Scalable Question Navigator state (for 100-500+ question exams)
  const [navExpanded, setNavExpanded] = useState(false);
  const [navFilter, setNavFilter] = useState<'all' | 1 | 2 | 3 | 'warnings'>('all');
  const [jumpQuery, setJumpQuery] = useState('');

  // Horizontal resizable editor width (%) in split mode
  const [editorWidthPct, setEditorWidthPct] = useState(48);
  const [isResizing, setIsResizing] = useState(false);

  // Compact visual toast (top-right below navbar)
  const [toast, setToast] = useState<{
    id: number;
    part: 1 | 2 | 3;
    questionLabel: string;
    answerLabel: string;
  } | null>(null);

  function playAnswerChangeSound() {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => { });
      }
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(990, now + 0.08);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {
      // Ignore if browser blocks audio
    }
  }

  function showAnswerToast(part: 1 | 2 | 3, questionLabel: string, answerLabel: string) {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    playAnswerChangeSound();
    setToast({ id: Date.now(), part, questionLabel, answerLabel });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2200);
  }

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Load an already-published exam when opened via /dashboard/upload-docx?edit=<id>
  useEffect(() => {
    if (!editingExamIdParam) return;
    let cancelled = false;
    setLoading(true);
    fetchExamById(editingExamIdParam)
      .then((saved) => {
        if (cancelled) return;
        if (!saved) {
          setError(`Không tìm thấy đề thi có mã ID "${editingExamIdParam}".`);
          return;
        }
        const serialized = saved.sourceText || serializeToAzotaMarkup(saved.questions || []);
        const restoredQuestions = saved.questions?.length ? saved.questions : parseAzotaMarkup(serialized);
        const restoredImages = saved.images || {};
        const stats = computeStats(restoredQuestions, {
          totalQuestions: restoredQuestions.length,
          byPart: saved.byPart,
          withAnswers: 0,
          warningCount: 0,
          imageCount: Object.keys(restoredImages).length,
          equationCount: 0,
          parseTimeMs: 0,
        });

        setExamId(saved.id);
        setEditingMeta({
          id: saved.id,
          code: saved.code,
          createdAt: saved.createdAt,
          submissionsCount: saved.submissionsCount,
          status: saved.status,
        });
        setResult({
          title: saved.title,
          fileName: saved.fileName,
          sourceType: saved.sourceType,
          sourceText: serialized,
          questions: restoredQuestions,
          images: restoredImages,
          stats,
        });
        setEditorText(serialized);
        setExamConfig({
          title: saved.title,
          grade: saved.grade,
          subject: saved.subject,
          purpose: saved.purpose,
          description: saved.description || '',
          durationMinutes: saved.durationMinutes,
          attemptsAllowed: saved.attemptsAllowed,
          shuffleQuestions: saved.shuffleQuestions,
          shuffleOptions: saved.shuffleOptions,
          partScores: saved.partScores,
        });
        setActiveQuestionId(restoredQuestions[0]?.id ?? null);
        setWorkflowStep('edit');
        setError(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editingExamIdParam]);

  useEffect(() => {
    if (!isResizing) return;

    function handlePointerMove(e: PointerEvent) {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      setEditorWidthPct(Math.min(75, Math.max(25, rawPct)));
    }

    function handlePointerUp() {
      setIsResizing(false);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing]);

  function computeStats(
    questions: ParsedQuestion[],
    prevStats?: ParsedDocxResult['stats']
  ): ParsedDocxResult['stats'] {
    const byPart = { 1: 0, 2: 0, 3: 0 };
    let withAnswers = 0;
    let warningCount = 0;
    for (const q of questions) {
      byPart[q.part] = (byPart[q.part] || 0) + 1;
      const hasAns =
        q.type === 'true_false'
          ? Object.keys((q.correctAnswer as Record<string, boolean>) || {}).length === 4
          : Boolean(q.correctAnswer && String(q.correctAnswer).trim());
      if (hasAns) withAnswers += 1;
      if (q.warnings.length > 0) warningCount += 1;
    }
    return {
      totalQuestions: questions.length,
      byPart,
      withAnswers,
      warningCount,
      imageCount: prevStats?.imageCount ?? 0,
      equationCount: prevStats?.equationCount ?? 0,
      parseTimeMs: prevStats?.parseTimeMs ?? 0,
    };
  }

  /** Scroll Left Editor to a specific question (Right -> Left sync) */
  function focusQuestionInEditor(question: ParsedQuestion, sourceTextOverride?: string) {
    setActiveQuestionId(question.id);
    const text = sourceTextOverride ?? editorText;
    const lineIdx = findQuestionLineInMarkup(text, question.part, question.partIndex ?? question.id);
    if (lineIdx >= 0) {
      setActiveEditorLine(lineIdx);
      requestAnimationFrame(() => {
        editorRef.current?.scrollToLine(lineIdx);
      });
    }
  }

  /** Scroll Right Preview card into vertical center (Left -> Right sync) */
  function scrollPreviewToQuestion(questionId: number) {
    setActiveQuestionId(questionId);
    const card = document.getElementById(`parsed-q-${questionId}`);
    const container = previewListRef.current;
    if (card && container) {
      const cardRect = card.getBoundingClientRect();
      const contRect = container.getBoundingClientRect();
      const targetTop =
        container.scrollTop +
        (cardRect.top - contRect.top) -
        container.clientHeight / 2 +
        cardRect.height / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    } else if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  /** Handle cursor movement in Left Editor -> auto-scroll Right Preview */
  function handleEditorCursorLineChange(lineIndex: number) {
    setActiveEditorLine(lineIndex);
    if (!result) return;
    const ref = findQuestionRefAtLine(editorText, lineIndex);
    if (!ref) return;
    const matched = result.questions.find(
      (q) => q.part === ref.part && (q.partIndex ?? q.id) === ref.partIndex
    );
    if (matched && matched.id !== activeQuestionId) {
      scrollPreviewToQuestion(matched.id);
    }
  }

  async function uploadAndParse(file: File) {
    setError(null);
    const lowerName = file.name.toLowerCase();
    const isDocx = lowerName.endsWith('.docx');
    const isPdf = lowerName.endsWith('.pdf');
    if (!isDocx && !isPdf) {
      setError('Vui lòng chọn file Word (.docx) hoặc file PDF (.pdf).');
      return;
    }
    setLoading(true);
    try {
      const endpoint = isPdf ? '/api/exams/parse-pdf' : '/api/exams/parse-docx';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data: ParsedDocxResult & { error?: string } = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Không thể quét file ${isPdf ? '.pdf' : '.docx'}.`);
      }
      setResult(data);
      if (!editingMeta) {
        setExamId(generateExamId());
      }
      setEditorText(data.sourceText || serializeToAzotaMarkup(data.questions));
      setActiveQuestionId(data.questions[0]?.id ?? null);
      setActiveEditorLine(null);
      setNavFilter('all');
      setNavExpanded(false);
      setWorkflowStep('edit');
      const combinedName = `${data.title} ${data.fileName}`;
      setExamConfig((prev) => ({
        ...prev,
        title: data.title || data.fileName,
        grade: guessGradeFromText(combinedName),
        subject: guessSubjectFromText(combinedName),
        purpose: editingMeta ? prev.purpose : '',
        description: editingMeta ? prev.description : '',
        partScores: computeDefaultPartScores(data.stats.byPart),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã xảy ra lỗi khi đọc file.');
    } finally {
      setLoading(false);
    }
  }

  async function testWithSampleDocx() {
    setError(null);
    setLoading(true);
    try {
      const sampleRes = await fetch('/api/exams/sample-docx');
      if (!sampleRes.ok) throw new Error('Không tải được file mẫu.');
      const blob = await sampleRes.blob();
      const file = new File([blob], 'de-thi-mau-thpt-2026.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      await uploadAndParse(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chạy thử file mẫu.');
      setLoading(false);
    }
  }

  function formatAnswerSummary(q: ParsedQuestion): string {
    if (q.type === 'mcq') return String(q.correctAnswer || 'Chưa chọn');
    if (q.type === 'true_false') {
      const map = (typeof q.correctAnswer === 'object' && q.correctAnswer ? q.correctAnswer : {}) as Record<
        string,
        boolean
      >;
      return ['a', 'b', 'c', 'd'].map((k) => `${k}:${map[k] ? 'Đ' : 'S'}`).join(' ');
    }
    return String(q.correctAnswer || 'Trống');
  }

  function handleEditorChange(nextText: string) {
    setEditorText(nextText);
    const liveQuestions = parseAzotaMarkup(nextText);
    if (result && result.questions.length === liveQuestions.length) {
      for (let i = 0; i < liveQuestions.length; i++) {
        const prevQ = result.questions[i];
        const nextQ = liveQuestions[i];
        const prevStr = formatAnswerSummary(prevQ);
        const nextStr = formatAnswerSummary(nextQ);
        if (prevQ.part === nextQ.part && prevStr !== nextStr) {
          showAnswerToast(nextQ.part, `Câu ${nextQ.partIndex ?? nextQ.id}`, nextStr);
          scrollPreviewToQuestion(nextQ.id);
          break;
        }
      }
    }
    setResult((prev) => {
      if (!prev) {
        return {
          title: 'Đề thi mới',
          fileName: 'manual-editor.docx',
          sourceText: nextText,
          questions: liveQuestions,
          images: {},
          stats: computeStats(liveQuestions),
        };
      }
      return {
        ...prev,
        sourceText: nextText,
        questions: liveQuestions,
        stats: computeStats(liveQuestions, prev.stats),
      };
    });
  }

  function handleSortCanonical() {
    if (!result) return;
    const sorted = parseAzotaMarkup(editorText);
    const canonical = serializeToAzotaMarkup(sorted);
    setEditorText(canonical);
    setResult((prev) =>
      prev
        ? {
          ...prev,
          sourceText: canonical,
          questions: sorted,
          stats: computeStats(sorted, prev.stats),
        }
        : prev
    );
  }

  function syncQuestionsAndEditor(nextQuestions: ParsedQuestion[], focusTarget?: ParsedQuestion) {
    const canonical = serializeToAzotaMarkup(nextQuestions);
    setEditorText(canonical);
    setResult((prev) =>
      prev
        ? {
          ...prev,
          sourceText: canonical,
          questions: nextQuestions,
          stats: computeStats(nextQuestions, prev.stats),
        }
        : prev
    );
    if (focusTarget) {
      focusQuestionInEditor(focusTarget, canonical);
    }
  }

  function updateMcqAnswer(questionId: number, key: string) {
    if (!result) return;
    const target = result.questions.find((q) => q.id === questionId);
    const nextQuestions = result.questions.map((q) => {
      if (q.id !== questionId) return q;
      return {
        ...q,
        correctAnswer: key,
        warnings: q.warnings.filter((w) => !w.includes('đáp án đúng')),
      };
    });
    syncQuestionsAndEditor(nextQuestions, target);
    if (target) {
      showAnswerToast(1, `Câu ${target.partIndex ?? target.id}`, key);
    }
  }

  function updateTfAnswer(questionId: number, stmtKey: string, val: boolean) {
    if (!result) return;
    const target = result.questions.find((q) => q.id === questionId);
    const nextQuestions = result.questions.map((q) => {
      if (q.id !== questionId) return q;
      const cur = (typeof q.correctAnswer === 'object' && q.correctAnswer ? q.correctAnswer : {}) as Record<
        string,
        boolean
      >;
      const nextAns = { ...cur, [stmtKey]: val };
      return {
        ...q,
        correctAnswer: nextAns,
        warnings:
          Object.keys(nextAns).length >= 4
            ? q.warnings.filter((w) => !w.includes('đáp án Đúng/Sai'))
            : q.warnings,
      };
    });
    syncQuestionsAndEditor(nextQuestions, target);
    if (target) {
      showAnswerToast(2, `Câu ${target.partIndex ?? target.id} • ${stmtKey})`, val ? 'Đúng' : 'Sai');
    }
  }

  function updateShortAnswer(questionId: number, val: string) {
    if (!result) return;
    const target = result.questions.find((q) => q.id === questionId);
    const nextQuestions = result.questions.map((q) => {
      if (q.id !== questionId) return q;
      return {
        ...q,
        correctAnswer: val,
        warnings: val.trim() ? q.warnings.filter((w) => !w.includes('trả lời ngắn')) : q.warnings,
      };
    });
    syncQuestionsAndEditor(nextQuestions, target);
    if (target) {
      showAnswerToast(3, `Câu ${target.partIndex ?? target.id}`, val.trim() || 'Trống');
    }
  }

  function copyJsonOutput() {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(result.questions, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  }

  function updatePartScoreInline(part: 1 | 2 | 3, raw: string) {
    const val = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(val) || val < 0) return;
    setExamConfig((prev) => ({
      ...prev,
      partScores: {
        ...prev.partScores,
        [part]: round2(Math.min(10, val)),
      },
    }));
  }

  function handleTitleChange(nextTitle: string) {
    setResult((prev) => (prev ? { ...prev, title: nextTitle } : prev));
    setExamConfig((prev) => ({ ...prev, title: nextTitle }));
  }

  async function handleSaveExamConfig() {
    if (!result) return;
    const now = new Date();
    const formattedDate = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}/${now.getFullYear()}`;
    const code = editingMeta?.code || String(Math.floor(101 + Math.random() * 890));
    const finalId = editingMeta?.id || examId;
    const finalTitle = examConfig.title.trim() || result.title;
    await saveExamToServer({
      id: finalId,
      title: finalTitle,
      grade: examConfig.grade,
      subject: examConfig.subject,
      purpose: examConfig.purpose,
      description: examConfig.description.trim(),
      code,
      durationMinutes: examConfig.durationMinutes,
      attemptsAllowed: examConfig.attemptsAllowed,
      shuffleQuestions: examConfig.shuffleQuestions,
      shuffleOptions: examConfig.shuffleOptions,
      totalQuestions: result.stats.totalQuestions,
      byPart: result.stats.byPart,
      partScores: examConfig.partScores,
      sourceType: result.sourceType || 'docx',
      fileName: result.fileName,
      createdAt: editingMeta?.createdAt || formattedDate,
      submissionsCount: editingMeta?.submissionsCount ?? 0,
      status: editingMeta?.status || 'active',
      questions: result.questions,
      sourceText: editorText,
      images: result.images,
    });
    pushNotification({
      userId: user?.id,
      category: editingMeta ? 'exam_updated' : 'exam_created',
      title: editingMeta ? 'Đã cập nhật đề thi' : 'Đã tạo & xuất bản đề thi mới',
      message: `"${finalTitle}" (ID: ${finalId}) • ${result.questions.length} câu hỏi.`,
      link: `/exam/${finalId}`,
    });
    navigate('/dashboard', {
      state: {
        savedToast: {
          id: finalId,
          title: finalTitle,
          isEdit: Boolean(editingMeta),
        },
      },
    });
  }

  const displayedQuestions = result
    ? result.questions.filter((q) => {
      if (onlyWarnings && q.warnings.length === 0) return false;
      if (navFilter === 'warnings') return q.warnings.length > 0;
      if (navFilter === 1 || navFilter === 2 || navFilter === 3) return q.part === navFilter;
      return true;
    })
    : [];

  function handleQuickJump(e: React.FormEvent) {
    e.preventDefault();
    if (!result || !jumpQuery.trim()) return;
    const raw = jumpQuery.trim().toLowerCase();
    // Support typing "145", "c145", or "p2.c8"
    const partMatch = raw.match(/^p([123])[.\s-]*c?(\d+)$/i);
    let found: ParsedQuestion | undefined;
    if (partMatch) {
      const p = Number(partMatch[1]) as 1 | 2 | 3;
      const idx = Number(partMatch[2]);
      found = result.questions.find((q) => q.part === p && (q.partIndex ?? q.id) === idx);
    } else {
      const num = Number(raw.replace(/^c/i, ''));
      if (Number.isFinite(num) && num > 0) {
        // Prioritize current filtered part if active, else global id / partIndex
        found =
          (navFilter === 1 || navFilter === 2 || navFilter === 3
            ? result.questions.find((q) => q.part === navFilter && (q.partIndex ?? q.id) === num)
            : undefined) ||
          result.questions.find((q) => q.id === num) ||
          result.questions.find((q) => (q.partIndex ?? q.id) === num);
      }
    }
    if (found) {
      if (navFilter !== 'all' && navFilter !== found.part) {
        setNavFilter('all');
      }
      if (onlyWarnings && found.warnings.length === 0) {
        setOnlyWarnings(false);
      }
      requestAnimationFrame(() => {
        scrollPreviewToQuestion(found!.id);
        focusQuestionInEditor(found!);
      });
      setJumpQuery('');
    }
  }

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-800">
      {/* Hidden File Input (.docx + .pdf) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) uploadAndParse(file);
          e.target.value = '';
        }}
      />

      {/* Compact Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 w-full max-w-[1920px] items-center justify-between px-3 sm:px-5">
          <div className="flex items-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại
            </Link>
            <AzotaLogo size="sm" />
            {editingMeta ? (
              <span className="hidden items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 md:inline-flex">
                <Pencil className="h-3 w-3" />
                Chỉnh sửa đề • {editingMeta.id}
              </span>
            ) : (
              <span className="hidden rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 md:inline-flex">
                Tạo đề chuẩn THPT mới
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {result && workflowStep === 'edit' && (
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`hidden items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition md:inline-flex ${viewMode === 'split' ? 'bg-white text-azota-700 shadow-sm' : 'text-slate-600'
                    }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  Song song
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('editor')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${viewMode === 'editor' ? 'bg-white text-azota-700 shadow-sm' : 'text-slate-600'
                    }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span className="hidden xs:inline sm:inline">Khung sửa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${viewMode === 'preview' ? 'bg-white text-azota-700 shadow-sm' : 'text-slate-600'
                    }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden xs:inline sm:inline">Xem trước</span>
                </button>
              </div>
            )}

            {result && workflowStep === 'edit' && (
              <button
                type="button"
                onClick={() => setWorkflowStep('config')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
              >
                Tiếp tục • Cấu hình đề
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1920px] px-3 py-3 sm:px-5">
        {!result ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) uploadAndParse(file);
            }}
            className={`mx-auto mt-6 max-w-4xl rounded-2xl border-2 border-dashed bg-white p-8 text-center transition sm:p-12 ${dragging ? 'border-azota-500 bg-azota-50/40' : 'border-slate-300 hover:border-azota-400'
              }`}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-azota-50 text-azota-600">
              <FileUp className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-slate-900">
              Tải lên đề thi Word (.docx) hoặc PDF (.pdf) để tách & chỉnh sửa
            </h1>
            <p className="mx-auto mt-1.5 max-w-2xl text-xs text-slate-500 sm:text-sm">
              Tự động nhận diện đủ 3 dạng <strong>Trắc nghiệm → Đúng/Sai → Trả lời ngắn</strong>, hỗ trợ tải lên trực
              tiếp file <strong>.docx</strong> (kèm công thức Toán học) và <strong>.pdf</strong>, tự sắp xếp
              chuẩn thứ tự và đồng bộ 2 chiều.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-azota-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-azota-700 disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                {loading ? 'Đang quét nội dung file...' : 'Chọn file Word (.docx) hoặc PDF (.pdf)'}
              </button>
            </div>

            {error && (
              <div className="mx-auto mt-4 flex max-w-xl items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}
          </div>
        ) : workflowStep === 'config' ? (
          <ExamConfigStep
            examId={examId}
            config={examConfig}
            onChange={setExamConfig}
            byPart={result.stats.byPart}
            onBackToEdit={() => setWorkflowStep('edit')}
            onCancel={() => navigate('/dashboard')}
            onSave={handleSaveExamConfig}
          />
        ) : (
          <div className="space-y-2.5">
            {error && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            {/* Single Sleek Compact Status Bar + Live 10-Point Per-Part Scoring Inputs */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs shadow-sm">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                  <Layers className="h-3.5 w-3.5 text-azota-600" />
                  {result.stats.totalQuestions} câu
                </span>

                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  ĐA: {result.stats.withAnswers}/{result.stats.totalQuestions}
                </span>

                {result.stats.pageCount ? (
                  <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 font-semibold text-rose-700">
                    <FileText className="h-3.5 w-3.5" />
                    PDF • {result.stats.pageCount} trang
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <Sigma className="h-3.5 w-3.5 text-indigo-600" />
                      {result.stats.equationCount} CT
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <ImageIcon className="h-3.5 w-3.5 text-sky-600" />
                      {result.stats.imageCount} ảnh
                    </span>
                  </>
                )}

                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-amber-500" />
                  {result.stats.parseTimeMs} ms
                </span>

                <span className="hidden h-4 w-px bg-slate-200 xl:inline-block" />

                {/* Inline 10-Point Part Scoring Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                    <Calculator className="h-3.5 w-3.5 text-azota-600" />
                    Chia điểm (10đ):
                  </span>
                  {(
                    [
                      { part: 1 as const, label: 'TN', pill: 'text-blue-700' },
                      { part: 2 as const, label: 'Đ/S', pill: 'text-purple-700' },
                      { part: 3 as const, label: 'TLN', pill: 'text-emerald-700' },
                    ]
                  ).map(({ part, label, pill }) => {
                    const count = result.stats.byPart[part];
                    if (count === 0) return null;
                    const perQ = getPointsPerQuestion(part, examConfig.partScores, result.stats.byPart);
                    return (
                      <label
                        key={part}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5"
                      >
                        <span className={`font-bold ${pill}`}>{label}:</span>
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={10}
                          value={examConfig.partScores[part]}
                          onChange={(e) => updatePartScoreInline(part, e.target.value)}
                          className="w-12 rounded border border-slate-200 bg-white px-1 py-0.5 text-right text-xs font-extrabold text-slate-900 outline-none focus:border-azota-500"
                        />
                        <span className="text-[10px] text-slate-500">đ ({formatScore(perQ)}/c)</span>
                      </label>
                    );
                  })}

                  {(() => {
                    const total = getTotalScore(examConfig.partScores, result.stats.byPart);
                    const ok = Math.abs(total - 10) < 0.01;
                    return (
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${
                            ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          Tổng: {formatScore(total)}/10đ
                        </span>
                        {!ok && (
                          <button
                            type="button"
                            onClick={() =>
                              setExamConfig((prev) => ({
                                ...prev,
                                partScores: rebalancePartScoresToTen(prev.partScores, result.stats.byPart),
                              }))
                            }
                            title="Tự động chia lại về đúng tổng 10 điểm"
                            className="inline-flex items-center gap-1 rounded-md bg-azota-50 px-2 py-0.5 text-[11px] font-bold text-azota-700 hover:bg-azota-100"
                          >
                            <Scale className="h-3 w-3" />
                            Về 10đ
                          </button>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={onlyWarnings}
                    onChange={(e) => setOnlyWarnings(e.target.checked)}
                    className="rounded border-slate-300 text-azota-600"
                  />
                  Cảnh báo ({result.stats.warningCount})
                </label>
                <button
                  type="button"
                  onClick={copyJsonOutput}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedJson ? 'Đã chép!' : 'JSON'}
                </button>
              </div>
            </div>

            {/* Full-Width Resizable Workspace: Azota Editor + Live Preview */}
            <div
              ref={splitContainerRef}
              className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-0"
            >
              {/* Left: Azota-style Syntax-Highlighted Line-Numbered Editor */}
              {viewMode !== 'preview' && (
                <div
                  style={viewMode === 'split' ? { flexBasis: `${editorWidthPct}%` } : undefined}
                  className={viewMode === 'editor' ? 'w-full' : 'w-full min-w-0 lg:shrink-0'}
                >
                  <AzotaExamEditor
                    ref={editorRef}
                    value={editorText}
                    onChange={handleEditorChange}
                    onUploadClick={() => fileInputRef.current?.click()}
                    onSortCanonical={handleSortCanonical}
                    activeLine={activeEditorLine}
                    onCursorLineChange={handleEditorCursorLineChange}
                  />
                </div>
              )}

              {/* Horizontal Resizable Splitter Handle */}
              {viewMode === 'split' && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Kéo để thay đổi bề ngang khung chỉnh sửa"
                  title="Kéo trái/phải để thay đổi bề ngang • Nhấp đúp để đặt lại 50/50"
                  onPointerDown={() => setIsResizing(true)}
                  onDoubleClick={() => setEditorWidthPct(50)}
                  className={`group hidden w-3.5 shrink-0 cursor-col-resize select-none items-center justify-center self-stretch lg:flex ${isResizing ? 'bg-azota-100/70' : 'hover:bg-slate-200/60'
                    }`}
                >
                  <div
                    className={`flex h-12 w-2.5 items-center justify-center rounded-full border transition ${isResizing
                      ? 'border-azota-500 bg-azota-600 text-white shadow'
                      : 'border-slate-300 bg-white text-slate-400 group-hover:border-azota-400 group-hover:text-azota-600'
                      }`}
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </div>
                </div>
              )}

              {/* Right: Full-Height Live Rendered Preview */}
              {viewMode !== 'editor' && (
                <div
                  className={`flex h-[calc(100vh-146px)] min-h-[560px] min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${viewMode === 'preview' ? 'w-full' : 'w-full lg:flex-1'
                    }`}
                >
                  {/* Sticky Compact Preview Top Bar + Scalable Question Navigator */}
                  <div className="shrink-0 space-y-2 border-b border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${result.sourceType === 'pdf'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-blue-100 text-blue-700'
                            }`}
                        >
                          {result.sourceType === 'pdf' ? 'PDF' : 'DOCX'}
                        </span>
                        <div className="group relative flex min-w-0 flex-1 items-center">
                          <input
                            type="text"
                            value={result.title}
                            onChange={(e) => handleTitleChange(e.target.value)}
                            placeholder="Nhập tiêu đề bài thi..."
                            title="Nhấp để chỉnh sửa tiêu đề bài thi"
                            className="w-full min-w-0 rounded-md border border-transparent bg-transparent py-0.5 pl-1.5 pr-6 text-xs font-extrabold text-slate-900 outline-none transition hover:border-slate-300 hover:bg-white focus:border-azota-500 focus:bg-white sm:text-sm"
                          />
                          <Pencil className="pointer-events-none absolute right-1.5 h-3 w-3 text-slate-400 opacity-70 transition group-hover:text-azota-600" />
                        </div>
                      </div>
                      <span className="max-w-[200px] shrink-0 truncate text-[11px] text-slate-500" title={result.fileName}>
                        {result.fileName}
                      </span>
                    </div>

                    {/* Part Filter Tabs + Quick Jump + Expand/Collapse */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                        {(
                          [
                            { id: 'all', label: `Tất cả (${result.stats.totalQuestions})` },
                            { id: 1, label: `P1 (${result.stats.byPart[1]})` },
                            { id: 2, label: `P2 (${result.stats.byPart[2]})` },
                            { id: 3, label: `P3 (${result.stats.byPart[3]})` },
                            ...(result.stats.warningCount > 0
                              ? [{ id: 'warnings' as const, label: `Cảnh báo (${result.stats.warningCount})` }]
                              : []),
                          ] as Array<{ id: 'all' | 1 | 2 | 3 | 'warnings'; label: string }>
                        ).map((tab) => (
                          <button
                            key={String(tab.id)}
                            type="button"
                            onClick={() => setNavFilter(tab.id)}
                            className={`rounded-md px-2 py-0.5 font-bold transition ${navFilter === tab.id
                              ? tab.id === 'warnings'
                                ? 'bg-amber-600 text-white'
                                : 'bg-azota-600 text-white'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                              }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <form onSubmit={handleQuickJump} className="relative">
                          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={jumpQuery}
                            onChange={(e) => setJumpQuery(e.target.value)}
                            placeholder="Nhảy câu (VD: 45, P2.C8)"
                            className="w-36 rounded-md border border-slate-200 bg-white py-0.5 pl-6 pr-2 text-[11px] outline-none focus:border-azota-500"
                          />
                        </form>
                        {displayedQuestions.length > 18 && (
                          <button
                            type="button"
                            onClick={() => setNavExpanded((v) => !v)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            {navExpanded ? (
                              <>
                                <ChevronUp className="h-3 w-3" />
                                Thu gọn
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3 w-3" />
                                Mở rộng ({displayedQuestions.length})
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Scrollable Square Question Tiles (padded so active ring is never clipped!) */}
                    <div
                      className={`flex flex-wrap gap-1.5 overflow-y-auto p-1.5 transition-all ${
                        navExpanded ? 'max-h-[252px]' : 'max-h-[112px]'
                      }`}
                    >
                      {displayedQuestions.map((q) => {
                        const hasWarn = q.warnings.length > 0;
                        const isActive = activeQuestionId === q.id;
                        const shortAns =
                          q.type === 'mcq'
                            ? String(q.correctAnswer || '?')
                            : q.type === 'true_false'
                              ? ['a', 'b', 'c', 'd']
                                  .map((k) => {
                                    const v = (q.correctAnswer as Record<string, boolean>)?.[k];
                                    return v === true ? 'Đ' : v === false ? 'S' : '?';
                                  })
                                  .join('')
                              : String(q.correctAnswer || '?');

                        return (
                          <button
                            key={q.id}
                            type="button"
                            title={`Phần ${q.part} • Câu ${q.partIndex ?? q.id} (${shortAns})`}
                            onClick={() => {
                              scrollPreviewToQuestion(q.id);
                              focusQuestionInEditor(q);
                            }}
                            className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg border text-center transition ${
                              isActive ? 'ring-2 ring-azota-600 ring-offset-1 ' : ''
                            }${
                              hasWarn
                                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : q.part === 1
                                  ? 'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100'
                                  : q.part === 2
                                    ? 'border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            <span className="text-[11px] font-extrabold leading-tight">
                              {q.partIndex ?? q.id}
                            </span>
                            <span className="mt-0.5 max-w-[38px] truncate text-[9px] font-bold opacity-80">
                              {shortAns}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Scrollable Questions List */}
                  <div ref={previewListRef} className="flex-1 space-y-3 overflow-y-auto bg-[#f8fafc] p-3">
                    {displayedQuestions.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                        {onlyWarnings
                          ? 'Tuyệt vời! Không có câu hỏi nào có cảnh báo.'
                          : 'Chưa có câu hỏi nào. Hãy tải file .docx hoặc nhập nội dung ở khung bên trái.'}
                      </div>
                    ) : (
                      displayedQuestions.map((q) => {
                        const isActive = activeQuestionId === q.id;
                        return (
                          <div
                            key={q.id}
                            id={`parsed-q-${q.id}`}
                            onClick={() => focusQuestionInEditor(q)}
                            className={`cursor-pointer rounded-xl border bg-white p-4 shadow-sm transition ${isActive
                              ? 'border-azota-400 ring-2 ring-azota-500/25'
                              : q.warnings.length > 0
                                ? 'border-amber-300 hover:border-amber-400'
                                : 'border-slate-200 hover:border-slate-300'
                              }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="inline-flex h-6 items-center rounded-lg bg-azota-600 px-2.5 text-xs font-extrabold text-white">
                                  Câu {q.partIndex ?? q.id}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${q.part === 1
                                    ? 'bg-blue-50 text-blue-700'
                                    : q.part === 2
                                      ? 'bg-purple-50 text-purple-700'
                                      : 'bg-emerald-50 text-emerald-700'
                                    }`}
                                >
                                  {PART_LABEL[q.part]}
                                </span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                  {formatScore(
                                    getPointsPerQuestion(q.part, examConfig.partScores, result.stats.byPart)
                                  )}{' '}
                                  đ
                                </span>
                              </div>
                              {q.warnings.length === 0 ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Hợp lệ
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  {q.warnings.length} cảnh báo
                                </span>
                              )}
                            </div>

                            {q.warnings.length > 0 && (
                              <div className="mt-2.5 space-y-1 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
                                {q.warnings.map((w, i) => (
                                  <p key={i}>• {w}</p>
                                ))}
                              </div>
                            )}

                            <div className="mt-2.5 text-sm leading-relaxed text-slate-800">
                              <RichMathText text={q.prompt} images={result.images} />
                            </div>

                            {/* MCQ Options */}
                            {q.type === 'mcq' && q.options && (
                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {q.options.map((opt) => {
                                  const isCorrect = q.correctAnswer === opt.key;
                                  return (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        updateMcqAnswer(q.id, opt.key);
                                      }}
                                      className={`flex items-start gap-2 rounded-xl border p-2.5 text-left text-sm transition ${isCorrect
                                        ? 'border-emerald-500 bg-emerald-50/70 font-semibold text-emerald-900'
                                        : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-azota-300'
                                        }`}
                                    >
                                      <span
                                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${isCorrect
                                          ? 'bg-emerald-600 text-white'
                                          : 'border border-slate-300 bg-white text-slate-600'
                                          }`}
                                      >
                                        {opt.key}
                                      </span>
                                      <span className="flex-1 pt-0.5">
                                        <RichMathText text={opt.content} images={result.images} />
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* True/False Statements */}
                            {q.type === 'true_false' && q.statements && (
                              <div className="mt-3 space-y-2">
                                {q.statements.map((st) => {
                                  const ansMap = (typeof q.correctAnswer === 'object' && q.correctAnswer
                                    ? q.correctAnswer
                                    : {}) as Record<string, boolean>;
                                  const val = ansMap[st.key];
                                  return (
                                    <div
                                      key={st.key}
                                      className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 sm:flex-row sm:items-center"
                                    >
                                      <div className="text-sm text-slate-800">
                                        <span className="mr-1.5 font-bold text-purple-700">{st.key})</span>
                                        <RichMathText text={st.content} images={result.images} />
                                      </div>
                                      <div className="flex shrink-0 items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            updateTfAnswer(q.id, st.key, true);
                                          }}
                                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${val === true
                                            ? 'bg-emerald-600 text-white'
                                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                          Đúng
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            updateTfAnswer(q.id, st.key, false);
                                          }}
                                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${val === false
                                            ? 'bg-rose-600 text-white'
                                            : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                          Sai
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Short Answer */}
                            {q.type === 'short_answer' && (
                              <div className="mt-3 flex items-center gap-3">
                                <label className="text-xs font-bold text-slate-600">Đáp án đúng:</label>
                                <input
                                  type="text"
                                  value={typeof q.correctAnswer === 'string' ? q.correctAnswer : ''}
                                  onFocus={() => focusQuestionInEditor(q)}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => updateShortAnswer(q.id, e.target.value)}
                                  placeholder="Nhập đáp án (VD: 8 hoặc 0.67)"
                                  className="w-48 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-emerald-800 outline-none focus:border-azota-500"
                                />
                              </div>
                            )}

                            {/* Explanation */}
                            {q.explanation && (
                              <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/50 p-2.5 text-xs leading-relaxed text-slate-700">
                                <span className="font-bold text-azota-700">Lời giải: </span>
                                <RichMathText text={q.explanation} images={result.images} />
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Compact Visual Answer-Change Toast (Top-right below Navbar) */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="animate-card-fade fixed right-5 top-16 z-50 flex items-center gap-2 rounded-xl border border-emerald-200 bg-white/95 px-3.5 py-2 text-xs shadow-lg backdrop-blur"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${toast.part === 1
              ? 'bg-blue-100 text-blue-700'
              : toast.part === 2
                ? 'bg-purple-100 text-purple-700'
                : 'bg-emerald-100 text-emerald-700'
              }`}
          >
            P{toast.part}
          </span>
          <span className="font-semibold text-slate-700">{toast.questionLabel}</span>
          <span className="text-slate-400">→</span>
          <span className="rounded-md bg-emerald-600 px-2 py-0.5 font-extrabold text-white">
            {toast.answerLabel}
          </span>
        </div>
      )}
    </div>
  );
};
