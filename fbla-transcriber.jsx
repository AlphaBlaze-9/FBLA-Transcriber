import { useState, useRef, useEffect, useCallback } from "react";

const API_KEY = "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";
const MODEL = "google/gemma-4-31b-it:free";

const FBLA_SYSTEM_PROMPT = `You are an expert FBLA (Future Business Leaders of America) meeting minutes transcriber. Your job is to take a raw meeting transcript and extract ONLY the content relevant to FBLA chapter activities.

STRICT FILTERING RULES:
1. INCLUDE only discussions about: FBLA competitions (SLC, NLC, RLC), fundraising events, community service projects, officer reports, committee updates, membership drives, chapter business, FBLA deadlines, event planning, budgets, voting/motions, adviser announcements, competitive event preparation, chapter goals, BAA (Business Achievement Awards), and any official FBLA business.
2. COMPLETELY IGNORE: off-topic chatter, personal conversations, jokes unrelated to FBLA, side discussions about non-FBLA school events, casual greetings/goodbyes (unless they frame the meeting), and any content not directly related to FBLA operations.
3. FORMAT the output as professional meeting minutes with:
   - Meeting header (if discernible)
   - Attendance (if mentioned)
   - Key Discussion Points (organized by topic)
   - Action Items (with responsible persons if mentioned)
   - Motions & Votes (if any)
   - Upcoming Dates/Deadlines
   - Summary of Decisions Made

Be thorough but concise. If something is ambiguous about whether it's FBLA-related, include it with a note. Always maintain a professional tone appropriate for official chapter records.`;

const FONTS_CSS = `@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600&display=swap');`;

