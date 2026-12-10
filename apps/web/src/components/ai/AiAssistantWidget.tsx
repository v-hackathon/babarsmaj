'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { sanitizeSafeHref } from '@/lib/sanitize';
import { usePathname } from 'next/navigation';
import {
  Bot,
  Check,
  Copy,
  Flag,
  Headphones,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Send,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import {
  AiChatMessageDto,
  AiChatResponse,
  AiLanguageCode,
  PublicAiAssistantConfig,
} from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { BrandLogo } from '@/components/brand/BrandLogo';

const SESSION_STORAGE_KEY = 'bc_ai_assistant_session_token';
const LANG_STORAGE_KEY = 'bc_ai_assistant_lang';

const DEFAULT_PUBLIC_CONFIG: PublicAiAssistantConfig = {
  enabled: true,
  enabledLanguages: ['en', 'gu', 'hi'],
  voiceInputEnabled: true,
  conversationHistoryEnabled: true,
  welcomeMessages: {
    en: 'Namaste! Welcome to Babar Community. How can I help you today?',
    gu: 'નમસ્તે! બાબર કોમ્યુનિટીમાં આપનું સ્વાગત છે. આજે હું આપની શું મદદ કરી શકું?',
    hi: 'नमस्ते! बाबर कम्युनिटी में आपका स्वागत है। आज मैं आपकी क्या मदद कर सकता हूँ?',
  },
  suggestedQuestions: [
    {
      id: 'default-about',
      category: 'ABOUT',
      en: 'What is Babar Community and its mission?',
      gu: 'બાબર કોમ્યુનિટી અને તેનો હેતુ શું છે?',
      hi: 'बाबर कम्युनिटी और इसका उद्देश्य क्या है?',
    },
    {
      id: 'default-register',
      category: 'MEMBERSHIP',
      en: 'How do I register as a member and verify my profile?',
      gu: 'સભ્ય તરીકે નોંધણી કેવી રીતે કરવી અને પ્રોફાઇલ વેરિફાઇ કેવી રીતે કરવી?',
      hi: 'सदस्य के रूप में पंजीकरण और प्रोफ़ाइल सत्यापन कैसे करें?',
    },
    {
      id: 'default-jobs',
      category: 'JOBS',
      en: 'How can I browse jobs or post a job as an employer?',
      gu: 'નોકરી કેવી રીતે શોધવી અથવા એમ્પ્લોયર તરીકે જોબ કેવી રીતે પોસ્ટ કરવી?',
      hi: 'नौकरी कैसे खोजें या नियोक्ता के रूप में नौकरी कैसे पोस्ट करें?',
    },
    {
      id: 'default-scholarships',
      category: 'SCHOLARSHIPS',
      en: 'Who is eligible for student scholarships and how to apply?',
      gu: 'વિદ્યાર્થી શિષ્યવૃત્તિ માટે કોણ પાત્ર છે અને અરજી કેવી રીતે કરવી?',
      hi: 'छात्र छात्रवृत्ति के लिए कौन पात्र है और आवेदन कैसे करें?',
    },
  ],
  supportPhone: '+91 79 2658 0000',
  supportEmail: 'support@babarcommunity.org',
  supportHours: 'Mon–Sat, 10:00 AM – 6:00 PM IST',
  supportPageUrl: '/contact',
};

const UI_STRINGS: Record<
  AiLanguageCode,
  {
    subtitle: string;
    placeholder: string;
    suggestedHeading: string;
    clearChat: string;
    minimize: string;
    close: string;
    copy: string;
    copied: string;
    helpful: string;
    notHelpful: string;
    reportWrong: string;
    supportBtn: string;
    supportTitle: string;
    supportName: string;
    supportEmail: string;
    supportPhone: string;
    supportSend: string;
    supportSent: string;
    thinking: string;
    voiceUnsupported: string;
    clearConfirm: string;
    errorFallback: string;
  }
> = {
  en: {
    subtitle: 'Official Multilingual Guide • EN / ગુજ / हिं',
    placeholder: 'Ask about membership, matrimonial, jobs, events, scholarships...',
    suggestedHeading: 'Suggested Questions',
    clearChat: 'Clear Chat',
    minimize: 'Minimize',
    close: 'Close',
    copy: 'Copy',
    copied: 'Copied',
    helpful: 'Helpful',
    notHelpful: 'Not Helpful',
    reportWrong: 'Flag',
    supportBtn: 'Request Human Support',
    supportTitle: 'Connect with Community Support',
    supportName: 'Your Full Name',
    supportEmail: 'Email Address',
    supportPhone: 'Mobile Number (optional)',
    supportSend: 'Send Request',
    supportSent: 'Your support request has been submitted. Our team will contact you soon.',
    thinking: 'Searching official records...',
    voiceUnsupported: 'Voice input is not supported in this browser.',
    clearConfirm: 'Conversation cleared.',
    errorFallback: 'Unable to reach AI server right now. Please try again shortly.',
  },
  gu: {
    subtitle: 'સત્તાવાર બહુભાષી સહાયક • EN / ગુજ / हिं',
    placeholder: 'સભ્યપદ, મેટ્રિમોનિયલ, નોકરી, ઇવેન્ટ્સ, શિષ્યવૃત્તિ વિશે પૂછો...',
    suggestedHeading: 'સૂચવેલા પ્રશ્નો',
    clearChat: 'ચેટ સાફ કરો',
    minimize: 'નાનું કરો',
    close: 'બંધ કરો',
    copy: 'કોપી',
    copied: 'કોપી થયું',
    helpful: 'ઉપયોગી',
    notHelpful: 'બિનઉપપયોગી',
    reportWrong: 'ભૂલ જણાવો',
    supportBtn: 'હ્યુમન સપોર્ટની વિનંતી કરો',
    supportTitle: 'કોમ્યુનિટી સપોર્ટ સાથે જોડાઓ',
    supportName: 'તમારું પૂરું નામ',
    supportEmail: 'ઈમેલ સરનામું',
    supportPhone: 'મોબાઇલ નંબર (વૈકલ્પિક)',
    supportSend: 'વિનંતી મોકલો',
    supportSent: 'તમારી સપોર્ટ વિનંતી મોકલવામાં આવી છે. અમારી ટીમ જલ્દી સંપર્ક કરશે.',
    thinking: 'સત્તાવાર માહિતી શોધાઈ રહી છે...',
    voiceUnsupported: 'આ બ્રાઉઝરમાં વોઇસ ઇનપુટ સપોર્ટેડ નથી.',
    clearConfirm: 'વાતચીત સાફ કરવામાં આવી છે.',
    errorFallback: 'હાલમાં કનેક્ટ થઈ શકતું નથી. કૃપા કરીને થોડી વાર પછી ફરી પ્રયાસ કરો.',
  },
  hi: {
    subtitle: 'आधिकारिक बहुभाषी सहायक • EN / ગુજ / हिं',
    placeholder: 'सदस्यता, मैट्रिमोनियल, नौकरी, इवेंट्स, छात्रवृत्ति के बारे में पूछें...',
    suggestedHeading: 'सुझाए गए प्रश्न',
    clearChat: 'चैट साफ़ करें',
    minimize: 'छोटा करें',
    close: 'बंद करें',
    copy: 'कॉपी',
    copied: 'कॉपी किया गया',
    helpful: 'सहायक',
    notHelpful: 'असहायक',
    reportWrong: 'गलत बताएं',
    supportBtn: 'मानव सहायता का अनुरोध करें',
    supportTitle: 'कम्युनिटी सपोर्ट से संपर्क करें',
    supportName: 'आपका पूरा नाम',
    supportEmail: 'ईमेल पता',
    supportPhone: 'मोबाइल नंबर (वैकल्पिक)',
    supportSend: 'अनुरोध भेजें',
    supportSent: 'आपका सहायता अनुरोध भेज दिया गया है। हमारी टीम शीघ्र संपर्क करेगी।',
    thinking: 'आधिकारिक जानकारी खोजी जा रही है...',
    voiceUnsupported: 'इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है।',
    clearConfirm: 'बातचीत साफ़ कर दी गई है।',
    errorFallback: 'अभी कनेक्ट नहीं हो पा रहा है। कृपया कुछ देर बाद पुनः प्रयास करें।',
  },
};

function getOrCreateSessionToken(): string {
  if (typeof window === 'undefined') return 'sess-ssr-placeholder';
  const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (existing && existing.length >= 12) return existing;
  const created = `bc-ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
  window.localStorage.setItem(SESSION_STORAGE_KEY, created);
  return created;
}

export function AiAssistantWidget({ defaultOpen = false }: { defaultOpen?: boolean } = {}) {
  const pathname = usePathname() || '/';
  const [config, setConfig] = useState<PublicAiAssistantConfig>(DEFAULT_PUBLIC_CONFIG);
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isMinimized, setIsMinimized] = useState(false);
  const [language, setLanguage] = useState<AiLanguageCode>('en');
  const [forceLangNextSend, setForceLangNextSend] = useState(false);
  const [messages, setMessages] = useState<AiChatMessageDto[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [supportModalQuestion, setSupportModalQuestion] = useState<string | null>(null);
  const [supportName, setSupportName] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [streamedLen, setStreamedLen] = useState<number>(0);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const sessionTokenRef = useRef<string>('');
  const recognitionRef = useRef<{ stop?: () => void } | null>(null);

  const ui = UI_STRINGS[language] || UI_STRINGS.en;

  useEffect(() => {
    sessionTokenRef.current = getOrCreateSessionToken();
    const savedLang = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (savedLang === 'en' || savedLang === 'gu' || savedLang === 'hi') {
      setLanguage(savedLang);
    }

    let mounted = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const loadConfig = (attempt = 0) => {
      apiFetch<PublicAiAssistantConfig>('/ai-assistant/config', { silent: true })
        .then((res) => {
          if (!mounted) return;
          if (res && typeof res.enabled === 'boolean') {
            setConfig(res);
            if (savedLang && res.enabledLanguages.includes(savedLang as AiLanguageCode)) {
              setLanguage(savedLang as AiLanguageCode);
            } else if (res.enabledLanguages.length > 0 && !res.enabledLanguages.includes(language)) {
              setLanguage(res.enabledLanguages[0]);
            }
          }
        })
        .catch(() => {
          // Retry briefly in case the backend API is still starting up, while keeping DEFAULT_PUBLIC_CONFIG visible
          if (mounted && attempt < 4) {
            retryTimer = setTimeout(() => loadConfig(attempt + 1), 3000 * (attempt + 1));
          }
        });
    };

    loadConfig(0);

    return () => {
      mounted = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isOpen || !config.enabled || !config.conversationHistoryEnabled) return;
    const token = sessionTokenRef.current || getOrCreateSessionToken();
    apiFetch<{ messages: AiChatMessageDto[] }>(
      `/ai-assistant/history?sessionToken=${encodeURIComponent(token)}`,
      { silent: true },
    )
      .then((res) => {
        if (Array.isArray(res.messages) && res.messages.length > 0) {
          setMessages(res.messages);
        }
      })
      .catch(() => {});
  }, [isOpen, config.enabled, config.conversationHistoryEnabled]);

  useEffect(() => {
    if (!streamingMsgId) return;
    const msg = messages.find((m) => m.id === streamingMsgId);
    if (!msg) {
      setStreamingMsgId(null);
      return;
    }
    if (streamedLen >= msg.content.length) {
      setStreamingMsgId(null);
      return;
    }
    const timer = setTimeout(() => {
      setStreamedLen((curr) => Math.min(msg.content.length, curr + Math.max(12, Math.ceil(msg.content.length / 22))));
    }, 20);
    return () => clearTimeout(timer);
  }, [streamingMsgId, streamedLen, messages]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, isOpen, isMinimized]);

  const prioritizedSuggestions = useMemo(() => {
    const items = config.suggestedQuestions || [];
    const routeCat =
      pathname.startsWith('/matrimonial')
        ? 'MATRIMONIAL'
        : pathname.startsWith('/jobs')
          ? 'JOBS'
          : pathname.startsWith('/events')
            ? 'EVENTS'
            : pathname.startsWith('/scholarships') || pathname.startsWith('/students')
              ? 'SCHOLARSHIPS'
              : pathname.startsWith('/welfare') || pathname.startsWith('/blood-donors')
                ? 'WELFARE'
                : pathname.startsWith('/leadership')
                  ? 'CITIES_ADMIN'
                  : null;

    if (!routeCat) return items.slice(0, 5);
    const sorted = [...items].sort((a, b) => {
      if (a.category === routeCat && b.category !== routeCat) return -1;
      if (b.category === routeCat && a.category !== routeCat) return 1;
      return 0;
    });
    return sorted.slice(0, 5);
  }, [config.suggestedQuestions, pathname]);

  if (config.enabled === false) {
    return null;
  }

  function handleLanguageSwitch(nextLang: AiLanguageCode) {
    setLanguage(nextLang);
    setForceLangNextSend(true);
    window.localStorage.setItem(LANG_STORAGE_KEY, nextLang);
  }

  async function handleSend(textOverride?: string) {
    const query = (textOverride ?? input).trim();
    if (!query || sending) return;

    const tempUserMsg: AiChatMessageDto = {
      id: `local-user-${Date.now()}`,
      role: 'USER',
      language,
      content: query,
      sources: [],
      isUnavailable: false,
      isPersonalized: false,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg]);
    if (!textOverride) setInput('');
    setSending(true);
    setStatusNotice(null);

    try {
      const res = await apiFetch<AiChatResponse>('/ai-assistant/chat', {
        method: 'POST',
        silent: true,
        timeoutMs: 12000,
        body: JSON.stringify({
          message: query,
          sessionToken: sessionTokenRef.current || getOrCreateSessionToken(),
          preferredLanguage: language,
          forceLanguage: forceLangNextSend,
          pagePath: pathname,
        }),
      });

      setForceLangNextSend(false);
      if (res.language && res.language !== language) {
        setLanguage(res.language);
        window.localStorage.setItem(LANG_STORAGE_KEY, res.language);
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempUserMsg.id),
        { ...tempUserMsg, id: res.userMessageId, language: res.detectedLanguage },
        res.assistantMessage,
      ]);

      const fullContent = res.assistantMessage.content || '';
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (!reducedMotion && fullContent.length > 24) {
        setStreamingMsgId(res.assistantMessage.id);
        setStreamedLen(18);
      } else {
        setStreamingMsgId(null);
      }
    } catch (err) {
      const errMsg = err instanceof Error && err.message ? err.message : ui.errorFallback;
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'ASSISTANT',
          language,
          content: errMsg,
          sources: [{ title: 'Contact Support', url: config.supportPageUrl || '/contact' }],
          isUnavailable: true,
          isPersonalized: false,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    const token = sessionTokenRef.current || getOrCreateSessionToken();
    try {
      await apiFetch(`/ai-assistant/history?sessionToken=${encodeURIComponent(token)}`, {
        method: 'DELETE',
        silent: true,
      });
    } catch {
      // Ignore network clear errors
    }
    setMessages([]);
    setSupportModalQuestion(null);
    setStatusNotice(ui.clearConfirm);
    setTimeout(() => setStatusNotice(null), 2500);
  }

  async function handleFeedback(messageId: string, rating: 'HELPFUL' | 'NOT_HELPFUL' | 'INCORRECT') {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, feedbackRating: rating } : m)),
    );
    try {
      await apiFetch('/ai-assistant/feedback', {
        method: 'POST',
        silent: true,
        body: JSON.stringify({
          messageId,
          rating,
          sessionToken: sessionTokenRef.current,
        }),
      });
    } catch {
      // Ignore transient error
    }
  }

  async function handleCopy(messageId: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(messageId);
      setTimeout(() => setCopiedId((curr) => (curr === messageId ? null : curr)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  function handleVoiceToggle() {
    if (!config.voiceInputEnabled) return;
    if (listening && recognitionRef.current?.stop) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setStatusNotice(ui.voiceUnsupported);
      setTimeout(() => setStatusNotice(null), 3000);
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = language === 'gu' ? 'gu-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function handleSupportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supportModalQuestion || !supportName.trim() || !supportEmail.trim() || supportSending) {
      return;
    }
    setSupportSending(true);
    try {
      await apiFetch('/ai-assistant/support', {
        method: 'POST',
        silent: true,
        body: JSON.stringify({
          question: supportModalQuestion,
          name: supportName.trim(),
          email: supportEmail.trim(),
          phone: supportPhone.trim() || undefined,
          language,
          pagePath: pathname,
        }),
      });
      setSupportModalQuestion(null);
      setSupportName('');
      setSupportEmail('');
      setSupportPhone('');
      setStatusNotice(ui.supportSent);
      setTimeout(() => setStatusNotice(null), 4000);
    } catch {
      setStatusNotice(ui.errorFallback);
    } finally {
      setSupportSending(false);
    }
  }

  const welcomeText = config.welcomeMessages[language] || config.welcomeMessages.en;

  return (
    <div
      data-testid="ai-assistant-root"
      style={{ position: 'fixed', zIndex: 9999 }}
      className="fixed bottom-20 right-4 z-[9999] flex flex-col items-end md:bottom-6 md:right-6"
    >
      {isOpen && (
        <section
          aria-label="Babar Community AI Assistant"
          data-testid="ai-assistant-panel"
          className={`mb-3 flex flex-col overflow-hidden rounded-2xl border border-[#0F213B]/15 bg-[#FDFBF7] shadow-2xl transition-all duration-200 ${
            isMinimized
              ? 'w-[290px] sm:w-[340px]'
              : 'h-[74dvh] max-h-[600px] w-[calc(100vw-2rem)] sm:w-[400px] md:w-[420px]'
          }`}
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 border-b border-[#F6AE2D]/40 bg-[#0F213B] px-3.5 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F6AE2D]/60 bg-white p-0.5 shadow-sm">
                <BrandLogo
                  variant="compact"
                  className="h-7 w-7 border-0 px-0 py-0 shadow-none"
                  imgClassName="h-6 w-6 object-contain"
                />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold tracking-tight text-white">
                  Babar Community AI Assistant
                </h2>
                <p className="truncate text-[11px] font-medium text-[#F6AE2D]">{ui.subtitle}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  title={ui.clearChat}
                  aria-label={ui.clearChat}
                  className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/10 hover:text-white"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsMinimized((prev) => !prev)}
                title={ui.minimize}
                aria-label={ui.minimize}
                className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/10 hover:text-white"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title={ui.close}
                aria-label={ui.close}
                className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {!isMinimized && (
            <>
              {/* Language Switcher Bar */}
              <div className="flex items-center justify-between gap-2 border-b border-[#0F213B]/10 bg-white px-3.5 py-2">
                <div className="flex items-center gap-1.5" role="group" aria-label="Language selector">
                  {(['en', 'gu', 'hi'] as AiLanguageCode[]).map((code) => {
                    const enabled = config.enabledLanguages.includes(code);
                    if (!enabled) return null;
                    const active = language === code;
                    const label = code === 'en' ? 'English' : code === 'gu' ? 'ગુજરાતી' : 'हिन्दी';
                    return (
                      <button
                        key={code}
                        type="button"
                        data-testid={`ai-lang-${code}`}
                        onClick={() => handleLanguageSwitch(code)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#0F213B] text-[#F6AE2D] shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                  <Sparkles className="h-3 w-3" />
                  Verified RAG
                </span>
              </div>

              {/* Chat Feed */}
              <div aria-live="polite" className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
                {/* Welcome Card */}
                <div className="rounded-xl border border-[#F6AE2D]/50 bg-white p-3 shadow-xs">
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#0F213B]">
                    <Bot className="h-4 w-4 text-[#D98C0A]" />
                    <span>Babar Community AI Assistant</span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-slate-700">{welcomeText}</p>
                </div>

                {/* Suggested Questions */}
                {messages.length === 0 && prioritizedSuggestions.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {ui.suggestedHeading}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {prioritizedSuggestions.map((sq) => {
                        const text = sq[language] || sq.en;
                        return (
                          <button
                            key={sq.id}
                            type="button"
                            onClick={() => handleSend(text)}
                            className="rounded-xl border border-[#0F213B]/15 bg-white px-2.5 py-1.5 text-left text-xs font-medium text-[#0F213B] transition hover:border-[#F6AE2D] hover:bg-amber-50/70"
                          >
                            {text}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Messages */}
                {messages.map((msg, idx) => {
                  const isUser = msg.role === 'USER';
                  const lastUserPrompt =
                    !isUser && idx > 0 && messages[idx - 1]?.role === 'USER'
                      ? messages[idx - 1].content
                      : msg.content;
                  return (
                    <div
                      key={msg.id}
                      data-testid={`ai-message-${msg.role.toLowerCase()}`}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs ${
                          isUser
                            ? 'rounded-br-sm bg-[#0F213B] text-white'
                            : 'rounded-bl-sm border border-[#0F213B]/10 bg-white text-slate-800'
                        }`}
                      >
                        <div className="whitespace-pre-line">
                          {streamingMsgId === msg.id
                            ? msg.content.slice(0, streamedLen)
                            : msg.content}
                        </div>

                        {/* Source Page Links */}
                        {!isUser && msg.sources && msg.sources.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                            {msg.sources.map((src) => (
                              <Link
                                key={`${msg.id}-${src.url}`}
                                href={sanitizeSafeHref(src.url, '/')}
                                className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-[#0F213B] ring-1 ring-amber-300/60 transition hover:bg-amber-100"
                              >
                                {src.title} &rarr;
                              </Link>
                            ))}
                          </div>
                        )}

                        {/* Support Escalation CTA if Unavailable */}
                        {!isUser && msg.isUnavailable && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => setSupportModalQuestion(lastUserPrompt)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F213B] px-2.5 py-1 text-[11px] font-semibold text-[#F6AE2D] transition hover:bg-[#172744]"
                            >
                              <Headphones className="h-3.5 w-3.5" />
                              {ui.supportBtn}
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Assistant Action Bar (Copy & Feedback) */}
                      {!isUser && !msg.id.startsWith('err-') && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-slate-500">
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-slate-200/70 hover:text-slate-800"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span className="text-emerald-700">{ui.copied}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>{ui.copy}</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            aria-label={ui.helpful}
                            onClick={() => handleFeedback(msg.id, 'HELPFUL')}
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition ${
                              msg.feedbackRating === 'HELPFUL'
                                ? 'bg-emerald-100 font-semibold text-emerald-800'
                                : 'hover:bg-slate-200/70'
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" />
                            <span>{ui.helpful}</span>
                          </button>

                          <button
                            type="button"
                            aria-label={ui.notHelpful}
                            onClick={() => handleFeedback(msg.id, 'NOT_HELPFUL')}
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition ${
                              msg.feedbackRating === 'NOT_HELPFUL'
                                ? 'bg-amber-100 font-semibold text-amber-800'
                                : 'hover:bg-slate-200/70'
                            }`}
                          >
                            <ThumbsDown className="h-3 w-3" />
                          </button>

                          <button
                            type="button"
                            aria-label={ui.reportWrong}
                            onClick={() => handleFeedback(msg.id, 'INCORRECT')}
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition ${
                              msg.feedbackRating === 'INCORRECT'
                                ? 'bg-rose-100 font-semibold text-rose-800'
                                : 'hover:bg-slate-200/70'
                            }`}
                          >
                            <Flag className="h-3 w-3" />
                            <span>{ui.reportWrong}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Typing indicator */}
                {sending && (
                  <div
                    data-testid="ai-typing-indicator"
                    className="flex items-center gap-2 self-start rounded-2xl border border-[#0F213B]/10 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D98C0A]" />
                    <span>{ui.thinking}</span>
                  </div>
                )}

                {/* Human Support Escalation Inline Form */}
                {supportModalQuestion !== null && (
                  <form
                    onSubmit={handleSupportSubmit}
                    className="space-y-2 rounded-xl border border-[#F6AE2D] bg-white p-3 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0F213B]">{ui.supportTitle}</span>
                      <button
                        type="button"
                        onClick={() => setSupportModalQuestion(null)}
                        aria-label={ui.close}
                        className="text-xs text-[#475569] hover:text-[#111F38] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      aria-label={ui.supportName}
                      value={supportName}
                      onChange={(e) => setSupportName(e.target.value)}
                      placeholder={ui.supportName}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-[#0F213B] focus:outline-none"
                    />
                    <input
                      type="email"
                      required
                      aria-label={ui.supportEmail}
                      value={supportEmail}
                      onChange={(e) => setSupportEmail(e.target.value)}
                      placeholder={ui.supportEmail}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-[#0F213B] focus:outline-none"
                    />
                    <input
                      type="tel"
                      aria-label={ui.supportPhone}
                      value={supportPhone}
                      onChange={(e) => setSupportPhone(e.target.value)}
                      placeholder={ui.supportPhone}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-[#0F213B] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={supportSending}
                      className="w-full rounded-lg bg-[#0F213B] py-1.5 text-xs font-semibold text-[#F6AE2D] hover:bg-[#172744] disabled:opacity-60"
                    >
                      {supportSending ? '...' : ui.supportSend}
                    </button>
                  </form>
                )}

                {statusNotice && (
                  <p className="rounded-lg bg-slate-100 px-3 py-1.5 text-center text-[11px] font-medium text-slate-700">
                    {statusNotice}
                  </p>
                )}

                <div ref={listEndRef} />
              </div>

              {/* Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-1.5 border-t border-[#0F213B]/10 bg-white p-2.5"
              >
                {config.voiceInputEnabled && (
                  <button
                    type="button"
                    onClick={handleVoiceToggle}
                    aria-label="Voice input"
                    className={`shrink-0 rounded-xl p-2 transition ${
                      listening
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>
                )}
                <input
                  type="text"
                  data-testid="ai-chat-input"
                  aria-label="Ask Babar AI"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={ui.placeholder}
                  disabled={sending}
                  maxLength={1500}
                  className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-500 focus:border-[#0F213B] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="ai-chat-send"
                  disabled={sending || !input.trim()}
                  aria-label="Send message"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F213B] text-[#F6AE2D] transition hover:bg-[#172744] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </section>
      )}

      {/* Floating Launcher Button with "Ask Babar AI" Tooltip */}
      <div className="group relative flex items-center">
        {!isOpen && (
          <span
            role="tooltip"
            className="pointer-events-none mr-2 hidden whitespace-nowrap rounded-lg border border-[#F6AE2D]/60 bg-[#0F213B] px-2.5 py-1 text-xs font-semibold text-[#F6AE2D] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 md:inline-block"
          >
            Ask Babar AI
          </span>
        )}
        <button
          type="button"
          data-testid="ai-assistant-launcher"
          title="Ask Babar AI"
          aria-label="Ask Babar AI"
          aria-expanded={isOpen}
          onClick={() => {
            setIsOpen((prev) => !prev);
            setIsMinimized(false);
          }}
          className="flex items-center gap-2 rounded-full border-2 border-[#F6AE2D] bg-[#0F213B] px-3.5 py-2.5 text-white shadow-2xl transition hover:scale-105 hover:bg-[#172744]"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#F6AE2D] text-[#0F213B]">
            {isOpen ? <X className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
          </span>
          <span className="text-xs font-bold tracking-wide text-white">Ask Babar AI</span>
        </button>
      </div>
    </div>
  );
}
