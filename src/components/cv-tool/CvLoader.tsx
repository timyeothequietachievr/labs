"use client";

import { useState } from "react";

type Source = "notion" | "text" | "mdcv";
type Choice = { id: string; title: string };

const SOURCES: Array<{ id: Source; label: string }> = [
  { id: "notion", label: "Notion URL" },
  { id: "text", label: "Text file" },
  { id: "mdcv", label: ".mdcv file" },
];

export function CvLoader({
  notionUrl,
  onNotionUrl,
  busy,
  onBusy,
  onLoad,
}: {
  notionUrl: string;
  onNotionUrl: (url: string) => void;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onLoad: (text: string, message: string) => void;
}) {
  const [source, setSource] = useState<Source>("notion");
  const [files, setFiles] = useState<Record<"text" | "mdcv", File | null>>({
    text: null,
    mdcv: null,
  });
  const [choices, setChoices] = useState<Choice[]>([]);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const file = source === "notion" ? null : files[source];
  const ready =
    source === "notion"
      ? Boolean(notionUrl.trim()) && (!choices.length || Boolean(selected))
      : Boolean(file);

  async function load() {
    if (busy || !ready) return;
    setError("");
    setLoading(true);
    onBusy(true);
    try {
      if (source === "notion") {
        const res = await fetch("/api/cv-tool/fetch-cv", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: notionUrl.trim(),
            ...(selected ? { pageId: selected } : {}),
          }),
        });
        const data = (await res.json()) as {
          text?: string;
          title?: string;
          choices?: Choice[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Could not load the CV from Notion.");
        if (data.choices?.length) {
          setChoices(data.choices);
          setSelected("");
          return;
        }
        if (!data.text?.trim()) throw new Error("No CV text was found in Notion.");
        onLoad(data.text, `Loaded ${data.title || "CV"} from Notion into CV: Original.`);
      } else if (file) {
        const extensions = source === "mdcv" ? [".mdcv"] : [".txt", ".md", ".markdown"];
        const name = file.name.toLowerCase();
        if (!extensions.some((extension) => name.endsWith(extension))) {
          throw new Error(
            source === "mdcv" ? "Choose a .mdcv file." : "Choose a .txt or .md text file.",
          );
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error("Choose a CV file smaller than 5 MB.");
        }
        const text = await file.text();
        if (!text.trim()) throw new Error("That file is empty. Choose a file that contains a CV.");
        if (text.includes("\u0000")) {
          throw new Error("That file does not contain readable text.");
        }
        onLoad(text, `Loaded ${file.name} into CV: Original.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the CV.");
    } finally {
      setLoading(false);
      onBusy(false);
    }
  }

  return (
    <form
      className="shrink-0 border-b border-paper-200 px-3 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        void load();
      }}
    >
      <div className="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="CV source">
        {SOURCES.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={source === option.id}
            disabled={busy}
            onClick={() => {
              setSource(option.id);
              setError("");
            }}
            className={`rounded-[4px] border px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
              source === option.id
                ? "border-charcoal bg-charcoal text-white"
                : "border-paper-200 bg-white text-charcoal hover:border-warm-500"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {source === "notion" ? (
          <input
            className="h-9 min-w-0 flex-1 rounded-[4px] border border-paper-200 bg-white px-2 text-sm"
            aria-label="Notion CV URL"
            value={notionUrl}
            disabled={busy}
            onChange={(event) => {
              onNotionUrl(event.target.value);
              setChoices([]);
              setSelected("");
              setError("");
            }}
            placeholder="Notion database or CV page URL"
          />
        ) : null}
        {(["text", "mdcv"] as const).map((kind) => (
          <input
            key={kind}
            className={source === kind ? "min-w-0 flex-1 self-center text-xs" : "hidden"}
            type="file"
            aria-label={kind === "mdcv" ? "Upload a .mdcv CV" : "Upload a text CV"}
            accept={kind === "mdcv" ? ".mdcv" : ".txt,.md,.markdown,text/plain,text/markdown"}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.files?.[0] || null;
              setFiles((current) => ({ ...current, [kind]: next }));
              setError("");
            }}
          />
        ))}
        <button
          type="submit"
          className="h-9 shrink-0 rounded-[4px] border border-charcoal px-2 text-sm font-semibold disabled:opacity-50"
          disabled={busy || !ready}
        >
          {loading ? "Loading…" : "Load CV"}
        </button>
      </div>
      {source === "notion" && choices.length ? (
        <label className="mt-2 block text-xs text-warm-700">
          This Notion database contains several CVs. Choose one, then click Load CV.
          <select
            className="mt-1 block h-9 w-full rounded-[4px] border border-paper-200 bg-white px-2 text-sm text-charcoal"
            aria-label="Choose a CV from Notion"
            value={selected}
            disabled={busy}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value="">Choose a CV</option>
            {choices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.title}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {error ? (
        <p className="mt-2 text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
