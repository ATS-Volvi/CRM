import { useState, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PhoneCall, Plus, Trash2, Save, RotateCcw, CheckCircle2, X,
  ArrowUp, ArrowDown, ShieldAlert, Sparkles
} from "lucide-react";
import { MasterDataNav } from "../../components/MasterDataNav";
import { useAuth } from "../../context/AuthContext";
import { apiClient } from "../../lib/apiClient";
import {
  DiscoveryDivision,
  DiscoveryQuestion,
  DEFAULT_DISCOVERY_DIVISIONS,
  DISCOVERY_SETTING_KEY,
  useDiscoveryPlaybooks
} from "../../utils/discoveryPlaybooks";

const EDIT_ROLES = ["admin", "director", "sales_director", "sales_manager", "manager"];

export default function DiscoveryQuestions() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const role: string = (user as any)?.role ?? "sales_rep";
  const canEdit = EDIT_ROLES.includes(role);

  const { data: fetchedDivisions, isLoading } = useDiscoveryPlaybooks();

  const [divisions, setDivisions] = useState<DiscoveryDivision[]>(DEFAULT_DISCOVERY_DIVISIONS);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>(DEFAULT_DISCOVERY_DIVISIONS[0].id);
  const [hasChanges, setHasChanges] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newOptionDrafts, setNewOptionDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (fetchedDivisions && fetchedDivisions.length > 0) {
      setDivisions(fetchedDivisions);
      if (!fetchedDivisions.some((d) => d.id === selectedDivisionId)) {
        setSelectedDivisionId(fetchedDivisions[0].id);
      }
      setHasChanges(false);
    }
  }, [fetchedDivisions]);

  const saveMutation = useMutation({
    mutationFn: async (payload: DiscoveryDivision[]) => {
      const res = await apiClient.put(`/api/v1/workspace/settings/${DISCOVERY_SETTING_KEY}`, {
        value: JSON.stringify(payload),
        description: "5-Min Discovery Call service divisions, questions, and selectable options"
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["discoveryPlaybooks"] });
      setHasChanges(false);
      setErrorMsg(null);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    },
    onError: (err: any) => {
      setErrorMsg(err?.response?.data?.error || err?.message || "Failed to save discovery questions.");
    }
  });

  const selectedDivision = divisions.find((d) => d.id === selectedDivisionId) ?? divisions[0];

  const updateDivisions = (updater: (prev: DiscoveryDivision[]) => DiscoveryDivision[]) => {
    setDivisions((prev) => updater(prev));
    setHasChanges(true);
    setSavedNotice(false);
  };

  const handleAddDivision = () => {
    const id = `custom_div_${Date.now()}`;
    const newDiv: DiscoveryDivision = {
      id,
      name: "New Service Division",
      hint: "Confirm key technical parameters & mobilization requirements.",
      questions: [
        {
          id: `q_${Date.now()}`,
          title: "Primary Scope & Site Requirements",
          tag: "Technical Scope",
          prompt: "What are the main technical requirements for this enquiry?",
          options: ["Standard Mobilization", "Urgent / Emergency Callout"]
        }
      ]
    };
    updateDivisions((prev) => [...prev, newDiv]);
    setSelectedDivisionId(id);
  };

  const handleDeleteDivision = (id: string) => {
    if (divisions.length <= 1) return;
    if (!window.confirm("Delete this service division and all its discovery questions?")) return;
    const next = divisions.filter((d) => d.id !== id);
    updateDivisions(() => next);
    if (selectedDivisionId === id && next.length > 0) {
      setSelectedDivisionId(next[0].id);
    }
  };

  const handleDivisionFieldChange = (field: "name" | "hint", value: string) => {
    if (!selectedDivision) return;
    updateDivisions((prev) =>
      prev.map((d) => (d.id === selectedDivision.id ? { ...d, [field]: value } : d))
    );
  };

  const handleAddQuestion = () => {
    if (!selectedDivision) return;
    const newQ: DiscoveryQuestion = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: "New Discovery Question",
      tag: "Key Spec",
      prompt: "Enter the exact question sales reps should ask on the 5-min call...",
      options: ["Option 1", "Option 2"]
    };
    updateDivisions((prev) =>
      prev.map((d) =>
        d.id === selectedDivision.id ? { ...d, questions: [...d.questions, newQ] } : d
      )
    );
  };

  const handleUpdateQuestion = (
    questionId: string,
    field: "title" | "tag" | "prompt",
    value: string
  ) => {
    if (!selectedDivision) return;
    updateDivisions((prev) =>
      prev.map((d) =>
        d.id === selectedDivision.id
          ? {
              ...d,
              questions: d.questions.map((q) =>
                q.id === questionId ? { ...q, [field]: value } : q
              )
            }
          : d
      )
    );
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (!selectedDivision) return;
    updateDivisions((prev) =>
      prev.map((d) =>
        d.id === selectedDivision.id
          ? { ...d, questions: d.questions.filter((q) => q.id !== questionId) }
          : d
      )
    );
  };

  const handleMoveQuestion = (index: number, direction: -1 | 1) => {
    if (!selectedDivision) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= selectedDivision.questions.length) return;
    updateDivisions((prev) =>
      prev.map((d) => {
        if (d.id !== selectedDivision.id) return d;
        const copy = [...d.questions];
        const [moved] = copy.splice(index, 1);
        copy.splice(targetIndex, 0, moved);
        return { ...d, questions: copy };
      })
    );
  };

  const handleAddOption = (questionId: string) => {
    if (!selectedDivision) return;
    const draft = (newOptionDrafts[questionId] || "").trim();
    if (!draft) return;
    updateDivisions((prev) =>
      prev.map((d) =>
        d.id === selectedDivision.id
          ? {
              ...d,
              questions: d.questions.map((q) =>
                q.id === questionId && !q.options.includes(draft)
                  ? { ...q, options: [...q.options, draft] }
                  : q
              )
            }
          : d
      )
    );
    setNewOptionDrafts((prev) => ({ ...prev, [questionId]: "" }));
  };

  const handleRemoveOption = (questionId: string, optionToRemove: string) => {
    if (!selectedDivision) return;
    updateDivisions((prev) =>
      prev.map((d) =>
        d.id === selectedDivision.id
          ? {
              ...d,
              questions: d.questions.map((q) =>
                q.id === questionId
                  ? { ...q, options: q.options.filter((opt) => opt !== optionToRemove) }
                  : q
              )
            }
          : d
      )
    );
  };

  const handleResetDefaults = () => {
    if (!window.confirm("Reset all Service Divisions and 5-Min Call Questions back to factory defaults?")) return;
    setDivisions(DEFAULT_DISCOVERY_DIVISIONS);
    setSelectedDivisionId(DEFAULT_DISCOVERY_DIVISIONS[0].id);
    setHasChanges(true);
  };

  return (
    <div className="w-full px-6 md:px-8 py-6 min-h-screen bg-[var(--crm-bg-page,#FFFFFF)]">
      <MasterDataNav />

      <div className="w-full max-w-[1400px] space-y-5">
        {/* Page Header + Save Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2B5BA8]/10 text-[#2B5BA8] flex items-center justify-center shrink-0">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-black text-slate-900 flex items-center gap-2">
                5-Min Discovery Call Questions &amp; Options
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Live Sync to Lead Playbook Hub
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure the exact questions and clickable answer options sales reps see during the 5-Min Discovery Call for each Service Division.
              </p>
            </div>
          </div>

          {canEdit ? (
            <div className="flex items-center gap-2 self-end sm:self-center">
              {savedNotice && (
                <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 mr-1">
                  <CheckCircle2 className="w-4 h-4" /> Saved!
                </span>
              )}
              <button
                type="button"
                onClick={handleResetDefaults}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold transition-all cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Defaults
              </button>
              <button
                type="button"
                onClick={() => saveMutation.mutate(divisions)}
                disabled={saveMutation.isPending || !hasChanges}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition-all shadow-xs cursor-pointer ${
                  hasChanges
                    ? "bg-[#2B5BA8] hover:bg-[#234b8c] text-white"
                    : "bg-slate-200 text-slate-500 cursor-not-allowed"
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                {saveMutation.isPending ? "Saving..." : "Save Changes"}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              Read-only (Admin / Manager only)
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {errorMsg}
          </div>
        )}

        {isLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
            Loading discovery playbooks...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Service Divisions */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Service Divisions ({divisions.length})
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleAddDivision}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2B5BA8]/10 hover:bg-[#2B5BA8]/20 text-[#2B5BA8] text-[11px] font-bold transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Division
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {divisions.map((div) => {
                  const isActive = div.id === selectedDivision?.id;
                  return (
                    <div
                      key={div.id}
                      onClick={() => setSelectedDivisionId(div.id)}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                        isActive
                          ? "bg-[#2B5BA8] text-white border-[#2B5BA8] shadow-xs"
                          : "bg-slate-50/70 hover:bg-slate-100 text-slate-800 border-slate-200/80"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-snug truncate">{div.name}</p>
                        <p
                          className={`text-[10px] mt-1 font-medium ${
                            isActive ? "text-white/80" : "text-slate-500"
                          }`}
                        >
                          {div.questions.length} question{div.questions.length === 1 ? "" : "s"} ·{" "}
                          {div.questions.reduce((acc, q) => acc + q.options.length, 0)} options
                        </p>
                      </div>
                      {canEdit && divisions.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteDivision(div.id);
                          }}
                          title="Delete division"
                          className={`p-1 rounded-lg transition-colors shrink-0 ${
                            isActive
                              ? "text-white/70 hover:text-white hover:bg-white/15"
                              : "text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Questions & Options Editor */}
            {selectedDivision && (
              <div className="lg:col-span-8 space-y-4">
                {/* Selected Division Details */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        Service Division Name (Shown in 5-Min Call Dropdown)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={selectedDivision.name}
                        onChange={(e) => handleDivisionFieldChange("name", e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-900 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#2B5BA8]/20 focus:border-[#2B5BA8] disabled:opacity-70"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                        Quick Rep Guidance Hint (Shown below dropdown)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={selectedDivision.hint}
                        onChange={(e) => handleDivisionFieldChange("hint", e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#2B5BA8]/20 focus:border-[#2B5BA8] disabled:opacity-70"
                      />
                    </div>
                  </div>
                </div>

                {/* Questions List */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#2B5BA8]" />
                      Discovery Questions ({selectedDivision.questions.length})
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={handleAddQuestion}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Question
                      </button>
                    )}
                  </div>

                  {selectedDivision.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-[#2B5BA8]/10 text-[#2B5BA8] text-xs font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={q.title}
                            onChange={(e) => handleUpdateQuestion(q.id, "title", e.target.value)}
                            placeholder="Question title..."
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-900 bg-slate-50/50 focus:bg-white focus:outline-hidden focus:border-[#2B5BA8] disabled:opacity-70"
                          />
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={q.tag || ""}
                            onChange={(e) => handleUpdateQuestion(q.id, "tag", e.target.value)}
                            placeholder="Short tag (e.g. Vehicle Selection)"
                            className="w-44 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-amber-700 bg-amber-50/40 focus:bg-white focus:outline-hidden focus:border-amber-400 disabled:opacity-70"
                          />
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveQuestion(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              title="Move up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveQuestion(idx, 1)}
                              disabled={idx === selectedDivision.questions.length - 1}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              title="Move down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(q.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Delete question"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Question Prompt */}
                      <div>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={q.prompt || ""}
                          onChange={(e) => handleUpdateQuestion(q.id, "prompt", e.target.value)}
                          placeholder="Exact question script for the sales rep to ask on the call..."
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200/80 text-xs text-slate-600 italic bg-slate-50/40 focus:bg-white focus:outline-hidden focus:border-[#2B5BA8] disabled:opacity-70"
                        />
                      </div>

                      {/* Selectable Option Chips */}
                      <div className="space-y-2 pt-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                          Clickable Options ({q.options.length})
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {q.options.map((opt) => (
                            <span
                              key={opt}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold"
                            >
                              <span>{opt}</span>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOption(q.id, opt)}
                                  className="text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                                  title="Remove option"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={newOptionDrafts[q.id] || ""}
                              onChange={(e) =>
                                setNewOptionDrafts((prev) => ({
                                  ...prev,
                                  [q.id]: e.target.value
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddOption(q.id);
                                }
                              }}
                              placeholder="Type a new option and press Enter..."
                              className="flex-1 px-3 py-1.5 rounded-xl border border-dashed border-slate-300 text-xs text-slate-800 bg-white focus:outline-hidden focus:border-[#2B5BA8]"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddOption(q.id)}
                              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Option
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
