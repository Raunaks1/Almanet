import React, { useRef, useState } from 'react';
import { BadgeCheck, FileText, Upload, X } from 'lucide-react';
import { formatFileSize } from '../../lib/idDocuments';
import { cx } from '../ui/internal';
import styles from './IdDocumentUpload.module.css';

export interface IdDocumentUploadProps {
  /** Currently selected file (not yet uploaded). */
  file: File | null;
  onFileChange: (file: File | null) => void;
  /** True when a document is already stored on the profile. */
  existing?: boolean;
  disabled?: boolean;
  hint?: string;
  inputId?: string;
}

/**
 * Presentational picker for a verification document. Validation and uploading
 * stay with the parent so the same control works in the profile editor (saved
 * with the form) and in the dashboard modal (uploaded immediately).
 */
export const IdDocumentUpload: React.FC<IdDocumentUploadProps> = ({
  file,
  onFileChange,
  existing = false,
  disabled = false,
  hint,
  inputId = 'id-document-input',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const pick = (files: FileList | null) => {
    const next = files?.[0] ?? null;
    // Reset the native input so re-choosing the same file still fires `change`.
    if (inputRef.current) inputRef.current.value = '';
    if (next) onFileChange(next);
  };

  return (
    <div className={styles.wrapper}>
      <p className={styles.hint}>
        {hint ??
          (existing
            ? 'A document is already on file. Upload a new file to replace it.'
            : 'Upload a government ID or graduation certificate so an admin can verify your account.')}
      </p>

      <div
        className={cx(styles.dropzone, dragging && styles.dropzoneOver, disabled && styles.disabled)}
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) pick(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className={styles.input}
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          disabled={disabled}
          aria-label="Choose ID document"
          onChange={(e) => pick(e.target.files)}
        />
        <Upload size={18} strokeWidth={1.75} className={styles.icon} aria-hidden="true" />
        <span className={styles.title}>Drop a file here, or browse</span>
        <span className={styles.sub}>PDF, JPG, PNG · max 10 MB</span>
      </div>

      {file ? (
        <div className={styles.fileRow}>
          <FileText size={16} strokeWidth={1.75} className={styles.fileIcon} aria-hidden="true" />
          <span className={styles.fileBody}>
            <span className={styles.fileName} title={file.name}>
              {file.name}
            </span>
            <span className={styles.fileSize}>{formatFileSize(file.size)}</span>
          </span>
          <button
            type="button"
            className={styles.remove}
            aria-label={`Remove ${file.name}`}
            disabled={disabled}
            onClick={() => onFileChange(null)}
          >
            <X size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : existing ? (
        <p className={styles.onFile}>
          <BadgeCheck size={15} strokeWidth={1.75} aria-hidden="true" /> ID document on file
        </p>
      ) : null}
    </div>
  );
};
