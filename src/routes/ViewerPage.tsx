import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import { FileList } from "../components/FileList";
import { Header } from "../components/Header";
import { PreviewPane } from "../components/PreviewPane";
import {
    type ArtifactFile,
    type FileSortMode,
    parseShareSegment,
    pickDefaultPreview,
    sortFiles,
} from "../lib/artifact";
import { CheckIcon } from "../components/Icons";
import { Button } from "../components/Button";
import { UnavailableScreen } from "../components/UnavailableScreen";
import { UnlockDialog } from "../components/UnlockDialog";
import {
    defaultSidebarOpen,
    getSavedSidebarOpen,
    saveSidebarOpen,
} from "../lib/sidebar";
import { ProgressBarWithTimeout } from "../components/ProgressBar";
import { ErrorToast } from "../components/ErrorToast";
import { ArtifactProvider } from "../contexts/ArtifactProvider";
import { useArtifactActions, useArtifactState } from "../contexts/useArtifact";

interface ViewerPageProps {
    /** Mounted on the read-only `/s/<id>[.<shareToken>]/` share route. */
    shared?: boolean;
}

export default function ViewerPage({ shared = false }: ViewerPageProps) {
    const params = useParams();
    const [searchParams, setSearchParams] = useSearchParams();
    const { id, shareToken } = shared
        ? parseShareSegment(params.seg ?? "")
        : { id: params.id ?? "", shareToken: null };
    // The route's path is what we fetch; what we *render* comes from the
    // listing itself (ArtifactProvider's `subPath`), so a folder navigation
    // can never pair the new path with the previous folder's file names.
    const routePath = params["*"] ?? "";
    // A share link is read-only: an owner token in its query is ignored.
    const token = shared ? null : searchParams.get("token");

    // Locking and unlocking both end with this browser holding a fresh,
    // valid token, so it's folded into the URL immediately - ArtifactProvider's
    // fetch effect then refetches the listing with it and canModify flips
    // to true.
    const onTokenChange = (newToken: string) => {
        setSearchParams(
            (current) => {
                const next = new URLSearchParams(current);
                next.set("token", newToken);
                return next;
            },
            { replace: true },
        );
    };

    return (
        <ArtifactProvider
            // A fresh provider per artifact, so nothing derived from the
            // previous one (listing, owner share token) leaks into the next
            // artifact's links while it loads.
            key={id}
            id={id}
            routePath={routePath}
            token={token}
            shareToken={shareToken}
            readOnly={shared}
            onTokenChange={onTokenChange}
        >
            <ViewerPageContent />
        </ArtifactProvider>
    );
}

function ViewerPageContent() {
    const [searchParams, setSearchParams] = useSearchParams();
    const { id, listing, loadError, actionError, deleted, readOnly } =
        useArtifactState();
    const [unlockOpen, setUnlockOpen] = useState(false);
    const { reportError } = useArtifactActions();
    // An explicit toggle is remembered across visits; until there is one,
    // the default follows the layout (open beside the preview, closed when
    // stacked on narrow screens).
    const [fileListOpen, setFileListOpen] = useState(
        () => getSavedSidebarOpen() ?? defaultSidebarOpen(window.innerWidth),
    );
    const toggleFileList = () => {
        const next = !fileListOpen;
        saveSidebarOpen(next);
        setFileListOpen(next);
    };
    const [sortMode, setSortMode] = useState<FileSortMode>("newest");
    const selectedFromQuery = searchParams.get("file");

    const setFileQueryParam = (name: string | null, replace = true) => {
        setSearchParams(
            (current) => {
                const next = new URLSearchParams(current);
                if (name === null) {
                    next.delete("file");
                } else {
                    next.set("file", name);
                }
                return next;
            },
            { replace },
        );
    };

    useEffect(() => {
        const artifactName = listing?.label || id;
        document.title = `${artifactName} · Drop Share`;
    }, [listing?.label, id]);

    useEffect(() => {
        // Only crossing the breakpoint re-applies the layout default (and
        // only when nothing was saved) - an ordinary resize never overrides
        // the viewer's own choice.
        let wide = defaultSidebarOpen(window.innerWidth);
        const handleResize = () => {
            const nextWide = defaultSidebarOpen(window.innerWidth);
            if (nextWide === wide) return;
            wide = nextWide;
            if (getSavedSidebarOpen() === null) setFileListOpen(nextWide);
        };

        window.addEventListener("resize", handleResize);
        return () => {
            window.removeEventListener("resize", handleResize);
        };
    }, []);

    if (deleted) {
        return (
            <main
                role="status"
                className="grid min-h-dvh place-items-center bg-grid p-8"
            >
                <section className="crop-marks flex w-full max-w-md flex-col gap-y-5 border border-edge-strong bg-surface p-8 text-center">
                    <div className="mx-auto grid size-12 place-items-center border border-edge-strong bg-panel text-brand">
                        <CheckIcon className="size-5" />
                    </div>
                    <h1 className="text-2xl font-medium tracking-tight text-heading">
                        Artifact deleted
                    </h1>
                    <p className="text-body">
                        The artifact was permanently deleted. You'll be
                        redirected home shortly.
                    </p>

                    <ProgressBarWithTimeout
                        timeout={3000}
                        direction="backward"
                    />
                </section>
            </main>
        );
    }

    if (loadError !== null) {
        return (
            <>
                <UnavailableScreen
                    title="Artifact unavailable"
                    message={loadError}
                >
                    {/* A private artifact 404s exactly like a missing one,
                        so its owner (e.g. on a new device) gets a way in
                        from here. A share link is view-only: no unlock. */}
                    {!readOnly && (
                        <Button size="sm" onClick={() => setUnlockOpen(true)}>
                            I own this — unlock with password
                        </Button>
                    )}
                </UnavailableScreen>
                {unlockOpen && (
                    <UnlockDialog onClose={() => setUnlockOpen(false)} />
                )}
                {actionError !== null && (
                    <ErrorToast
                        message={actionError}
                        onClose={() => reportError(null)}
                    />
                )}
            </>
        );
    }

    if (listing === null) {
        return (
            <main className="grid min-h-dvh place-items-center bg-grid p-6">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-body">
                    Loading…
                </p>
            </main>
        );
    }

    const files = sortFiles(listing.files, sortMode);
    const selectedFromFiles =
        selectedFromQuery !== null
            ? files.find(
                  (file) => file.name === selectedFromQuery && file.previewable,
              )
            : undefined;
    const selected: ArtifactFile | null =
        selectedFromFiles ?? pickDefaultPreview(files);
    const directories = listing.directories.slice().sort();

    return (
        <div className="flex h-dvh flex-col">
            <Header />

            <div
                className={`grid min-h-0 flex-1 transition-[grid-template-columns,grid-template-rows] duration-200 ease-out max-md:grid-rows-[auto_1fr] ${
                    fileListOpen
                        ? "md:grid-cols-[280px_1fr]"
                        : "md:grid-cols-[36px_1fr]"
                }`}
            >
                <FileList
                    files={files}
                    directories={directories}
                    activeName={selected?.name ?? null}
                    sortMode={sortMode}
                    onSortModeChange={setSortMode}
                    onPreview={(file) => setFileQueryParam(file.name, false)}
                    open={fileListOpen}
                />
                <PreviewPane
                    files={files}
                    selected={selected}
                    sidebarOpen={fileListOpen}
                    onToggle={toggleFileList}
                />
            </div>

            {actionError !== null && (
                <ErrorToast
                    message={actionError}
                    onClose={() => reportError(null)}
                />
            )}
        </div>
    );
}
