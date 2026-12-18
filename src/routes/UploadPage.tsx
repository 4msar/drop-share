import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "../components/Button";
import { ProgressBar } from "../components/ProgressBar";
import { RecentDrawer } from "../components/RecentDrawer";
import { formatBytes } from "../lib/format";
import {
    type Selection,
    type UploadMode,
    filesFromDataTransfer,
    filesFromDirectoryInput,
    filesFromFileList,
    pickMode,
    uploadArtifact,
    validateSelection,
} from "../lib/upload";
import { Footer } from "../components/Footer";
import { CheckIcon, GithubIcon, UploadIcon } from "../components/Icons";
import { Features } from "../components/home/Features";
import { Terminal } from "../components/home/Terminal";

type Status =
    "idle" | "ready" | "zip-choice" | "uploading" | "success" | "error";

const DIRECTORY_INPUT_PROPS = {
    webkitdirectory: "true",
    directory: "true",
} as Record<string, string>;

const REDIRECT_DELAY_MS = 900;
const CLI_ROWS = [
    { label: "Upload", command: "npx drop-and-share upload ./dist" },
    { label: "Update", command: "npx drop-and-share update ./dist" },
];

const CORNERS = [
    ["top-0 left-0 border-t-2 border-l-2", "-translate-x-2 -translate-y-2"],
    ["top-0 right-0 border-t-2 border-r-2", "translate-x-2 -translate-y-2"],
    ["bottom-0 left-0 border-b-2 border-l-2", "-translate-x-2 translate-y-2"],
    ["bottom-0 right-0 border-b-2 border-r-2", "translate-x-2 translate-y-2"],
];

const EASE_OUT = "ease-[cubic-bezier(0.16,1,0.3,1)]";

/** Hover/drag decoration for the drop box: tinted grid, inner frame, and corner brackets that lock on. */
function BoxFrame({ active }: { active: boolean }) {
    const reveal = active
        ? "opacity-100"
        : "opacity-0 group-hover/box:opacity-100";
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
        >
            <div
                className={`absolute inset-0 bg-grid [--grid:var(--brand-soft)] transition-opacity duration-500 ease-out ${reveal}`}
            />
            <div
                className={`absolute inset-3 border border-brand-edge/60 transition-[opacity,scale] duration-500 sm:inset-4 ${EASE_OUT} ${reveal} ${
                    active ? "" : "scale-[0.985] group-hover/box:scale-100"
                }`}
            />
            <div className="absolute inset-3 sm:inset-4">
                {CORNERS.map(([position, offset]) => (
                    <span
                        key={position}
                        className={`absolute size-5 border-brand transition-[opacity,translate] duration-500 ${EASE_OUT} ${position} ${reveal} ${
                            active
                                ? ""
                                : `${offset} group-hover/box:translate-0`
                        }`}
                    />
                ))}
            </div>
        </div>
    );
}