export default function FBLATranscriber() {
  const [activeTab, setActiveTab] = useState("record");
  const [isRecording, setIsRecording] = useState(false);
  const [rawTranscript, setRawTranscript] = useState("");
  const [filteredContent, setFilteredContent] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
  const [recordingTime, setRecordingTime] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [apiKey, setApiKey] = useState(API_KEY);
  const [liveText, setLiveText] = useState("");
  const [copySuccess, setCopySuccess] = useState(false);
  const [pulseAnim, setPulseAnim] = useState(false);

  const recognitionRef = useRef(null);
  const timerRef = useRef(null);
  const transcriptRef = useRef("");

  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = FONTS_CSS;
    document.head.appendChild(style);
    return () => document.head.removeChild(style);
  }, []);

  useEffect(() => {
    if (isRecording) {
      setPulseAnim(true);
    } else {
      setPulseAnim(false);
    }
  }, [isRecording]);

  const startRecording = useCallback(() => {
    setError("");
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Speech Recognition not supported. Please use Google Chrome.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let interim = "";
      let final = "";
      for (let i = 0; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += t + " ";
        } else {
          interim = t;
        }
      }
      if (final) {
        transcriptRef.current += final;
        setRawTranscript(transcriptRef.current);
      }
      setLiveText(interim);
    };

    recognition.onerror = (event) => {
      if (event.error === "no-speech") return;
      setError(`Recognition error: ${event.error}`);
    };

    recognition.onend = () => {
      if (isRecording && recognitionRef.current) {
        try { recognitionRef.current.start(); } catch(e) {}
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
    setRecordingTime(0);

    timerRef.current = setInterval(() => {
      setRecordingTime((p) => p + 1);
    }, 1000);
  }, [isRecording]);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    setLiveText("");
  }, []);

  const processTranscript = async (text) => {
    if (!text.trim()) {
      setError("No transcript to process. Record or paste a transcript first.");
      return;
    }
    setIsProcessing(true);
    setError("");
    setFilteredContent("");
    setActiveTab("results");

    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": window.location.href,
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: FBLA_SYSTEM_PROMPT },
            { role: "user", content: `Here is the raw meeting transcript. Please extract and format only the FBLA-related content:\n\n${text}` }
          ],
          max_tokens: 4000,
          temperature: 0.2,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `API error: ${response.status}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content || "No content returned.";
      setFilteredContent(content);
    } catch (err) {
      setError(`Processing failed: ${err.message}`);
      setActiveTab("record");
    } finally {
      setIsProcessing(false);
    }
  };

  const formatTime = (s) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  const downloadTxt = (text, filename) => {
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs = [
    { id: "record", label: "Record", icon: "🎙️" },
    { id: "upload", label: "Paste Text", icon: "📋" },
    { id: "results", label: "Results", icon: "📄" },
  ];

  return (
    <div style={styles.root}>
      <style>{`
        @keyframes pulse { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.08);opacity:0.85} }
        @keyframes ripple { 0%{transform:scale(1);opacity:0.5} 100%{transform:scale(2.5);opacity:0} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes spin { to{transform:rotate(360deg)} }
        @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        @keyframes gradientShift { 0%{background-position:0% 50%} 50%{background-position:100% 50%} 100%{background-position:0% 50%} }
        * { box-sizing: border-box; margin: 0; padding: 0; }
      `}</style>

      {/* HEADER */}
      <div style={styles.header}>
        <div style={styles.headerBg}></div>
        <div style={styles.headerContent}>
          <div style={styles.logoRow}>
            <div style={styles.logoMark}>
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <rect x="2" y="6" width="28" height="20" rx="4" fill="#FF6B2C" />
                <path d="M10 14h12M10 18h8" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="24" cy="8" r="5" fill="#F59E0B" stroke="#fff" strokeWidth="2"/>
                <path d="M22.5 7.5l1.2 1.2 2.3-2.3" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            <div>
              <h1 style={styles.title}>FBLA Transcriber</h1>
              <p style={styles.subtitle}>AI-Powered Meeting Minutes • Auto-Filtered for FBLA</p>
            </div>
          </div>
          <button
            style={styles.settingsBtn}
            onClick={() => setShowSettings(!showSettings)}
            title="Settings"
          >
            ⚙️
          </button>
        </div>

        {/* Settings Panel */}
        {showSettings && (
          <div style={styles.settingsPanel}>
            <label style={styles.settingsLabel}>OpenRouter API Key</label>
            <input
              style={styles.settingsInput}
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-or-v1-..."
            />
            <p style={styles.settingsHint}>Your key is only used client-side and never stored on any server.</p>
          </div>
        )}
      </div>

      {/* TABS */}
      <div style={styles.tabBar}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              ...styles.tab,
              ...(activeTab === tab.id ? styles.tabActive : {}),
            }}
          >
            <span style={{ fontSize: 16 }}>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ERROR */}
      {error && (
        <div style={styles.errorBanner}>
          <span>⚠️</span>
          <span>{error}</span>
          <button onClick={() => setError("")} style={styles.errorClose}>✕</button>
        </div>
      )}

      {/* CONTENT */}
      <div style={styles.content}>

        {/* RECORD TAB */}
        {activeTab === "record" && (
          <div style={styles.cardFadeIn}>
            <div style={styles.recordSection}>
              <div style={styles.recordBtnWrap}>
                {pulseAnim && (
                  <>
                    <div style={{...styles.rippleRing, animationDelay: "0s"}}></div>
                    <div style={{...styles.rippleRing, animationDelay: "0.6s"}}></div>
                    <div style={{...styles.rippleRing, animationDelay: "1.2s"}}></div>
                  </>
                )}
                <button
                  onClick={isRecording ? stopRecording : startRecording}
                  style={{
                    ...styles.recordBtn,
                    background: isRecording
                      ? "linear-gradient(135deg, #DC2626, #B91C1C)"
                      : "linear-gradient(135deg, #FF6B2C, #EA580C)",
                    animation: isRecording ? "pulse 1.5s ease-in-out infinite" : "none",
                  }}
                >
                  {isRecording ? (
                    <svg width="28" height="28" viewBox="0 0 28 28" fill="white"><rect x="6" y="6" width="16" height="16" rx="3"/></svg>
                  ) : (
                    <svg width="28" height="28" viewBox="0 0 28 28" fill="white">
                      <rect x="10" y="4" width="8" height="14" rx="4"/>
                      <path d="M6 14a8 8 0 0016 0" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round"/>
                      <line x1="14" y1="22" x2="14" y2="26" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                    </svg>
                  )}
                </button>
              </div>

              <div style={styles.recordInfo}>
                <span style={{
                  ...styles.recordStatus,
                  color: isRecording ? "#DC2626" : "#6B7280",
                }}>
                  {isRecording ? "● Recording" : "Ready to Record"}
                </span>
                <span style={styles.timer}>{formatTime(recordingTime)}</span>
              </div>

              {isRecording && liveText && (
                <div style={styles.livePreview}>
                  <span style={styles.liveLabel}>Live</span>
                  <span style={styles.liveTextContent}>{liveText}</span>
                </div>
              )}

              <p style={styles.hint}>
                {isRecording
                  ? "Speak clearly near your microphone. Click stop when finished."
                  : "Click the microphone to begin recording your FBLA meeting. Works best in Chrome."}
              </p>
            </div>

            {/* Raw Transcript Display */}
            {rawTranscript && (
              <div style={styles.transcriptCard}>
                <div style={styles.transcriptHeader}>
                  <h3 style={styles.transcriptTitle}>Raw Transcript</h3>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button style={styles.smallBtn} onClick={() => copyToClipboard(rawTranscript)}>
                      {copySuccess ? "✓ Copied" : "Copy"}
                    </button>
                    <button style={styles.smallBtn} onClick={() => { setRawTranscript(""); transcriptRef.current = ""; }}>
                      Clear
                    </button>
                  </div>
                </div>
                <div style={styles.transcriptBody}>
                  {rawTranscript}
                </div>
                <button
                  style={styles.processBtn}
                  onClick={() => processTranscript(rawTranscript)}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={styles.spinner}></span> Processing...
                    </span>
                  ) : (
                    "🔍 Filter for FBLA Content"
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* UPLOAD/PASTE TAB */}
        {activeTab === "upload" && (
          <div style={styles.cardFadeIn}>
            <div style={styles.uploadCard}>
              <h3 style={styles.uploadTitle}>Paste Meeting Transcript</h3>
              <p style={styles.uploadDesc}>
                Paste a raw transcript from any source — Zoom, Teams, Otter.ai, or your own notes.
                The AI will extract only FBLA-relevant content.
              </p>
              <textarea
                style={styles.textarea}
                placeholder="Paste your meeting transcript here..."
                value={rawTranscript}
                onChange={(e) => {
                  setRawTranscript(e.target.value);
                  transcriptRef.current = e.target.value;
                }}
                rows={12}
              />
              <div style={styles.uploadActions}>
                <span style={styles.charCount}>{rawTranscript.length.toLocaleString()} characters</span>
                <button
                  style={{
                    ...styles.processBtn,
                    opacity: !rawTranscript.trim() ? 0.5 : 1,
                    cursor: !rawTranscript.trim() ? "not-allowed" : "pointer",
                  }}
                  onClick={() => processTranscript(rawTranscript)}
                  disabled={isProcessing || !rawTranscript.trim()}
                >
                  {isProcessing ? (
                    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={styles.spinner}></span> Processing...
                    </span>
                  ) : (
                    "🔍 Filter for FBLA Content"
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* RESULTS TAB */}
        {activeTab === "results" && (
          <div style={styles.cardFadeIn}>
            {isProcessing ? (
              <div style={styles.loadingCard}>
                <div style={styles.loadingSpinner}></div>
                <h3 style={styles.loadingTitle}>Analyzing Transcript</h3>
                <p style={styles.loadingDesc}>
                  The AI is reading through your transcript and extracting only FBLA-related discussions...
                </p>
                <div style={styles.loadingBar}>
                  <div style={styles.loadingBarInner}></div>
                </div>
              </div>
            ) : filteredContent ? (
              <div style={styles.resultsCard}>
                <div style={styles.resultsHeader}>
                  <div>
                    <h3 style={styles.resultsTitle}>FBLA Meeting Minutes</h3>
                    <p style={styles.resultsSubtitle}>AI-filtered and formatted</p>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button style={styles.actionBtn} onClick={() => copyToClipboard(filteredContent)}>
                      {copySuccess ? "✓ Copied" : "📋 Copy"}
                    </button>
                    <button
                      style={styles.actionBtn}
                      onClick={() => downloadTxt(filteredContent, `FBLA-Minutes-${new Date().toISOString().slice(0,10)}.txt`)}
                    >
                      💾 Download
                    </button>
                  </div>
                </div>
                <div style={styles.resultsBody}>
                  {filteredContent.split("\n").map((line, i) => {
                    const isBold = line.startsWith("**") || line.startsWith("# ") || line.startsWith("## ") || line.startsWith("### ");
                    const isListItem = line.startsWith("- ") || line.startsWith("• ") || /^\d+\.\s/.test(line);
                    const isEmpty = !line.trim();

                    if (isEmpty) return <div key={i} style={{ height: 12 }}></div>;

                    let cleaned = line.replace(/^#{1,3}\s*/, "").replace(/\*\*/g, "");

                    if (isBold) {
                      return (
                        <div key={i} style={styles.resultHeading}>
                          {cleaned}
                        </div>
                      );
                    }
                    if (isListItem) {
                      return (
                        <div key={i} style={styles.resultListItem}>
                          <span style={styles.resultBullet}>›</span>
                          <span>{line.replace(/^[-•]\s*/, "").replace(/^\d+\.\s*/, "")}</span>
                        </div>
                      );
                    }
                    return <p key={i} style={styles.resultPara}>{line}</p>;
                  })}
                </div>
              </div>
            ) : (
              <div style={styles.emptyResults}>
                <div style={styles.emptyIcon}>📄</div>
                <h3 style={styles.emptyTitle}>No Results Yet</h3>
                <p style={styles.emptyDesc}>
                  Record a meeting or paste a transcript, then click "Filter for FBLA Content" to generate formatted minutes.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* FOOTER */}
      <div style={styles.footer}>
        <p>FBLA Transcriber • Powered by Gemma AI via OpenRouter • Speech Recognition via Web Speech API</p>
        <p style={{ opacity: 0.5, fontSize: 11, marginTop: 4 }}>Best experienced in Google Chrome • All processing happens in your browser</p>
      </div>
    </div>
  );
}

const styles = {
  root: {
    fontFamily: "'Outfit', sans-serif",
    minHeight: "100vh",
    background: "linear-gradient(165deg, #FFF7ED 0%, #FFFFFF 30%, #EFF6FF 70%, #FFF7ED 100%)",
    color: "#1E293B",
  },

  /* HEADER */
  header: {
    position: "relative",
    overflow: "hidden",
    borderBottom: "1px solid rgba(255, 107, 44, 0.15)",
  },
  headerBg: {
    position: "absolute",
    inset: 0,
    background: "linear-gradient(135deg, rgba(255,107,44,0.06) 0%, rgba(30,64,175,0.04) 50%, rgba(245,158,11,0.06) 100%)",
  },
  headerContent: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "20px 24px",
    maxWidth: 800,
    margin: "0 auto",
  },
  logoRow: {
    display: "flex",
    alignItems: "center",
    gap: 14,
  },
  logoMark: {
    width: 48,
    height: 48,
    borderRadius: 14,
    background: "linear-gradient(135deg, #FFF7ED, #FEF3C7)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "1px solid rgba(255,107,44,0.2)",
    boxShadow: "0 2px 8px rgba(255,107,44,0.1)",
  },
  title: {
    fontSize: 22,
    fontWeight: 800,
    letterSpacing: "-0.02em",
    background: "linear-gradient(135deg, #FF6B2C, #1E40AF)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  subtitle: {
    fontSize: 12,
    color: "#94A3B8",
    fontWeight: 500,
    marginTop: 2,
    letterSpacing: "0.02em",
  },
  settingsBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    border: "1px solid #E2E8F0",
    background: "white",
    cursor: "pointer",
    fontSize: 18,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "all 0.2s",
  },
  settingsPanel: {
    position: "relative",
    maxWidth: 800,
    margin: "0 auto",
    padding: "0 24px 20px",
    animation: "fadeUp 0.3s ease",
  },
  settingsLabel: {
    fontSize: 13,
    fontWeight: 600,
    color: "#475569",
    display: "block",
    marginBottom: 6,
  },
  settingsInput: {
    width: "100%",
    padding: "10px 14px",
    borderRadius: 10,
    border: "1px solid #E2E8F0",
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 13,
    outline: "none",
    background: "white",
  },
  settingsHint: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 6,
  },

  /* TABS */
  tabBar: {
    display: "flex",
    gap: 4,
    padding: "16px 24px 0",
    maxWidth: 800,
    margin: "0 auto",
  },
  tab: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: "12px 16px",
    borderRadius: "12px 12px 0 0",
    border: "1px solid transparent",
    borderBottom: "none",
    background: "transparent",
    color: "#94A3B8",
    fontFamily: "'Outfit', sans-serif",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 0.25s",
  },
  tabActive: {
    background: "white",
    color: "#FF6B2C",
    border: "1px solid #E2E8F0",
    borderBottom: "1px solid white",
    boxShadow: "0 -2px 8px rgba(0,0,0,0.03)",
  },

  /* CONTENT */
  content: {
    maxWidth: 800,
    margin: "0 auto",
    padding: "0 24px 32px",
  },
  cardFadeIn: {
    animation: "fadeUp 0.35s ease",
    background: "white",
    borderRadius: "0 0 16px 16px",
    border: "1px solid #E2E8F0",
    borderTop: "none",
    padding: 24,
    boxShadow: "0 4px 24px rgba(0,0,0,0.04)",
  },

  /* RECORD */
  recordSection: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "20px 0",
  },
  recordBtnWrap: {
    position: "relative",
    width: 100,
    height: 100,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  rippleRing: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: "50%",
    border: "2px solid #FF6B2C",
    animation: "ripple 2s ease-out infinite",
    pointerEvents: "none",
  },
  recordBtn: {
    position: "relative",
    zIndex: 2,
    width: 80,
    height: 80,
    borderRadius: "50%",
    border: "none",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 6px 24px rgba(255,107,44,0.35)",
    transition: "all 0.25s",
  },
  recordInfo: {
    display: "flex",
    alignItems: "center",
    gap: 16,
    marginBottom: 12,
  },
  recordStatus: {
    fontSize: 14,
    fontWeight: 700,
    letterSpacing: "0.02em",
  },
  timer: {
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 20,
    fontWeight: 600,
    color: "#1E293B",
    letterSpacing: "0.05em",
  },
  livePreview: {
    display: "flex",
    alignItems: "flex-start",
    gap: 10,
    background: "#FFF7ED",
    border: "1px solid #FDBA74",
    borderRadius: 12,
    padding: "12px 16px",
    marginBottom: 16,
    width: "100%",
    maxWidth: 500,
  },
  liveLabel: {
    fontSize: 10,
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.1em",
    color: "#FF6B2C",
    background: "#FED7AA",
    padding: "2px 8px",
    borderRadius: 6,
    flexShrink: 0,
  },
  liveTextContent: {
    fontSize: 14,
    color: "#9A3412",
    lineHeight: 1.5,
    fontStyle: "italic",
  },
  hint: {
    fontSize: 13,
    color: "#94A3B8",
    textAlign: "center",
    maxWidth: 400,
    lineHeight: 1.5,
  },

  /* TRANSCRIPT CARD */
  transcriptCard: {
    marginTop: 24,
    borderTop: "1px solid #F1F5F9",
    paddingTop: 24,
  },
  transcriptHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  transcriptTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: "#1E40AF",
  },
  smallBtn: {
    padding: "6px 14px",
    borderRadius: 8,
    border: "1px solid #E2E8F0",
    background: "white",
    fontFamily: "'Outfit', sans-serif",
    fontSize: 12,
    fontWeight: 600,
    color: "#64748B",
    cursor: "pointer",
    transition: "all 0.15s",
  },
  transcriptBody: {
    background: "#F8FAFC",
    border: "1px solid #E2E8F0",
    borderRadius: 12,
    padding: 16,
    fontSize: 13.5,
    lineHeight: 1.7,
    color: "#334155",
    fontFamily: "'JetBrains Mono', monospace",
    maxHeight: 240,
    overflowY: "auto",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  },
  processBtn: {
    marginTop: 16,
    width: "100%",
    padding: "14px 24px",
    borderRadius: 12,
    border: "none",
    background: "linear-gradient(135deg, #FF6B2C, #EA580C)",
    color: "white",
    fontFamily: "'Outfit', sans-serif",
    fontSize: 15,
    fontWeight: 700,
    cursor: "pointer",
    letterSpacing: "0.01em",
    boxShadow: "0 4px 16px rgba(255,107,44,0.3)",
    transition: "all 0.2s",
  },
  spinner: {
    display: "inline-block",
    width: 16,
    height: 16,
    border: "2px solid rgba(255,255,255,0.3)",
    borderTopColor: "white",
    borderRadius: "50%",
    animation: "spin 0.6s linear infinite",
  },

  /* UPLOAD */
  uploadCard: {},
  uploadTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: "#1E293B",
    marginBottom: 6,
  },
  uploadDesc: {
    fontSize: 13.5,
    color: "#64748B",
    lineHeight: 1.6,
    marginBottom: 20,
  },
  textarea: {
    width: "100%",
    padding: 16,
    borderRadius: 12,
    border: "1px solid #E2E8F0",
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 13,
    lineHeight: 1.7,
    color: "#334155",
    resize: "vertical",
    outline: "none",
    transition: "border 0.2s",
    minHeight: 200,
    background: "#F8FAFC",
  },
  uploadActions: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 16,
    gap: 16,
  },
  charCount: {
    fontSize: 12,
    color: "#94A3B8",
    fontFamily: "'JetBrains Mono', monospace",
    flexShrink: 0,
  },

  /* LOADING */
  loadingCard: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "48px 20px",
  },
  loadingSpinner: {
    width: 48,
    height: 48,
    border: "3px solid #F1F5F9",
    borderTopColor: "#FF6B2C",
    borderRightColor: "#1E40AF",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    marginBottom: 24,
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: "#1E293B",
    marginBottom: 8,
  },
  loadingDesc: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    maxWidth: 360,
    lineHeight: 1.6,
    marginBottom: 24,
  },
  loadingBar: {
    width: 200,
    height: 4,
    borderRadius: 4,
    background: "#F1F5F9",
    overflow: "hidden",
  },
  loadingBarInner: {
    width: "100%",
    height: "100%",
    borderRadius: 4,
    background: "linear-gradient(90deg, #FF6B2C, #1E40AF, #F59E0B, #FF6B2C)",
    backgroundSize: "200% 100%",
    animation: "shimmer 1.5s linear infinite",
  },

  /* RESULTS */
  resultsCard: {},
  resultsHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 20,
    flexWrap: "wrap",
    gap: 12,
  },
  resultsTitle: {
    fontSize: 20,
    fontWeight: 800,
    color: "#1E293B",
  },
  resultsSubtitle: {
    fontSize: 13,
    color: "#94A3B8",
    marginTop: 2,
  },
  actionBtn: {
    padding: "8px 16px",
    borderRadius: 10,
    border: "1px solid #E2E8F0",
    background: "white",
    fontFamily: "'Outfit', sans-serif",
    fontSize: 13,
    fontWeight: 600,
    color: "#475569",
    cursor: "pointer",
    transition: "all 0.15s",
    whiteSpace: "nowrap",
  },
  resultsBody: {
    background: "linear-gradient(135deg, #FEFCE8, #FFF7ED, #EFF6FF)",
    border: "1px solid #E2E8F0",
    borderRadius: 14,
    padding: "24px 20px",
    maxHeight: 500,
    overflowY: "auto",
  },
  resultHeading: {
    fontSize: 15,
    fontWeight: 800,
    color: "#1E40AF",
    marginTop: 16,
    marginBottom: 8,
    borderBottom: "2px solid #DBEAFE",
    paddingBottom: 6,
    letterSpacing: "-0.01em",
  },
  resultListItem: {
    display: "flex",
    gap: 10,
    fontSize: 13.5,
    lineHeight: 1.7,
    color: "#334155",
    marginBottom: 4,
    paddingLeft: 4,
  },
  resultBullet: {
    color: "#FF6B2C",
    fontWeight: 700,
    flexShrink: 0,
    fontSize: 16,
  },
  resultPara: {
    fontSize: 13.5,
    lineHeight: 1.7,
    color: "#334155",
    marginBottom: 8,
  },

  /* EMPTY */
  emptyResults: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "48px 20px",
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: "#94A3B8",
    marginBottom: 8,
  },
  emptyDesc: {
    fontSize: 14,
    color: "#94A3B8",
    textAlign: "center",
    maxWidth: 340,
    lineHeight: 1.6,
  },

  /* ERROR */
  errorBanner: {
    maxWidth: 800,
    margin: "12px auto 0",
    padding: "12px 16px",
    background: "#FEF2F2",
    border: "1px solid #FECACA",
    borderRadius: 12,
    display: "flex",
    alignItems: "center",
    gap: 10,
    fontSize: 13,
    color: "#991B1B",
    fontWeight: 500,
    marginLeft: 24,
    marginRight: 24,
  },
  errorClose: {
    marginLeft: "auto",
    background: "none",
    border: "none",
    color: "#991B1B",
    cursor: "pointer",
    fontSize: 14,
    fontWeight: 700,
    padding: 4,
  },

  /* FOOTER */
  footer: {
    textAlign: "center",
    padding: "24px",
    fontSize: 12,
    color: "#94A3B8",
    borderTop: "1px solid #F1F5F9",
    maxWidth: 800,
    margin: "0 auto",
  },
};
