import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Download,
  RotateCcw,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { buildTaiwaneseSystemPrompt } from '../services/aiService';
import type { AISettings } from '../types';
import { getActiveTaiwanVoiceName, speakTaiwaneseMandarin } from '../utils/speech';

interface SettingsModalProps {
  settings: AISettings;
  storageEngine: 'indexeddb' | 'localstorage';
  onUpdateSettings: (patch: Partial<AISettings>) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onResetSeed: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  storageEngine,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetSeed,
  onClose,
}: SettingsModalProps) {
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [importError, setImportError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportBackup(String(reader.result ?? ''));
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Failed to parse backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Local Backup"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog stack" style={{ gap: 16 }}>
        <div className="row-between">
          <div>
            <h2 style={{ margin: 0, fontSize: 20, fontFamily: 'var(--font-serif-tc)' }}>
              Settings & Local Backup
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ink-muted)' }}>
              All vocabulary, stories, flashcards, and API keys stay local on your device—no account or cloud sync required.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X size={18} />
          </button>
        </div>

        {/* AI Service Configuration */}
        <section
          className="stack"
          style={{
            padding: 15,
            borderRadius: 14,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            gap: 11,
          }}
        >
          <div className="row" style={{ fontWeight: 700, fontSize: 15 }}>
            <Cpu size={16} style={{ color: 'var(--accent-jade)' }} />
            AI Generation & Translation Service
          </div>

          <div className="segmented" style={{ width: '100%' }}>
            <button
              type="button"
              id="settings-mode-demo"
              className={`segmented-btn ${settings.mode === 'demo' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() => onUpdateSettings({ mode: 'demo' })}
            >
              Offline Demo Mode
            </button>
            <button
              type="button"
              id="settings-mode-openai"
              className={`segmented-btn ${settings.mode === 'openai-compatible' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() =>
                onUpdateSettings({
                  mode: 'openai-compatible',
                  endpoint:
                    settings.endpoint || 'https://api.openai.com/v1/chat/completions',
                  model: settings.model || 'gpt-4o-mini',
                })
              }
            >
              OpenAI-Compatible
            </button>
            <button
              type="button"
              id="settings-mode-gemini"
              className={`segmented-btn ${settings.mode === 'gemini' ? 'active' : ''}`}
              style={{ flex: 1 }}
              onClick={() =>
                onUpdateSettings({
                  mode: 'gemini',
                  endpoint: '',
                  model: 'gemini-2.5-flash',
                })
              }
            >
              Google Gemini
            </button>
          </div>

          {settings.mode === 'demo' ? (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-secondary)' }}>
              <strong>Offline Demo Mode</strong> works out of the box without an API key—generating Taiwanese Mandarin passages, weaving in your review words, and localizing Mainland terms. Switch to an API mode for live LLM generation on any custom topic or pasted text.
            </p>
          ) : (
            <div className="stack" style={{ gap: 10 }}>
              <div>
                <label htmlFor="settings-api-key" className="field-label">
                  API Key (stored locally in IndexedDB only)
                </label>
                <input
                  id="settings-api-key"
                  type="password"
                  className="input"
                  placeholder={settings.mode === 'gemini' ? 'AIza...' : 'sk-...'}
                  value={settings.apiKey}
                  onChange={(e) => onUpdateSettings({ apiKey: e.target.value })}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label htmlFor="settings-model" className="field-label">
                    Model Name
                  </label>
                  <input
                    id="settings-model"
                    type="text"
                    className="input"
                    placeholder={settings.mode === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'}
                    value={settings.model}
                    onChange={(e) => onUpdateSettings({ model: e.target.value })}
                  />
                </div>
                <div>
                  <label htmlFor="settings-endpoint" className="field-label">
                    API Endpoint URL (Optional)
                  </label>
                  <input
                    id="settings-endpoint"
                    type="url"
                    className="input"
                    placeholder={
                      settings.mode === 'gemini'
                        ? 'Default Google Gemini endpoint'
                        : 'https://api.openai.com/v1/chat/completions'
                    }
                    value={settings.endpoint}
                    onChange={(e) => onUpdateSettings({ endpoint: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          <div>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ paddingLeft: 2 }}
              onClick={() => setShowPromptPreview((v) => !v)}
            >
              {showPromptPreview ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              {showPromptPreview ? 'Hide Taiwanese Mandarin Prompt Rules' : 'Inspect Taiwanese Mandarin Prompt Rules'}
            </button>
            {showPromptPreview && (
              <pre
                style={{
                  marginTop: 8,
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 11.5,
                  lineHeight: 1.55,
                  whiteSpace: 'pre-wrap',
                  color: 'var(--ink-secondary)',
                  maxHeight: 180,
                  overflowY: 'auto',
                }}
              >
                {buildTaiwaneseSystemPrompt()}
              </pre>
            )}
          </div>
        </section>

        {/* Taiwanese Speech Settings */}
        <section
          className="stack"
          style={{
            padding: 15,
            borderRadius: 14,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            gap: 9,
          }}
        >
          <div className="row-between">
            <div className="row" style={{ fontWeight: 700, fontSize: 15 }}>
              <Volume2 size={16} style={{ color: 'var(--accent-jade)' }} />
              Taiwanese Mandarin Speech (zh-TW)
            </div>
            <button
              type="button"
              className="btn btn-sm btn-soft"
              onClick={() =>
                speakTaiwaneseMandarin('你好，歡迎使用 LexiRead 中文練習臺灣華語閱讀。', settings.speechRate)
              }
            >
              Test Voice
            </button>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
            Detected voice: {getActiveTaiwanVoiceName()}
          </div>
          <div>
            <div className="row-between" style={{ marginBottom: 4 }}>
              <label htmlFor="settings-speech-rate" className="field-label" style={{ margin: 0 }}>
                Speech Rate
              </label>
              <span className="tag">{settings.speechRate.toFixed(2)}x</span>
            </div>
            <input
              id="settings-speech-rate"
              type="range"
              min={0.6}
              max={1.3}
              step={0.05}
              value={settings.speechRate}
              onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
            />
          </div>
        </section>

        {/* Local Storage & JSON Backup */}
        <section
          className="stack"
          style={{
            padding: 15,
            borderRadius: 14,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-subtle)',
            gap: 11,
          }}
        >
          <div className="row-between">
            <div className="row" style={{ fontWeight: 700, fontSize: 15 }}>
              <Database size={16} style={{ color: 'var(--accent-jade)' }} />
              Local Storage & Cross-Device Backup
            </div>
            <span className="tag tag-known">
              {storageEngine === 'indexeddb' ? 'IndexedDB Active' : 'localStorage Mode'}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--ink-muted)' }}>
            API keys stay only in this browser and are automatically excluded from exported JSON backups.
          </p>

          <div className="row-wrap" style={{ gap: 10 }}>
            <button
              type="button"
              id="settings-export-json"
              className="btn btn-sm btn-primary"
              onClick={onExportBackup}
            >
              <Download size={15} />
              Export JSON Backup
            </button>

            <button
              type="button"
              id="settings-import-json"
              className="btn btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} />
              Import JSON Backup
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            {!confirmReset ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={15} />
                Reset Starter Data
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-hard"
                onClick={() => {
                  onResetSeed();
                  setConfirmReset(false);
                }}
              >
                Confirm Reset All Data?
              </button>
            )}
          </div>

          {importError && (
            <div style={{ fontSize: 13, color: 'var(--status-hard)' }}>{importError}</div>
          )}
        </section>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
