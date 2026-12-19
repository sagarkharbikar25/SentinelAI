'use client';

import React, { useState, useEffect } from 'react';
import { ShieldAlertSvg, ShieldCheckSvg } from '@/components/icons/SvgIcons';
import { respondToPrompt } from '@/lib/daemon';

export interface PromptAction {
  id: string;
  agentId: string;
  actionType: string;
  targetPath: string;
  riskScore: number;
  riskCategory: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  reasonCode: string;
  explanation: string;
  fileContext?: {
    size?: string;
    isGitTracked?: boolean;
    lastModified?: string;
    inScope?: boolean;
  };
}

interface PermissionPromptDialogProps {
  prompt: PromptAction | null;
  onClose: () => void;
  onDecisionApplied?: (outcome: string) => void;
}

export default function PermissionPromptDialog({
  prompt,
  onClose,
  onDecisionApplied,
}: PermissionPromptDialogProps) {
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!prompt) return;
    setTimeLeft(30);

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleDecision('BLOCK');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        handleDecision('BLOCK');
      } else if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleDecision('ALLOW');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [prompt]);

  if (!prompt) return null;

  const handleDecision = async (choice: 'ALLOW' | 'BLOCK') => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await respondToPrompt(prompt.id, choice);
      if (onDecisionApplied) onDecisionApplied(choice);
      onClose();
    } catch {
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const riskBadgeClass =
    prompt.riskCategory === 'CRITICAL' || prompt.riskCategory === 'HIGH'
      ? 'bg-critical-soft text-critical-ink'
      : prompt.riskCategory === 'MEDIUM'
      ? 'bg-caution-soft text-caution-ink'
      : 'bg-safe-soft text-safe-ink';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="prompt-title"
        className="w-full max-w-md rounded-card bg-surface border border-line overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlertSvg className="size-4 text-brand shrink-0" />
            <h3 id="prompt-title" className="text-sm font-semibold text-ink-1 truncate">
              Action requires confirmation
            </h3>
          </div>
          <span
            className={`text-[11px] font-mono tabular-nums px-2 py-0.5 rounded bg-well border border-line shrink-0 ${
              timeLeft <= 10 ? 'text-critical-ink font-medium' : 'text-ink-2'
            }`}
          >
            Auto-deny in {timeLeft}s
          </span>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs">
          <div className="space-y-2.5 font-mono">
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-3">Agent</span>
              <span className="text-ink-1 font-medium truncate">{prompt.agentId}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-3">Operation</span>
              <span className="px-2 py-0.5 rounded bg-critical-soft text-critical-ink text-[11px] font-medium">
                {prompt.actionType}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-3">Target</span>
              <span className="text-ink-1 truncate max-w-[260px]" title={prompt.targetPath}>
                {prompt.targetPath}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-3">Risk score</span>
              <span className={`px-2 py-0.5 rounded text-[11px] font-medium tabular-nums ${riskBadgeClass}`}>
                {prompt.riskScore} / 100 ({prompt.riskCategory})
              </span>
            </div>
          </div>

          <p className="text-xs text-ink-2 leading-relaxed pt-2 border-t border-line text-pretty">
            {prompt.explanation}
          </p>

          {/* Countdown rail */}
          <div className="h-[2px] w-full bg-well rounded-full overflow-hidden">
            <div
              className={`h-full origin-left transition-transform duration-1000 ease-linear ${
                timeLeft <= 10 ? 'bg-critical' : 'bg-caution'
              }`}
              style={{ transform: `scaleX(${timeLeft / 30})` }}
            />
          </div>

          {/* Actions: Deny is primary fail-closed */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              onClick={() => handleDecision('ALLOW')}
              disabled={submitting}
              className="h-9 px-3.5 rounded-lg bg-well hover:bg-line text-ink-1 text-xs font-medium border border-line transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <ShieldCheckSvg className="size-3.5 text-safe-ink" />
              <span>Allow once</span>
              <span className="keycap">Ctrl+A</span>
            </button>

            <button
              onClick={() => handleDecision('BLOCK')}
              disabled={submitting}
              autoFocus
              className="h-9 px-4 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              <span>Deny action</span>
              <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-black/25 text-white/90">
                Esc
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
