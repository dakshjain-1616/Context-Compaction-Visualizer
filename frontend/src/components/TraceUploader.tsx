import { useState, useRef, type DragEvent } from 'react';

interface TraceUploaderProps {
  onUpload: (file: File, format: string) => Promise<void>;
}

const FORMATS = [
  { value: 'langsmith', label: 'LangSmith' },
  { value: 'opentelemetry', label: 'OpenTelemetry' },
  { value: 'agentops', label: 'AgentOps' },
  { value: 'custom', label: 'Custom JSON' },
];

export default function TraceUploader({ onUpload }: TraceUploaderProps) {
  const [format, setFormat] = useState('langsmith');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    if (!file.name.endsWith('.json')) {
      setError('Only .json files are supported');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      await onUpload(file, format);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => setDragOver(false);

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-lg font-semibold mb-4">Upload Trace</h2>

      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 mb-1">Trace Format</label>
        <select
          value={format}
          onChange={(e) => setFormat(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {FORMATS.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </div>

      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
          dragOver
            ? 'border-blue-500 bg-blue-50'
            : 'border-gray-300 hover:border-blue-400'
        }`}
      >
        {uploading ? (
          <div className="flex items-center justify-center gap-2">
            <div className="animate-spin h-5 w-5 border-2 border-blue-500 border-t-transparent rounded-full" />
            <span className="text-gray-600">Uploading...</span>
          </div>
        ) : (
          <>
            <p className="text-gray-600 mb-1">
              Drag and drop a trace JSON file here, or click to browse
            </p>
            <p className="text-sm text-gray-400">Supports .json files</p>
          </>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
      </div>

      {error && (
        <p className="mt-3 text-sm text-red-600">{error}</p>
      )}
    </div>
  );
}