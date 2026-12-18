import { memo, type ReactNode } from "react";
import { FileIcon, FolderIcon, LockIcon } from "../Icons";

function Cell({
    title,
    body,
    children,
    className = "",
}: {
    title: string;
    body: string;
    children: ReactNode;
    className?: string;
}) {
    return (
        <article
            className={`flex flex-col gap-6 border-edge p-6 sm:p-8 ${className}`}
        >
            <div className="max-w-md">
                <h3 className="text-lg font-medium tracking-tight text-heading">
                    {title}
                </h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-pretty">
                    {body}
                </p>
            </div>
            <div className="mt-auto">{children}</div>
        </article>
    );
}

function InPlaceVignette({ host }: { host: string }) {
    const lines: [string, string][] = [
        ["Mon", "created"],
        ["Tue", "updated"],
        ["Fri", "updated"],
    ];
    return (
        <div className="border border-edge bg-panel font-mono text-xs sm:text-[13px]">
            <div className="flex items-center gap-2 border-b border-edge px-4 py-2.5 text-heading">
                <span className="size-1.5 rounded-full bg-brand" />
                <span className="truncate">{host}/a/01JFK3QW…/</span>
            </div>
            <ol className="divide-y divide-dashed divide-edge">
                {lines.map(([day, verb]) => (
                    <li
                        key={day}
                        className="flex items-center gap-4 px-4 py-2 tabular-nums"
                    >
                        <span className="w-8 text-body/70">{day}</span>
                        <span className="text-body">
                            <span className="text-brand">$</span> drop-share
                            update ./dist
                        </span>
                        <span className="ml-auto text-heading">{verb}</span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

function LockVignette() {
    return (
        <div className="flex flex-col gap-2 border border-edge bg-panel p-4">
            <div className="flex h-10 items-center gap-3 border border-edge-strong bg-surface px-3">
                <LockIcon className="size-4 text-brand" />
                <span className="font-mono text-sm tracking-[0.3em] text-heading">
                    ••••••••••
                </span>
            </div>
            <p className="font-mono text-[11px] text-body">
                sent: sha1(id:password) — never the password
            </p>
        </div>
    );
}

function ShareVignette({ host }: { host: string }) {
    return (
        <div className="flex flex-col gap-2 font-mono text-xs">
            <div className="flex items-center justify-between gap-2 border border-edge bg-panel px-3 py-2.5">
                <span className="truncate text-heading">
                    {host}/s/01JFK3QW.9f2c…/
                </span>
                <span className="shrink-0 border border-edge-strong px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                    View only
                </span>
            </div>
            <div className="flex items-center justify-between gap-2 border border-dashed border-edge px-3 py-2.5 text-body/70">
                <span className="truncate">{host}/a/01JFK3QW…/</span>
                <span className="shrink-0">404</span>
            </div>
        </div>
    );
}

function PreviewVignette() {
    const tree = [
        { name: "assets", folder: true, active: false },
        { name: "index.html", folder: false, active: true },
        { name: "README.md", folder: false, active: false },
        { name: "report.pdf", folder: false, active: false },
    ];
    return (
        <div className="grid grid-cols-[minmax(0,10rem)_1fr] border border-edge bg-panel text-xs">
            <ul className="border-r border-edge p-2 font-mono">
                {tree.map((entry) => (
                    <li
                        key={entry.name}
                        className={`flex items-center gap-2 px-2 py-1.5 ${
                            entry.active
                                ? "bg-brand-soft text-brand"
                                : "text-body"
                        }`}
                    >
                        {entry.folder ? (
                            <FolderIcon className="size-3.5 shrink-0" />
                        ) : (
                            <FileIcon className="size-3.5 shrink-0" />
                        )}
                        <span className="truncate">{entry.name}</span>
                    </li>
                ))}
            </ul>
            <div className="flex flex-col gap-2 bg-surface p-4" aria-hidden>
                <div className="h-2.5 w-2/5 bg-heading/80" />
                <div className="h-1.5 w-full bg-edge-strong/70" />
                <div className="h-1.5 w-11/12 bg-edge-strong/70" />
                <div className="h-1.5 w-3/4 bg-edge-strong/70" />
                <div className="mt-2 grid grid-cols-3 gap-2">
                    <div className="aspect-[4/3] bg-brand-soft" />
                    <div className="aspect-[4/3] bg-edge" />
                    <div className="aspect-[4/3] bg-edge" />
                </div>
            </div>
        </div>
    );
}

const SPECS: [string, string][] = [
    ["10 MB", "per artifact"],
    ["2,000", "files per artifact"],
    ["0", "accounts needed"],
    ["File · ZIP · Folder", "upload modes"],
];

export const Features = memo(function Features() {
    const host = typeof window === "undefined" ? "" : window.location.host;
    return (
        <section id="features" aria-labelledby="features-title">
            <h2
                id="features-title"
                className="border-b border-edge bg-surface px-6 py-4 font-mono text-xs uppercase tracking-[0.14em] text-body sm:px-8"
            >
                How it works
            </h2>
            <div className="grid bg-surface md:grid-cols-5">
                <Cell
                    className="border-b md:col-span-3 md:border-r"
                    title="Links that stay put"
                    body="Upload a folder once with the CLI. Every later upload from that folder updates the same artifact, so the URL you shared keeps working."
                >
                    <InPlaceVignette host={host} />
                </Cell>
                <Cell
                    className="border-b md:col-span-2"
                    title="Lock it with a password"
                    body="Your password is hashed in the browser. Only a derived token reaches the server, and only its holder can edit or delete."
                >
                    <LockVignette />
                </Cell>
                <Cell
                    className="border-b md:col-span-2 md:border-r md:border-b-0"
                    title="Private, read-only links"
                    body="Make a locked artifact private. Anyone without the share link gets a plain 404."
                >
                    <ShareVignette host={host} />
                </Cell>
                <Cell
                    className="md:col-span-3"
                    title="Preview right in the browser"
                    body="HTML runs in a sandbox, Markdown renders, and images, PDFs and text open inline. ZIPs stay as they are or get extracted to browse."
                >
                    <PreviewVignette />
                </Cell>
            </div>
            <dl className="grid grid-cols-2 border-t border-edge bg-surface lg:grid-cols-4">
                {SPECS.map(([value, label], index) => (
                    <div
                        key={label}
                        className={`flex flex-col gap-1 border-edge px-6 py-5 sm:px-8 ${
                            index % 2 === 0 ? "border-r" : ""
                        } ${index < 2 ? "border-b lg:border-b-0" : ""} ${
                            index === 1 ? "lg:border-r" : ""
                        }`}
                    >
                        <dt className="order-2 font-mono text-[11px] uppercase tracking-[0.12em] text-body">
                            {label}
                        </dt>
                        <dd className="order-1 text-xl font-medium tracking-tight text-heading tabular-nums">
                            {value}
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
});
