"use client";

import { useState } from "react";
import { identityConfig } from "../config/identity";

interface TreeData {
  [key: string]: TreeData;
}

interface Hierarchy {
  root: string;
  tree: TreeData;
  depth?: number;
  has_cycle?: boolean;
}

interface ApiResponse {
  user_id: string;
  email_id: string;
  college_roll_number: string;
  hierarchies: Hierarchy[];
  invalid_entries: string[];
  duplicate_edges: string[];
  summary: {
    total_trees: number;
    total_cycles: number;
    largest_tree_root: string;
  };
}

export default function Home() {
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<ApiResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"trees" | "cycles" | "metadata" | "raw">("trees");
  const [copied, setCopied] = useState(false);

  // Quick Templates
  const loadTemplate = (type: "sample" | "cycle" | "complex" | "invalid") => {
    let payload = "";
    if (type === "sample") {
      payload = JSON.stringify(
        {
          data: [
            "A->B", "A->C", "B->D", "C->E", "E->F",
            "X->Y", "Y->Z", "Z->X",
            "P->Q", "Q->R",
            "G->H", "G->H", "G->I",
            "hello", "1->2", "A->"
          ]
        },
        null,
        2
      );
    } else if (type === "cycle") {
      payload = JSON.stringify({ data: ["A->B", "B->C", "C->A"] }, null, 2);
    } else if (type === "complex") {
      payload = JSON.stringify(
        {
          data: [
            "A->C", "B->C", // Multi-parent: A->C wins, B->C discarded
            "M->N", "N->O", "O->M", // Cycle
            "A->B", "B->D", // Tree builds off B->D
            "X->Y", "X->Z", "Y->W" // Another Tree
          ]
        },
        null,
        2
      );
    } else if (type === "invalid") {
      payload = JSON.stringify(
        {
          data: [
            "  A->B  ", // Trimmed to valid A->B
            "A->A", // Self-loop (invalid)
            "A-B", // Wrong separator
            "AB->C", // Multi-character
            "X->", // Missing child
            "1->2" // Non-uppercase
          ]
        },
        null,
        2
      );
    }
    setInputText(payload);
    setError(null);
  };

  const handleClear = () => {
    setInputText("");
    setError(null);
    setResponse(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    // Parse input
    let requestData: { data: string[] } | null = null;
    const trimmedInput = inputText.trim();

    if (!trimmedInput) {
      setError("Please enter a node list.");
      setIsLoading(false);
      return;
    }

    // Try parsing as JSON first
    try {
      if (trimmedInput.startsWith("{") || trimmedInput.startsWith("[")) {
        const parsed = JSON.parse(trimmedInput);
        if (parsed && typeof parsed === "object" && Array.isArray(parsed.data)) {
          requestData = parsed;
        } else if (Array.isArray(parsed)) {
          requestData = { data: parsed };
        } else {
          throw new Error("JSON must have a 'data' array of strings.");
        }
      }
    } catch {
      // Fallback: Parse comma-separated or newline-separated strings
      const items = trimmedInput
        .split(/,|\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      if (items.length > 0) {
        requestData = { data: items };
      } else {
        setError(`Failed to parse input. Please format as a JSON object: { "data": [...] } or comma-separated strings.`);
        setIsLoading(false);
        return;
      }
    }

    if (!requestData || !Array.isArray(requestData.data)) {
      setError(`Format unrecognized. Use a JSON object: { "data": ["A->B", "C->D"] }`);
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch("/bfhl", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestData),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP error! Status: ${res.status}`);
      }

      const json: ApiResponse = await res.json();
      setResponse(json);

      // Auto-set the active tab based on response
      if (json.hierarchies.some(h => !h.has_cycle)) {
        setActiveTab("trees");
      } else if (json.hierarchies.some(h => h.has_cycle)) {
        setActiveTab("cycles");
      } else {
        setActiveTab("metadata");
      }
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : String(err);
      setError(message || "Failed to contact the API. Please ensure the server is running.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyJson = () => {
    if (!response) return;
    navigator.clipboard.writeText(JSON.stringify(response, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="min-h-screen bg-[#090b11] text-slate-100 flex flex-col font-sans antialiased selection:bg-violet-500/30 selection:text-violet-200">
      
      {/* Background glow effects */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-violet-600/10 rounded-full blur-[120px] pointer-events-none -z-10" />
      <div className="absolute top-1/3 right-1/4 w-[600px] h-[600px] bg-blue-600/5 rounded-full blur-[140px] pointer-events-none -z-10" />

      {/* Header */}
      <header className="border-b border-slate-800/60 bg-slate-950/40 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-violet-600 to-indigo-600 flex items-center justify-center font-bold text-lg text-white shadow-lg shadow-violet-500/20">
              CF
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                Chitkara Full Stack Challenge
              </h1>
              <p className="text-xs text-slate-500 font-mono">POST /bfhl Hierarchy Solver</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 bg-slate-900/60 border border-slate-800/80 px-3 py-1.5 rounded-full text-xs text-slate-400 font-mono">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse mr-1" />
            <span>Developer Config: <strong>{identityConfig.userId}</strong></span>
          </div>
        </div>
      </header>

      {/* Body Content */}
      <section className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Side: Input & Settings (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="bg-slate-900/40 backdrop-blur-md border border-slate-800/60 rounded-2xl p-6 shadow-xl flex flex-col gap-5">
            <div className="flex justify-between items-center">
              <h2 className="text-sm font-semibold tracking-wider text-slate-400 uppercase">Input Payload</h2>
              <button 
                type="button" 
                onClick={handleClear} 
                className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
              >
                Clear Input
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="relative">
                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={`Example:\n{\n  "data": ["A->B", "A->C", "B->D"]\n}\n\nOr just comma-separated:\nA->B, A->C, B->D`}
                  className="w-full h-72 bg-slate-950/80 border border-slate-800 focus:border-violet-500/50 rounded-xl p-4 font-mono text-sm text-slate-300 placeholder:text-slate-700 focus:outline-none focus:ring-1 focus:ring-violet-500/30 transition-all resize-y"
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-medium text-sm shadow-lg shadow-violet-500/10 hover:shadow-violet-500/20 active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none transition-all flex items-center justify-center gap-2 group"
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    <span>Parsing Relationships...</span>
                  </>
                ) : (
                  <>
                    <span>Submit & Solve</span>
                    <svg className="w-4 h-4 transform group-hover:translate-x-0.5 transition-transform" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                    </svg>
                  </>
                )}
              </button>
            </form>

            {/* Quick Templates Panel */}
            <div className="border-t border-slate-800/80 pt-5">
              <h3 className="text-xs font-semibold text-slate-500 mb-3 uppercase tracking-wider">Quick Sample Templates</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => loadTemplate("sample")}
                  className="px-3 py-2 bg-slate-950/40 hover:bg-slate-900 border border-slate-800/60 rounded-lg text-left text-xs hover:border-slate-700 transition-colors"
                >
                  <div className="font-medium text-slate-300">Challenge Sample</div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono">16 nodes, multi-tree</div>
                </button>
                <button
                  onClick={() => loadTemplate("cycle")}
                  className="px-3 py-2 bg-slate-950/40 hover:bg-slate-900 border border-slate-800/60 rounded-lg text-left text-xs hover:border-slate-700 transition-colors"
                >
                  <div className="font-medium text-slate-300">Pure Cycle</div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono">A-&gt;B-&gt;C-&gt;A</div>
                </button>
                <button
                  onClick={() => loadTemplate("complex")}
                  className="px-3 py-2 bg-slate-950/40 hover:bg-slate-900 border border-slate-800/60 rounded-lg text-left text-xs hover:border-slate-700 transition-colors"
                >
                  <div className="font-medium text-slate-300">Multi-Parent & Cycle</div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono">Overlap edge rules</div>
                </button>
                <button
                  onClick={() => loadTemplate("invalid")}
                  className="px-3 py-2 bg-slate-950/40 hover:bg-slate-900 border border-slate-800/60 rounded-lg text-left text-xs hover:border-slate-700 transition-colors"
                >
                  <div className="font-medium text-slate-300">Invalid & Spaces</div>
                  <div className="text-[10px] text-slate-500 mt-0.5 font-mono">Testing edge-cases</div>
                </button>
              </div>
            </div>
          </div>
          
          {/* Identity details footer */}
          <div className="bg-slate-900/20 border border-slate-800/40 rounded-2xl p-5 text-xs text-slate-500 flex flex-col gap-2 font-mono">
            <div className="flex justify-between"><span className="text-slate-600">Email:</span> <span className="text-slate-400">{identityConfig.emailId}</span></div>
            <div className="flex justify-between"><span className="text-slate-600">Roll Number:</span> <span className="text-slate-400">{identityConfig.collegeRollNumber}</span></div>
          </div>
        </div>

        {/* Right Side: Results Visualization (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          
          {/* Error Banner */}
          {error && (
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-2xl flex items-start gap-3 text-rose-200 text-sm">
              <svg className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <div>
                <strong className="font-semibold block mb-0.5">Execution Failed</strong>
                {error}
              </div>
            </div>
          )}

          {!response && !isLoading && (
            <div className="h-full min-h-[400px] border border-dashed border-slate-800/80 rounded-2xl flex flex-col items-center justify-center p-8 text-center bg-slate-900/10">
              <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center text-2xl text-slate-500 mb-4">
                🌿
              </div>
              <h3 className="text-base font-semibold text-slate-300 mb-1">Awaiting Node Data</h3>
              <p className="text-sm text-slate-500 max-w-sm">
                Enter your node relationships (e.g. <code className="text-violet-400 font-mono text-xs">A-&gt;B</code>) in the text area and submit to construct hierarchies, calculate depths, and reveal cycles.
              </p>
            </div>
          )}

          {isLoading && (
            <div className="h-full min-h-[400px] border border-slate-800/60 rounded-2xl flex flex-col items-center justify-center p-8 bg-slate-900/20 backdrop-blur-md">
              <div className="relative w-16 h-16 mb-6">
                <div className="absolute inset-0 rounded-full border-4 border-violet-500/10" />
                <div className="absolute inset-0 rounded-full border-4 border-t-violet-500 border-r-indigo-500 animate-spin" />
              </div>
              <h3 className="text-base font-semibold text-slate-300 mb-1 animate-pulse">Running Graph Solver</h3>
              <p className="text-xs text-slate-500 font-mono">Calculating components & checking cycle constraints...</p>
            </div>
          )}

          {response && !isLoading && (
            <div className="flex flex-col gap-6 animate-fadeIn">
              
              {/* Summary stat cards */}
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 shadow-md">
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Valid Trees</div>
                  <div className="text-2xl font-bold mt-1 text-violet-400">{response.summary.total_trees}</div>
                </div>
                <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 shadow-md">
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Cyclic Groups</div>
                  <div className="text-2xl font-bold mt-1 text-amber-500">{response.summary.total_cycles}</div>
                </div>
                <div className="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 shadow-md">
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Deepest Root</div>
                  <div className="text-2xl font-bold mt-1 text-emerald-400 font-mono">
                    {response.summary.largest_tree_root || "N/A"}
                  </div>
                </div>
              </div>

              {/* Tabs for detail view */}
              <div className="bg-slate-900/40 backdrop-blur-md border border-slate-800/60 rounded-2xl shadow-xl overflow-hidden flex flex-col">
                <div className="flex border-b border-slate-800/80 bg-slate-950/60 px-4">
                  <button
                    onClick={() => setActiveTab("trees")}
                    className={`px-4 py-3.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 ${
                      activeTab === "trees"
                        ? "border-violet-500 text-violet-400 bg-violet-500/5"
                        : "border-transparent text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    <span>🌳 Tree Views</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] text-slate-400">
                      {response.hierarchies.filter((h) => !h.has_cycle).length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab("cycles")}
                    className={`px-4 py-3.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 ${
                      activeTab === "cycles"
                        ? "border-violet-500 text-violet-400 bg-violet-500/5"
                        : "border-transparent text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    <span>🔄 Cycles</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] text-slate-400">
                      {response.hierarchies.filter((h) => h.has_cycle).length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab("metadata")}
                    className={`px-4 py-3.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 ${
                      activeTab === "metadata"
                        ? "border-violet-500 text-violet-400 bg-violet-500/5"
                        : "border-transparent text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    <span>⚠️ Validation Alerts</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] text-slate-400">
                      {response.invalid_entries.length + response.duplicate_edges.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setActiveTab("raw")}
                    className={`px-4 py-3.5 text-xs font-semibold border-b-2 transition-all ml-auto ${
                      activeTab === "raw"
                        ? "border-violet-500 text-violet-400 bg-violet-500/5"
                        : "border-transparent text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    JSON Response
                  </button>
                </div>

                <div className="p-6 min-h-[300px] max-h-[500px] overflow-y-auto">
                  {/* TAB 1: Trees */}
                  {activeTab === "trees" && (
                    <div className="flex flex-col gap-6">
                      {response.hierarchies.filter((h) => !h.has_cycle).length === 0 ? (
                        <div className="text-center py-12 text-slate-500 text-sm">
                          No non-cyclic trees detected in input.
                        </div>
                      ) : (
                        response.hierarchies
                          .filter((h) => !h.has_cycle)
                          .map((h, idx) => (
                            <div
                              key={h.root + idx}
                              className="border border-slate-800/80 bg-slate-950/40 rounded-xl p-5 flex flex-col gap-3"
                            >
                              <div className="flex justify-between items-center border-b border-slate-900 pb-3">
                                <div className="flex items-center gap-2">
                                  <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                                  <span className="text-sm font-semibold text-slate-200">
                                    Tree Root: <code className="text-violet-400 font-mono text-sm">{h.root}</code>
                                  </span>
                                </div>
                                <span className="text-xs bg-slate-900 border border-slate-800 text-slate-400 px-2 py-0.5 rounded-full font-mono">
                                  Depth: {h.depth}
                                </span>
                              </div>

                              <div className="mt-1">
                                {Object.keys(h.tree).map((rootKey) => (
                                  <TreeNode key={rootKey} name={rootKey} childrenData={h.tree[rootKey]} />
                                ))}
                              </div>
                            </div>
                          ))
                      )}
                    </div>
                  )}

                  {/* TAB 2: Cycles */}
                  {activeTab === "cycles" && (
                    <div className="flex flex-col gap-4">
                      {response.hierarchies.filter((h) => h.has_cycle).length === 0 ? (
                        <div className="text-center py-12 text-slate-500 text-sm">
                          No cyclic loops detected.
                        </div>
                      ) : (
                        response.hierarchies
                          .filter((h) => h.has_cycle)
                          .map((h, idx) => (
                            <div
                              key={h.root + idx}
                              className="border border-amber-500/10 bg-amber-500/5 rounded-xl p-5 flex items-center justify-between gap-4"
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-amber-950/40 border border-amber-500/30 flex items-center justify-center text-sm font-bold text-amber-500">
                                  {h.root}
                                </div>
                                <div>
                                  <div className="text-sm font-semibold text-amber-400">Cyclic Component Detected</div>
                                  <div className="text-xs text-slate-500">
                                    Lexicographical root assigned: <code className="font-mono text-[11px]">{h.root}</code>
                                  </div>
                                </div>
                              </div>
                              <span className="text-xs px-2.5 py-1 rounded-full bg-amber-950/40 border border-amber-500/20 text-amber-400 font-medium">
                                Cycle Detected
                              </span>
                            </div>
                          ))
                      )}
                    </div>
                  )}

                  {/* TAB 3: Metadata Alerts */}
                  {activeTab === "metadata" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      
                      {/* Invalid Entries */}
                      <div className="flex flex-col gap-3">
                        <h4 className="text-xs font-semibold tracking-wider text-slate-500 uppercase flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          Invalid Entries ({response.invalid_entries.length})
                        </h4>
                        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 min-h-[150px] flex flex-col gap-2">
                          {response.invalid_entries.length === 0 ? (
                            <div className="text-slate-600 text-xs my-auto text-center font-mono">No invalid entries</div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {response.invalid_entries.map((entry, idx) => (
                                <span
                                  key={idx}
                                  className="px-2.5 py-1 bg-rose-950/30 border border-rose-500/20 rounded-md text-xs font-mono text-rose-300"
                                >
                                  {entry || `""`}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Duplicate Edges */}
                      <div className="flex flex-col gap-3">
                        <h4 className="text-xs font-semibold tracking-wider text-slate-500 uppercase flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Duplicate Edges ({response.duplicate_edges.length})
                        </h4>
                        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 min-h-[150px] flex flex-col gap-2">
                          {response.duplicate_edges.length === 0 ? (
                            <div className="text-slate-600 text-xs my-auto text-center font-mono">No duplicate edges</div>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {response.duplicate_edges.map((edge, idx) => (
                                <span
                                  key={idx}
                                  className="px-2.5 py-1 bg-amber-950/30 border border-amber-500/20 rounded-md text-xs font-mono text-amber-300"
                                >
                                  {edge}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                    </div>
                  )}

                  {/* TAB 4: Raw Response */}
                  {activeTab === "raw" && (
                    <div className="flex flex-col gap-3">
                      <div className="flex justify-between items-center bg-slate-950/60 px-4 py-2 border border-slate-800 border-b-0 rounded-t-xl text-xs">
                        <span className="text-slate-500 font-mono">application/json</span>
                        <button
                          onClick={handleCopyJson}
                          className="px-2.5 py-1 bg-slate-900 border border-slate-850 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded font-medium flex items-center gap-1 transition-colors"
                        >
                          {copied ? (
                            <>
                              <svg className="w-3.5 h-3.5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                              <span className="text-emerald-400">Copied!</span>
                            </>
                          ) : (
                            <>
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                              </svg>
                              <span>Copy JSON</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="bg-slate-950/80 border border-slate-800 rounded-b-xl p-4 overflow-x-auto text-xs text-violet-300 font-mono max-h-[350px]">
                        {JSON.stringify(response, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>

            </div>
          )}

        </div>
      </section>
    </main>
  );
}

// Tree Node Sub-component (collapsible recursively)
function TreeNode({ name, childrenData }: { name: string; childrenData: TreeData }) {
  const [isOpen, setIsOpen] = useState(true);
  const childKeys = Object.keys(childrenData);
  const hasChildren = childKeys.length > 0;

  return (
    <div className="pl-4 border-l border-slate-800/80 my-1 font-mono">
      <div
        className={`flex items-center gap-2 p-1.5 rounded-lg transition-all duration-150 select-none ${
          hasChildren ? "cursor-pointer hover:bg-slate-900/60 text-slate-200" : "text-slate-400"
        }`}
        onClick={() => hasChildren && setIsOpen(!isOpen)}
      >
        {hasChildren && (
          <span className="text-[10px] text-slate-500 w-3 text-center">
            {isOpen ? "▼" : "▶"}
          </span>
        )}
        {!hasChildren && <span className="w-3" />}
        <span className={`w-6 h-6 flex items-center justify-center rounded-md text-xs font-bold font-mono border ${
          hasChildren 
            ? "bg-violet-950/40 border-violet-500/30 text-violet-300 shadow-sm" 
            : "bg-slate-900/80 border-slate-800 text-slate-400"
        }`}>
          {name}
        </span>
        {hasChildren && (
          <span className="text-[10px] text-slate-500 font-sans">
            ({childKeys.length} link{childKeys.length > 1 ? "s" : ""})
          </span>
        )}
      </div>
      {isOpen && hasChildren && (
        <div className="ml-2 flex flex-col gap-0.5">
          {childKeys.map((childKey) => (
            <TreeNode key={childKey} name={childKey} childrenData={childrenData[childKey]} />
          ))}
        </div>
      )}
    </div>
  );
}
