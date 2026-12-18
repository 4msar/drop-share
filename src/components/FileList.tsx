import { useRef, useState } from "react";
import { Link } from "react-router";
import type { ArtifactFile, FileSortMode } from "../lib/artifact";
import {
    deleteArtifactFile,
    fileUrl,
    parentPath,
    renameArtifactFile,
    uploadIntoArtifact,
    withToken,
} from "../lib/artifact";
import { FileActionsMenu } from "./FileActionsMenu";
import {
    type Selection,
    filesFromDataTransfer,
    filesFromFileList,
    validateSelection,
} from "../lib/upload";
import {
    ARCHIVE_EXTENSIONS,
    formatBytes,
    IMAGE_EXTENSIONS,
} from "../lib/format";
import { cn } from "../lib/utils";
import { useArtifactActions, useArtifactState } from "../contexts/useArtifact";
import {
    ArchiveIcon,
    ChevronIcon,
    FileIcon,
    FolderIcon,
    ImageIcon,
    ParentFolderIcon,
    PdfFileIcon,
    UploadIcon,
} from "./Icons";

/** A glyph hint for a file row in the viewer sidebar. Cosmetic only. */
function fileIcon(name: string) {
    const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase();

    if (IMAGE_EXTENSIONS.has(extension)) return <ImageIcon />;
    if (ARCHIVE_EXTENSIONS.has(extension)) return <ArchiveIcon />;
    if (extension === "pdf") return <PdfFileIcon />;
    return <FileIcon />;
}

const ROW =
    "flex h-9 items-center gap-2 rounded-md px-2.5 py-1 hover:bg-brand-soft " +
    "focus-within:bg-brand-soft transition-colors";
const NAME =
    "flex-1 truncate break-all text-xs no-underline hover:underline transition-colors";

const ADD_CORNERS = [
    "top-1 left-1 border-t border-l -translate-x-1 -translate-y-1",
    "top-1 right-1 border-t border-r translate-x-1 -translate-y-1",
    "bottom-1 left-1 border-b border-l -translate-x-1 translate-y-1",
    "bottom-1 right-1 border-b border-r translate-x-1 translate-y-1",
];

interface FileListProps {
    files: ArtifactFile[];
    directories: string[];
    activeName: string | null;
    sortMode: FileSortMode;
    onSortModeChange: (mode: FileSortMode) => void;
    onPreview: (file: ArtifactFile) => void;
    open: boolean;
}

