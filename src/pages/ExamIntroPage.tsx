import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calculator,
  Clock,
  FileCheck2,
  Loader2,
  Play,
  ShieldAlert,
  Shuffle,
} from 'lucide-react';
import { AzotaLogo } from '../components/AzotaLogo';
import { useAuth } from '../context/AuthContext';
import { SavedExamRecord, fetchExamById } from '../utils/examStorage';

export const ExamIntroPage: React.FC = () => {
  const { examId } = useParams<{ examId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [exam, setExam] = useState<SavedExamRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [studentName, setStudentName] = useState(user?.fullName || '');
  const [studentClass, setStudentClass] = useState('12A1');
  const [studentCode, setStudentCode] = useState('');
  const [nameError, setNameError] = useState(false);

  useEffect(() => {
    if (user?.fullName && !studentName) {
      setStudentName(user.fullName);
    }
  }, [user, studentName]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetchExamById(examId)
      .then((found) => {
        if (cancelled) return;
        if (!found) {
          setNotFound(true);
        } else {
          setExam(found);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [examId]);

  const backPath = user?.role === 'student' ? '/student' : '/dashboard';

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f3f6fa] text-slate-600">
        <div className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-azota-600" />
          Đang tải thông tin phòng thi...
        </div>
      </div>
    );
  }

  if (notFound || !exam) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f3f6fa] px-4 text-center">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-extrabold text-slate-900">Không tìm thấy đề thi</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Mã ID <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold">{examId}</code> không
            tồn tại hoặc đã bị xóa.
          </p>
          <Link
            to={backPath}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-azota-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-azota-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Link>
        </div>
      </div>
    );
  }

  function handleStartExam(e: React.FormEvent) {
    e.preventDefault();
    if (!studentName.trim()) {
      setNameError(true);
      return;
    }
    navigate(`/exam/${exam!.id}`, {
      state: {
        studentName: studentName.trim(),
        studentClass: studentClass.trim(),
        studentCode: studentCode.trim(),
      },
    });
  }

  return (
    <div className="min-h-screen bg-[#f3f6fa] text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link to="/">
            <AzotaLogo size="sm" />
          </Link>
          <Link
            to={backPath}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-azota-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Top Blue Accent Banner */}
          <div className="bg-gradient-to-r from-azota-700 via-azota-600 to-blue-500 px-6 py-7 text-white sm:px-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 font-mono text-xs font-bold">
                ID: {exam.id}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                <FileCheck2 className="h-3.5 w-3.5" />
                {exam.grade} • {exam.subject}
              </span>
              {exam.purpose && (
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{exam.purpose}</span>
              )}
            </div>
            <h1 className="mt-3 break-words text-2xl font-extrabold leading-snug sm:text-3xl">{exam.title}</h1>
            {exam.description && <p className="mt-2 text-sm text-blue-100">{exam.description}</p>}
          </div>

          <div className="p-6 sm:p-8">
            {/* Exam Config Summary Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <Clock className="h-4 w-4 text-azota-600" />
                <p className="mt-2 text-xs text-slate-500">Thời gian làm bài</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">{exam.durationMinutes} phút</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <BookOpen className="h-4 w-4 text-azota-600" />
                <p className="mt-2 text-xs text-slate-500">Số lượng câu hỏi</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">{exam.totalQuestions} câu</p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <FileCheck2 className="h-4 w-4 text-azota-600" />
                <p className="mt-2 text-xs text-slate-500">Số lần làm bài</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {exam.attemptsAllowed === 0 ? 'Không giới hạn' : `${exam.attemptsAllowed} lần`}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <Shuffle className="h-4 w-4 text-azota-600" />
                <p className="mt-2 text-xs text-slate-500">Chế độ trộn đề</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {exam.shuffleQuestions && exam.shuffleOptions
                    ? 'Đảo câu & ĐA'
                    : exam.shuffleQuestions
                      ? 'Đảo câu hỏi'
                      : exam.shuffleOptions
                        ? 'Đảo đáp án'
                        : 'Giữ nguyên'}
                </p>
              </div>
            </div>

            {/* 10-Point Scoring Structure */}
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-2.5 text-xs text-slate-700">
              <Calculator className="h-4 w-4 shrink-0 text-azota-600" />
              <span className="font-bold">Thang điểm 10:</span>
              {exam.byPart[1] > 0 && (
                <span className="rounded bg-white px-2 py-0.5 font-semibold text-blue-700">
                  Phần I ({exam.byPart[1]} câu): {exam.partScores[1]}đ
                </span>
              )}
              {exam.byPart[2] > 0 && (
                <span className="rounded bg-white px-2 py-0.5 font-semibold text-purple-700">
                  Phần II ({exam.byPart[2]} câu): {exam.partScores[2]}đ
                </span>
              )}
              {exam.byPart[3] > 0 && (
                <span className="rounded bg-white px-2 py-0.5 font-semibold text-emerald-700">
                  Phần III ({exam.byPart[3]} câu): {exam.partScores[3]}đ
                </span>
              )}
            </div>

            {/* Student Identification Form */}
            <form className="mt-6 space-y-4" onSubmit={handleStartExam}>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">Thông tin thí sinh</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Họ và tên <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => {
                      setStudentName(e.target.value);
                      if (nameError) setNameError(false);
                    }}
                    placeholder="Nhập họ và tên đầy đủ"
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition ${
                      nameError
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-200 focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15'
                    }`}
                  />
                  {nameError && <p className="mt-1 text-xs font-medium text-rose-600">Vui lòng nhập họ và tên</p>}
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Lớp</label>
                  <input
                    type="text"
                    value={studentClass}
                    onChange={(e) => setStudentClass(e.target.value)}
                    placeholder="Ví dụ: 12A1"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">Số báo danh</label>
                  <input
                    type="text"
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value)}
                    placeholder="Không bắt buộc"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none transition focus:border-azota-500 focus:ring-2 focus:ring-azota-500/15"
                  />
                </div>
              </div>

              {/* Anti-cheat Notice */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900">
                <div className="flex items-center gap-2 font-bold text-amber-800">
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                  Lưu ý quy chế phòng thi trực tuyến
                </div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-800/90">
                  <li>
                    Đồng hồ đếm ngược <strong>{exam.durationMinutes} phút</strong> bắt đầu chạy ngay khi nhấn{' '}
                    <strong>Bắt đầu làm bài</strong>.
                  </li>
                  <li>Khi hết giờ, bài thi sẽ được hệ thống tự động chấm điểm và lưu kết quả vào hệ thống.</li>
                </ul>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs text-slate-500">
                  Điểm số & bài làm được lưu tự động vào cơ sở dữ liệu.
                </span>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-azota-600 px-7 py-3 text-sm font-bold text-white shadow-md shadow-azota-600/20 transition hover:bg-azota-700"
                >
                  <Play className="h-4 w-4 fill-white" />
                  Bắt đầu làm bài
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};