export default function UploadPage() {
    const navigate = useNavigate();
    const [status, setStatus] = useState<Status>("idle");
    const [selection, setSelection] = useState<Selection | null>(null);
    const [errorMessage, setErrorMessage] = useState("");
    const [progress, setProgress] = useState(0);
    const [resultUrl, setResultUrl] = useState("");
    const [dragActive, setDragActive] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const folderInputRef = useRef<HTMLInputElement>(null);

    const handleSelection = useCallback((next: Selection) => {
        setSelection(next);
        setResultUrl("");
        const validationError = validateSelection(next);
        if (validationError) {
            setStatus("error");
            setErrorMessage(validationError);
            return;
        }
        setErrorMessage("");
        const mode = pickMode(next);
        setStatus(mode === "zip-choice" ? "zip-choice" : "ready");
    }, []);

    const startUpload = useCallback(
        async (mode: UploadMode) => {
            if (!selection) return;
            setStatus("uploading");
            setProgress(0);
            try {
                const result = await uploadArtifact(
                    mode,
                    selection.files,
                    setProgress,
                );
                setResultUrl(result.url);
                setStatus("success");
                // The viewer is a client route now, so this is an in-app transition
                // rather than a full document load.
                window.setTimeout(
                    () => void navigate(result.url),
                    REDIRECT_DELAY_MS,
                );
            } catch (error) {
                setStatus("error");
                setErrorMessage(
                    error instanceof Error ? error.message : "Upload failed",
                );
            }
        },
        [selection, navigate],
    );

    const reset = useCallback(() => {
        setStatus("idle");
        setSelection(null);
        setErrorMessage("");
        setProgress(0);
        setResultUrl("");
        if (fileInputRef.current) fileInputRef.current.value = "";
        if (folderInputRef.current) folderInputRef.current.value = "";
    }, []);

    const onDrop = useCallback(
        (event: React.DragEvent<HTMLElement>) => {
            event.preventDefault();
            setDragActive(false);
            if (status === "uploading") return;
            void filesFromDataTransfer(event.dataTransfer.items).then(
                handleSelection,
            );
        },
        [handleSelection, status],
    );

    const totalSize = selection
        ? selection.files.reduce((sum, f) => sum + f.file.size, 0)
        : 0;
    const modeForReady = selection ? pickMode(selection) : null;

    const busy = status === "uploading";
    const idle = status === "idle";

    useEffect(() => {
        const prefetch = () => void import("./ViewerPage");
        if (typeof window.requestIdleCallback === "function") {
            const handle = window.requestIdleCallback(prefetch, {
                timeout: 3000,
            });
            return () => window.cancelIdleCallback(handle);
        }
        const handle = window.setTimeout(prefetch, 1500);
        return () => window.clearTimeout(handle);
    }, []);

    return (
        <div className="min-h-dvh bg-grid">
            <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col border-edge md:border-x">
                <nav className="flex h-16 items-center justify-between border-b border-edge bg-surface px-5 sm:px-8">
                    <a
                        href="/"
                        className="flex items-center gap-2.5 text-heading no-underline"
                        title={`v${__APP_VERSION__}`}
                    >
                        <img src="/logo.svg" alt="" className="size-7" />
                        <span className="text-[17px] font-semibold tracking-tight">
                            Drop Share
                        </span>
                    </a>
                    <div className="flex items-center gap-1 font-mono text-[13px] sm:gap-2">
                        <a
                            href="#features"
                            className="hidden px-3 py-2 text-body no-underline transition-colors hover:text-heading sm:block"
                        >
                            Features
                        </a>
                        <a
                            href="#cli"
                            className="hidden px-3 py-2 text-body no-underline transition-colors hover:text-heading sm:block"
                        >
                            CLI
                        </a>
                        <a
                            href="https://github.com/4msar/drop-share"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 px-3 py-2 text-body no-underline transition-colors hover:text-heading"
                        >
                            <GithubIcon className="size-4" />
                            <span className="hidden sm:inline">GitHub</span>
                        </a>
                    </div>
                </nav>

                <main className="flex flex-1 flex-col">
                    <section className="px-5 pt-14 pb-16 sm:px-8 sm:pt-20 sm:pb-20">
                        <div className="mx-auto max-w-3xl text-center">
                            <h1 className="text-[40px] leading-[1.02] font-medium tracking-[-0.035em] text-balance text-heading sm:text-6xl">
                                Drop it here. Share the link.
                            </h1>
                            <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-pretty">
                                Files, ZIPs and whole folders become a public
                                URL in seconds. No account, no setup, and you
                                can lock it with a password when it matters.
                            </p>
                        </div>

                        <div
                            className={`group/box crop-marks mx-auto mt-12 w-full max-w-4xl sm:mt-14 ${
                                dragActive
                                    ? "[--crop-reach:28px]"
                                    : idle
                                      ? "hover:[--crop-reach:22px] hover:[--crop-color:var(--brand-edge)]"
                                      : ""
                            }`}
                            style={
                                dragActive
                                    ? ({
                                          "--crop-color": "var(--brand)",
                                      } as React.CSSProperties)
                                    : undefined
                            }
                        >
                            <div
                                className={`relative isolate flex min-h-[340px] items-center justify-center border p-6 transition-colors duration-200 sm:min-h-[400px] sm:p-10 ${
                                    dragActive
                                        ? "border-solid border-brand bg-brand-soft"
                                        : "border-dashed border-edge-strong bg-surface"
                                } ${
                                    idle
                                        ? "cursor-pointer hover:border-solid hover:border-brand-edge focus-visible:border-solid focus-visible:border-brand focus-visible:outline-none"
                                        : ""
                                }`}
                                onDragOver={(event) => {
                                    event.preventDefault();
                                    if (!busy) setDragActive(true);
                                }}
                                onDragLeave={(event) => {
                                    if (
                                        !event.currentTarget.contains(
                                            event.relatedTarget as Node | null,
                                        )
                                    )
                                        setDragActive(false);
                                }}
                                onDrop={onDrop}
                                {...(idle && {
                                    role: "button",
                                    tabIndex: 0,
                                    "aria-label":
                                        "Drop files or a folder here, or activate to choose files",
                                    onClick: () =>
                                        fileInputRef.current?.click(),
                                    onKeyDown: (
                                        event: React.KeyboardEvent<HTMLDivElement>,
                                    ) => {
                                        if (
                                            event.target ===
                                                event.currentTarget &&
                                            (event.key === "Enter" ||
                                                event.key === " ")
                                        ) {
                                            event.preventDefault();
                                            fileInputRef.current?.click();
                                        }
                                    },
                                })}
                            >
                                {idle && <BoxFrame active={dragActive} />}
                                {status === "idle" && (
                                    <div className="flex max-w-md flex-col items-center p-3 text-center">
                                        <div
                                            className={`mb-6 grid size-14 place-items-center border transition-[color,background-color,border-color,transform] duration-300 ease-out ${
                                                dragActive
                                                    ? "border-brand bg-brand text-on-brand"
                                                    : "border-edge-strong bg-panel text-brand group-hover/box:border-brand-edge group-hover/box:-translate-y-0.5"
                                            }`}
                                        >
                                            <UploadIcon className="size-6" />
                                        </div>
                                        <h2 className="text-2xl font-medium tracking-tight text-heading sm:text-[28px]">
                                            Drop files, ZIPs, or folders here
                                        </h2>
                                        <p className="mt-2 mb-8 text-body">
                                            or choose from your device
                                        </p>
                                        <div className="flex flex-wrap justify-center gap-3">
                                            <Button
                                                variant="primary"
                                                size="lg"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    fileInputRef.current?.click();
                                                }}
                                            >
                                                Choose Files
                                            </Button>
                                            <Button
                                                size="lg"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    folderInputRef.current?.click();
                                                }}
                                            >
                                                Choose Folder
                                            </Button>
                                        </div>
                                        <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.12em] text-body">
                                            Maximum file size: 10 MB
                                        </p>
                                    </div>
                                )}

                                {selection && status !== "idle" && (
                                    <div
                                        className="w-full max-w-md text-center"
                                        aria-live="polite"
                                    >
                                        <p className="mb-6 font-mono text-[13px] text-body tabular-nums">
                                            <strong className="font-medium text-heading">
                                                {selection.files.length}
                                            </strong>{" "}
                                            file
                                            {selection.files.length === 1
                                                ? ""
                                                : "s"}{" "}
                                            selected · {formatBytes(totalSize)}
                                        </p>

                                        {status === "zip-choice" && (
                                            <div>
                                                <p className="mb-5 text-lg text-heading">
                                                    How do you want to upload
                                                    this ZIP?
                                                </p>
                                                <div className="flex flex-wrap justify-center gap-3">
                                                    <Button
                                                        variant="primary"
                                                        size="lg"
                                                        onClick={() =>
                                                            void startUpload(
                                                                "zip",
                                                            )
                                                        }
                                                    >
                                                        Upload ZIP
                                                    </Button>
                                                    <Button
                                                        size="lg"
                                                        onClick={() =>
                                                            void startUpload(
                                                                "zip-extract",
                                                            )
                                                        }
                                                    >
                                                        Extract &amp; Browse
                                                    </Button>
                                                </div>
                                                <Button
                                                    variant="link"
                                                    className="mt-4"
                                                    onClick={reset}
                                                >
                                                    Choose different files
                                                </Button>
                                            </div>
                                        )}

                                        {status === "ready" &&
                                            modeForReady &&
                                            modeForReady !== "zip-choice" && (
                                                <div className="flex flex-col items-center gap-3">
                                                    <Button
                                                        variant="primary"
                                                        size="lg"
                                                        className="min-w-44"
                                                        onClick={() =>
                                                            void startUpload(
                                                                modeForReady,
                                                            )
                                                        }
                                                    >
                                                        Upload
                                                    </Button>
                                                    <Button
                                                        variant="link"
                                                        onClick={reset}
                                                    >
                                                        Choose different files
                                                    </Button>
                                                </div>
                                            )}

                                        {status === "uploading" && (
                                            <ProgressBar value={progress} />
                                        )}

                                        {status === "success" && (
                                            <div
                                                className="text-heading"
                                                role="status"
                                            >
                                                <div
                                                    className="mx-auto mb-4 grid size-12 place-items-center bg-brand text-on-brand"
                                                    aria-hidden="true"
                                                >
                                                    <CheckIcon className="size-6" />
                                                </div>
                                                <p className="text-lg">
                                                    Upload complete.
                                                </p>
                                                <p className="mt-2 font-mono text-sm">
                                                    <a
                                                        className="break-all text-brand underline"
                                                        href={resultUrl}
                                                    >
                                                        {resultUrl}
                                                    </a>
                                                </p>
                                                <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.12em] text-body">
                                                    Redirecting…
                                                </p>
                                            </div>
                                        )}

                                        {status === "error" && (
                                            <div
                                                className="border border-red-500/40 bg-red-500/5 p-5 text-red-600 dark:text-red-400"
                                                role="alert"
                                            >
                                                <p>{errorMessage}</p>
                                                <Button
                                                    size="lg"
                                                    className="mt-4"
                                                    onClick={reset}
                                                >
                                                    Try again
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>

                    <section
                        id="cli"
                        aria-labelledby="cli-title"
                        className="border-t border-edge [contain-intrinsic-size:auto_220px] [content-visibility:auto]"
                    >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-edge bg-surface px-6 py-4 sm:px-8">
                            <h2
                                id="cli-title"
                                className="font-mono text-xs uppercase tracking-[0.14em] text-body"
                            >
                                From the terminal
                            </h2>
                            <p className="text-sm">
                                Run it again in the same folder to update the
                                same link.
                            </p>
                        </div>
                        <Terminal rows={CLI_ROWS} />
                    </section>

                    <div className="border-t border-edge [contain-intrinsic-size:auto_1100px] [content-visibility:auto]">
                        <Features />
                    </div>
                </main>

                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    hidden
                    aria-label="Choose files to upload"
                    onChange={(event) => {
                        const { files } = event.target;
                        if (files?.length) {
                            handleSelection({
                                files: filesFromFileList(files),
                                isFolder: false,
                            });
                        }
                        event.target.value = "";
                    }}
                />
                <input
                    ref={folderInputRef}
                    type="file"
                    multiple
                    hidden
                    aria-label="Choose a folder to upload"
                    {...DIRECTORY_INPUT_PROPS}
                    onChange={(event) => {
                        const { files } = event.target;
                        if (files?.length) {
                            handleSelection({
                                files: filesFromDirectoryInput(files),
                                isFolder: true,
                            });
                        }
                        event.target.value = "";
                    }}
                />

                <Footer />
            </div>
            <RecentDrawer />
        </div>
    );
}
