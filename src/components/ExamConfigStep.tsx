import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Clock,
  Scale,
  Shuffle,
} from 'lucide-react';
import {
  ExamGeneralConfig,
  GRADE_OPTIONS,
  PURPOSE_OPTIONS,
  PartScoreConfig,
  SUBJECT_OPTIONS,
  formatScore,
  getPointsPerQuestion,
  getTotalScore,
  rebalancePartScoresToTen,
  round2,
} from '../utils/examStorage';

interface ExamConfigStepProps {
  examId: string;
  config: ExamGeneralConfig;
  onChange: (next: ExamGeneralConfig) => void;
  byPart: { 1: number; 2: number; 3: number };
  onBackToEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
}

const DURATION_PRESETS = [15, 45, 50, 60, 90];

export const ExamConfigStep: React.FC<ExamConfigStepProps> = ({
  examId,
  config,
  onChange,
  byPart,
  onBackToEdit,
  onCancel,
  onSave,
}) => {
  const [touchedSubmit, setTouchedSubmit] = useState(false);

  const totalScore = getTotalScore(config.partScores, byPart);
  const isTenScaleValid = Math.abs(totalScore - 10) < 0.01;
  const purposeMissing = !config.purpose.trim();
  const titleMissing = !config.title.trim();
  const durationInvalid = !Number.isFinite(config.durationMinutes) || config.durationMinutes < 1;

  function updateField<K extends keyof ExamGeneralConfig>(key: K, val: ExamGeneralConfig[K]) {
    onChange({ ...config, [key]: val });
  }

  function updatePartScore(part: 1 | 2 | 3, raw: string) {
    const parsed = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const nextScores: PartScoreConfig = {
      ...config.partScores,
      [part]: round2(Math.min(10, parsed)),
    };
    updateField('partScores', nextScores);
  }

  function handleSaveClick(e: React.FormEvent) {
    e.preventDefault();
    setTouchedSubmit(true);
    if (titleMissing || purposeMissing || durationInvalid || !isTenScaleValid) {
      return;
    }
    onSave();
  }

  const partRows: Array<{ part: 1 | 2 | 3; name: string; badgeClass: string }> = [
    { part: 1, name: 'Phần I • Trắc nghiệm nhiều phương án', badgeClass: 'bg-blue-50 text-blue-700' },
    { part: 2, name: 'Phần II • Trắc nghiệm Đúng / Sai', badgeClass: 'bg-purple-50 text-purple-700' },
    { part: 3, name: 'Phần III • Trắc nghiệm Trả lời ngắn', badgeClass: 'bg-emerald-50 text-emerald-700' },
  ];

  return (
    <form onSubmit={handleSaveClick} className="mx-auto max-w-5xl space-y-5 py-2">
      {/* Top breadcrumb back to editor */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToEdit}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại chỉnh sửa đề
        </button>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-mono font-bold text-slate-700">
            ID: {examId}
          </span>
          <span className="font-semibold text-slate-500">Bước 2 / 2 • Cấu hình & xuất bản</span>
        </div>
      </div>

      {/* SECTION 1: CẤU HÌNH CHUNG (Matches Azota screenshot layout) */}
      <section>
        <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
          CẤU HÌNH CHUNG
        </h2>
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {/* Tên */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Tên</label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => updateField('title', e.target.value)}
              placeholder="Nhập tên đề thi..."
              className={`w-full rounded-lg border px-3.5 py-2.5 text-sm text-slate-800 outline-none transition ${
                touchedSubmit && titleMissing
                  ? 'border-rose-400 focus:border-rose-500'
                  : 'border-slate-200 focus:border-azota-500'
              }`}
            />
            {touchedSubmit && titleMissing && (
              <p className="mt-1 text-xs font-medium text-rose-600">Vui lòng nhập tên đề thi</p>
            )}
          </div>

          {/* Khối học & Môn học */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Khối học</label>
              <select
                value={config.grade}
                onChange={(e) => updateField('grade', e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-azota-500"
              >
                {GRADE_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Môn học</label>
              <select
                value={config.subject}
                onChange={(e) => updateField('subject', e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-azota-500"
              >
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Mục đích tạo đề */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Mục đích tạo đề</label>
            <select
              value={config.purpose}
              onChange={(e) => updateField('purpose', e.target.value)}
              className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm outline-none transition ${
                touchedSubmit && purposeMissing
                  ? 'border-rose-400 text-slate-700 focus:border-rose-500'
                  : 'border-slate-200 text-slate-800 focus:border-azota-500'
              }`}
            >
              <option value="">---Chọn mục đích---</option>
              {PURPOSE_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            {touchedSubmit && purposeMissing && (
              <p className="mt-1 text-xs font-medium text-rose-600">Vui lòng chọn mục đích tạo đề</p>
            )}
          </div>

          {/* Mô tả */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700">Mô tả</label>
            <textarea
              rows={4}
              value={config.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Nhập mô tả ..."
              className="w-full resize-y rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-azota-500"
            />
          </div>
        </div>
      </section>

      {/* SECTION 2: THỜI GIAN LÀM BÀI & ĐẢO CÂU HỎI / ĐÁP ÁN */}
      <section>
        <h2 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
          CẤU HÌNH LÀM BÀI & ĐẢO ĐỀ
        </h2>
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid gap-5 sm:grid-cols-2">
            {/* Thời gian làm bài */}
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Clock className="h-3.5 w-3.5 text-azota-600" />
                Thời gian làm bài (phút)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={config.durationMinutes}
                  onChange={(e) => updateField('durationMinutes', Math.max(0, Number(e.target.value) || 0))}
                  className={`w-28 rounded-lg border px-3 py-2 text-sm font-bold text-slate-900 outline-none ${
                    touchedSubmit && durationInvalid
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-200 focus:border-azota-500'
                  }`}
                />
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateField('durationMinutes', m)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        config.durationMinutes === m
                          ? 'bg-azota-600 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {m}p
                    </button>
                  ))}
                </div>
              </div>
              {touchedSubmit && durationInvalid && (
                <p className="mt-1 text-xs font-medium text-rose-600">Thời gian làm bài phải lớn hơn 0 phút</p>
              )}
            </div>

            {/* Số lượt làm bài */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700">Số lượt làm bài tối đa</label>
              <select
                value={config.attemptsAllowed}
                onChange={(e) => updateField('attemptsAllowed', Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-azota-500"
              >
                <option value={1}>1 lần (Thi kiểm tra chính thức)</option>
                <option value={2}>2 lần</option>
                <option value={3}>3 lần</option>
                <option value={0}>Không giới hạn (Luyện tập)</option>
              </select>
            </div>
          </div>

          {/* Đảo câu hỏi & Đảo đáp án */}
          <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 transition hover:border-azota-300">
              <div className="flex items-start gap-2.5">
                <Shuffle className="mt-0.5 h-4 w-4 shrink-0 text-azota-600" />
                <div>
                  <p className="text-sm font-bold text-slate-800">Đảo thứ tự câu hỏi</p>
                  <p className="text-xs text-slate-500">
                    Xáo trộn câu hỏi trong từng phần I, II, III cho mỗi học sinh
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.shuffleQuestions}
                onChange={(e) => updateField('shuffleQuestions', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-azota-600 focus:ring-azota-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 transition hover:border-azota-300">
              <div className="flex items-start gap-2.5">
                <Shuffle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-sm font-bold text-slate-800">Đảo thứ tự đáp án</p>
                  <p className="text-xs text-slate-500">
                    Xáo trộn phương án A, B, C, D (Phần I) và ý a, b, c, d (Phần II)
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.shuffleOptions}
                onChange={(e) => updateField('shuffleOptions', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-azota-600 focus:ring-azota-500"
              />
            </label>
          </div>
        </div>
      </section>

      {/* SECTION 3: CHIA ĐIỂM THANG 10 THEO TỪNG PHẦN */}
      <section>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
            <Calculator className="h-3.5 w-3.5 text-azota-600" />
            PHÂN BỔ ĐIỂM TRÊN THANG 10
          </h2>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                isTenScaleValid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
              }`}
            >
              {isTenScaleValid ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5" />
              )}
              Tổng: {formatScore(totalScore)} / 10 điểm
            </span>
            {!isTenScaleValid && (
              <button
                type="button"
                onClick={() => updateField('partScores', rebalancePartScoresToTen(config.partScores, byPart))}
                className="inline-flex items-center gap-1 rounded-lg bg-azota-50 px-2.5 py-1 text-xs font-bold text-azota-700 hover:bg-azota-100"
              >
                <Scale className="h-3.5 w-3.5" />
                Tự cân bằng về 10đ
              </button>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-100">
            {partRows.map(({ part, name, badgeClass }) => {
              const count = byPart[part];
              const perQ = getPointsPerQuestion(part, config.partScores, byPart);
              return (
                <div
                  key={part}
                  className={`flex flex-col justify-between gap-3 px-6 py-4 sm:flex-row sm:items-center ${
                    count === 0 ? 'bg-slate-50/70 opacity-60' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${badgeClass}`}>{name}</span>
                      <span className="text-xs font-semibold text-slate-500">{count} câu hỏi</span>
                    </div>
                    {count > 0 && part === 2 ? (
                      <p className="text-xs text-slate-500">
                        Mỗi câu <strong>{formatScore(perQ)} đ</strong> • Chấm bậc THPT: 1 ý{' '}
                        <strong>{formatScore(perQ * 0.1)}đ</strong> • 2 ý{' '}
                        <strong>{formatScore(perQ * 0.25)}đ</strong> • 3 ý{' '}
                        <strong>{formatScore(perQ * 0.5)}đ</strong> • 4 ý{' '}
                        <strong>{formatScore(perQ)}đ</strong>
                      </p>
                    ) : count > 0 ? (
                      <p className="text-xs text-slate-500">
                        Tự động chia đều: <strong>{formatScore(perQ)} điểm / câu</strong>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-400">Đề thi không có câu hỏi thuộc phần này</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-slate-600">Điểm phần {part}:</label>
                    <input
                      type="number"
                      step="0.25"
                      min={0}
                      max={10}
                      disabled={count === 0}
                      value={count === 0 ? 0 : config.partScores[part]}
                      onChange={(e) => updatePartScore(part, e.target.value)}
                      className="w-24 rounded-lg border border-slate-200 px-3 py-1.5 text-right text-sm font-extrabold text-slate-900 outline-none focus:border-azota-500 disabled:bg-slate-100"
                    />
                    <span className="text-xs font-semibold text-slate-500">đ</span>
                  </div>
                </div>
              );
            })}
          </div>
          {touchedSubmit && !isTenScaleValid && (
            <div className="border-t border-amber-200 bg-amber-50 px-6 py-2.5 text-xs font-semibold text-amber-800">
              Tổng điểm các phần hiện là {formatScore(totalScore)} điểm. Hãy điều chỉnh hoặc bấm "Tự cân bằng về 10đ"
              để tổng đúng bằng 10 điểm trước khi lưu.
            </div>
          )}
        </div>
      </section>

      {/* Bottom Right Action Buttons (Matches Azota screenshot) */}
      <div className="flex items-center justify-end gap-3 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="min-w-[96px] rounded-xl bg-slate-200/80 px-5 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-300/80"
        >
          Hủy
        </button>
        <button
          type="submit"
          className="min-w-[110px] rounded-xl bg-azota-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-azota-700 disabled:opacity-50"
        >
          Lưu
        </button>
      </div>
    </form>
  );
};
