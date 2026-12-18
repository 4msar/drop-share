import { memo, useState } from "react";
import { CheckIcon, CopyIcon } from "../Icons";

interface TerminalRow {
    label: string;
    command: string;
}

function CopyButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <button
            type="button"
            aria-label={copied ? "Copied" : `Copy command: ${text}`}
            title="Copy"
            onClick={() => {
                void navigator.clipboard?.writeText(text).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1400);
                });
            }}
            className="grid size-8 shrink-0 cursor-pointer place-items-center text-ink-muted transition-colors hover:text-ink-text focus-visible:text-ink-text focus-visible:outline-1 focus-visible:outline-brand"
        >
            {copied ? (
                <CheckIcon className="size-4 text-brand" />
            ) : (
                <CopyIcon className="size-4" />
            )}
        </button>
    );
}

export const Terminal = memo(function Terminal({
    rows,
}: {
    rows: TerminalRow[];
}) {
    return (
        <div className="bg-ink font-mono text-[13px] text-ink-text sm:text-sm">
            {rows.map((row, index) => (
                <div
                    key={row.command}
                    className={`flex items-center gap-4 px-4 py-4 sm:px-6 sm:py-5 ${
                        index > 0 ? "border-t border-dashed border-white/12" : ""
                    }`}
                >
                    <span className="hidden w-24 shrink-0 text-ink-muted sm:block">
                        {row.label}
                    </span>
                    <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
                        <span className="mr-2 text-brand select-none">$</span>
                        {row.command}
                    </code>
                    <CopyButton text={row.command} />
                </div>
            ))}
        </div>
    );
});
