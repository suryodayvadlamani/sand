'use client';

import { cleanDocumentText, PREPARATION_LIMITS } from '@sanvad/domain';
import { Upload } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Label, Textarea } from '@/components/ui/field';
import { readResume, RESUME_FILE_TYPES, ResumeFileError } from '@/lib/read-resume';

export type ResumeText = { title: string; text: string };

/** Takes a resume as a file or pasted text and hands over its text. */
export function ResumeUpload({
  onResume,
  busy,
  busyLabel,
  disabled = false,
  children,
}: {
  /** Saves the text. Errors are the caller's to show. */
  onResume: (resume: ResumeText) => Promise<void>;
  busy: boolean;
  busyLabel: string;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const textId = useId();
  const file = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const working = busy || reading;

  const pick = async (picked: File): Promise<void> => {
    setProblem(null);
    setReading(true);
    try {
      await onResume(await readResume(picked));
    } catch (error) {
      if (!(error instanceof ResumeFileError)) throw error;
      setProblem(error.message);
    } finally {
      setReading(false);
    }
  };
  const submitPasted = async (): Promise<void> => {
    await onResume({ title: 'Pasted resume', text: cleanDocumentText(pasted) });
    setPasted('');
    setPasting(false);
  };

  return (
    <div className="space-y-4">
      {children}
      <div className="flex flex-wrap gap-2">
        <input
          ref={file}
          type="file"
          accept={RESUME_FILE_TYPES}
          aria-label="Resume file"
          className="hidden"
          onChange={(event) => {
            const [picked] = event.target.files ?? [];
            // Lets the same file be picked again after a problem.
            event.target.value = '';
            if (picked) void pick(picked);
          }}
        />
        <Button disabled={disabled || working} onClick={() => file.current?.click()}>
          <Upload aria-hidden /> Upload resume
        </Button>
        <Button
          variant="outline"
          aria-expanded={pasting}
          disabled={disabled || working}
          onClick={() => setPasting(!pasting)}
        >
          Paste text instead
        </Button>
      </div>
      {pasting && (
        <div>
          <Label htmlFor={textId}>Resume text</Label>
          <Textarea
            id={textId}
            rows={8}
            value={pasted}
            maxLength={PREPARATION_LIMITS.resumeMaxChars}
            onChange={(event) => setPasted(event.target.value)}
          />
          <Button
            size="sm"
            className="mt-2"
            disabled={
              disabled || working || pasted.trim().length < PREPARATION_LIMITS.resumeMinChars
            }
            onClick={() => void submitPasted()}
          >
            Use this text
          </Button>
        </div>
      )}
      {working && (
        <p role="status" className="text-sm text-muted-foreground">
          {busyLabel}
        </p>
      )}
      {problem && <Alert tone="error">{problem}</Alert>}
    </div>
  );
}