export function FileList({
    files,
    directories,
    activeName,
    sortMode,
    onSortModeChange,
    onPreview,
    open,
}: FileListProps) {
    const {
        id,
        subPath,
        token,
        canModify,
        readOnly,
        viewerBasePath,
        fileBasePath,
    } = useArtifactState();
    const { reload, reportError } = useArtifactActions();
    const parent = parentPath(subPath);
    const [dragActive, setDragActive] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [deletingName, setDeletingName] = useState<string | null>(null);
    const [renamingName, setRenamingName] = useState<string | null>(null);
    const addInputRef = useRef<HTMLInputElement>(null);

    async function onRenameFile(file: ArtifactFile) {
        const input = window.prompt("Rename file to:", file.name);
        if (input === null) return;
        const trimmed = input.trim();
        if (trimmed === "" || trimmed === file.name) return;

        setRenamingName(file.name);
        reportError(null);
        try {
            await renameArtifactFile(id, subPath, file.name, trimmed, token);
            reload();
        } catch (error) {
            reportError(
                error instanceof Error ? error.message : "Failed to rename file.",
            );
        } finally {
            setRenamingName(null);
        }
    }

    async function onDeleteFile(file: ArtifactFile) {
        if (
            !window.confirm(
                `Delete "${file.name}" permanently? This cannot be undone.`,
            )
        )
            return;

        setDeletingName(file.name);
        reportError(null);
        try {
            await deleteArtifactFile(id, subPath, file.name, token);
            reload();
        } catch (error) {
            reportError(
                error instanceof Error ? error.message : "Failed to delete file.",
            );
        } finally {
            setDeletingName(null);
        }
    }

    async function onDrop(event: React.DragEvent<HTMLElement>) {
        event.preventDefault();
        setDragActive(false);
        if (uploading) return;

        // Check permission before touching the dropped payload - a locked
        // artifact the current session can't modify never gets an upload.
        if (!canModify) {
            reportError(
                readOnly
                    ? "This is a view-only link — files can't be added here."
                    : "This artifact is locked — unlock it to add files.",
            );
            return;
        }

        // Capture the items synchronously; the drag event is neutralized once
        // we await.
        await uploadSelection(
            await filesFromDataTransfer(event.dataTransfer.items),
        );
    }

    async function uploadSelection(selection: Selection) {
        if (selection.files.length === 0) return;

        const problem = validateSelection(selection);
        if (problem !== null) {
            reportError(problem);
            return;
        }

        setUploading(true);
        reportError(null);
        try {
            await uploadIntoArtifact(id, subPath, selection.files, token);
            reload();
        } catch (error) {
            reportError(
                error instanceof Error ? error.message : "Upload failed.",
            );
        } finally {
            setUploading(false);
        }
    }

    return (
        <nav
            aria-label="Files in this artifact"
            className={`relative flex flex-col overflow-hidden border-edge transition-[max-height,width] duration-200 ease-out ${open ? "overflow-x-visible overflow-y-auto max-md:max-h-[25vh] max-md:border-b md:border-r" : "max-md:max-h-0 max-md:border-b md:w-9 md:border-r"}`}
            onDragOver={(event) => {
                event.preventDefault();
                if (!uploading) setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => void onDrop(event)}
        >
            {open && (
                <div className="flex items-center justify-between border-b border-edge px-2 py-2">
                    <button
                        className="text-[10px] font-medium uppercase tracking-[0.18em] text-body/60 flex items-center gap-1 transition-colors hover:text-brand focus-visible:text-brand focus-visible:outline-none"
                        onClick={() =>
                            onSortModeChange(
                                sortMode === "newest" ? "name" : "newest",
                            )
                        }
                        title={`Sort by ${sortMode === "newest" ? "newest" : "name (a-z)"}`}
                    >
                        <span>Files</span>
                        <ChevronIcon
                            type={sortMode === "newest" ? "down" : "up"}
                        />
                    </button>

                    <span className="text-[10px] font-medium lowercase tracking-normal text-body/60">
                        {files.length + directories.length} items
                    </span>
                </div>
            )}
            <ul
                className={`flex flex-col gap-1 p-2 transition-opacity duration-200 ease-out ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
            >
                {parent !== null && (
                    <li className={ROW}>
                        <span aria-hidden="true">
                            <FolderIcon className="size-4" />
                        </span>
                        <Link
                            className={NAME}
                            to={withToken(`${viewerBasePath}${parent}`, token)}
                        >
                            .. (parent directory)
                        </Link>
                    </li>
                )}

                {directories.map((dir) => (
                    <li key={dir} className={ROW}>
                        <ParentFolderIcon className="size-4" />
                        <Link
                            className={NAME}
                            to={withToken(
                                `${viewerBasePath}${subPath}${dir}`,
                                token,
                            )}
                        >
                            {dir}
                        </Link>
                        <FileActionsMenu
                            // Open/copy-link can't carry the owner token, so
                            // this uses the raw-file base: the read-only /s/
                            // link for a private artifact.
                            href={`${fileBasePath}${subPath}${dir}`}
                            label={dir}
                            canDelete={false}
                        />
                    </li>
                ))}

                {files.map((file) => {
                    const href = fileUrl(fileBasePath, subPath, file.name);
                    const isActive = file.name === activeName;
                    return (
                        <li
                            key={file.name}
                            className={`${ROW} ${isActive ? "bg-brand-soft" : ""} ${
                                file.previewable ? "cursor-pointer" : ""
                            }`}
                        >
                            {fileIcon(file.name)}
                            <a
                                className={cn(
                                    NAME,
                                    isActive ? "font-medium text-brand" : "",
                                )}
                                title={file.name}
                                href={href}
                                onClick={
                                    file.previewable
                                        ? (event) => {
                                              // Previewable files open in the pane; the href stays a
                                              // real URL so middle-click and copy-link still work.
                                              event.preventDefault();
                                              onPreview(file);
                                          }
                                        : undefined
                                }
                            >
                                {file.name}
                            </a>
                            <span className="shrink-0 text-xs text-body/70">
                                {formatBytes(file.size)}
                            </span>
                            <FileActionsMenu
                                href={href}
                                label={file.name}
                                downloadName={file.name}
                                canRename={canModify}
                                renaming={renamingName === file.name}
                                onRename={() => void onRenameFile(file)}
                                canDelete={canModify}
                                deleting={deletingName === file.name}
                                onDelete={() => void onDeleteFile(file)}
                            />
                        </li>
                    );
                })}
            </ul>
            {open && canModify && (
                <div className="sticky bottom-0 mt-auto border-t border-edge bg-surface p-2">
                    <input
                        ref={addInputRef}
                        type="file"
                        multiple
                        hidden
                        aria-label="Choose files to add to this folder"
                        onChange={(event) => {
                            const { files: picked } = event.target;
                            if (picked?.length) {
                                void uploadSelection({
                                    files: filesFromFileList(picked),
                                    isFolder: false,
                                });
                            }
                            event.target.value = "";
                        }}
                    />
                    <button
                        type="button"
                        disabled={uploading}
                        onClick={() => addInputRef.current?.click()}
                        className="group/add relative flex h-11 w-full cursor-pointer items-center justify-center gap-2 overflow-hidden border border-dashed border-edge-strong text-xs font-medium text-heading transition-[color,border-color,background-color] duration-200 hover:border-solid hover:border-brand-edge hover:bg-brand-soft hover:text-brand focus-visible:border-solid focus-visible:border-brand focus-visible:outline-none active:translate-y-px disabled:cursor-wait disabled:opacity-60"
                    >
                        {ADD_CORNERS.map((corner) => (
                            <span
                                key={corner}
                                aria-hidden="true"
                                className={`pointer-events-none absolute size-2 border-brand opacity-0 transition-[opacity,translate] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/add:translate-0 group-hover/add:opacity-100 group-focus-visible/add:translate-0 group-focus-visible/add:opacity-100 ${corner}`}
                            />
                        ))}
                        <span className="relative grid size-5 place-items-center overflow-hidden">
                            <UploadIcon className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/add:-translate-y-5" />
                            <UploadIcon className="absolute size-4 translate-y-5 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/add:translate-y-0" />
                        </span>
                        {uploading ? "Uploading…" : "Upload more files"}
                    </button>
                </div>
            )}
            {open && (dragActive || uploading) && (
                <div
                    aria-hidden={!uploading}
                    role={uploading ? "status" : undefined}
                    className="pointer-events-none absolute inset-0 z-10 grid place-items-center border-2 border-solid border-brand bg-brand-soft/95 p-4 text-center"
                >
                    <div className="flex flex-col items-center gap-2 text-brand">
                        <UploadIcon className="size-8" />
                        <span className="text-xs font-medium">
                            {uploading
                                ? "Uploading…"
                                : "Drop files or folders to add"}
                        </span>
                    </div>
                </div>
            )}
            {!open && (
                <div
                    aria-hidden="true"
                    className="hidden pointer-events-none absolute inset-0 md:grid place-items-center text-[10px] font-medium uppercase tracking-[0.18em] text-body/60"
                >
                    {/* letter-spacing: 24px;line-height: 22px;rotate: -90deg;left: -56px;position: relative;top: -16px; */}
                    <span className="md:-rotate-90 leading-6 -left-14 relative bottom-2 tracking-[24px]">
                        Files
                    </span>
                </div>
            )}
        </nav>
    );
}
