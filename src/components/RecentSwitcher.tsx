import { useState } from "react";
import { RecentList } from "./RecentList";
import { ChevronIcon } from "./Icons";
import { useArtifactState } from "../contexts/useArtifact";
import { useRecentItems } from "../contexts/useRecentItems";

interface RecentSwitcherProps {
    title: string;
}

/** A dropdown next to the viewer title for jumping between recently viewed artifacts. */
export function RecentSwitcher({ title }: RecentSwitcherProps) {
    const { id: currentId } = useArtifactState();
    const items = useRecentItems();
    const [open, setOpen] = useState(false);

    if (items.length <= 1) {
        return (
            <div className="relative">
                <span className="flex h-8 max-w-[calc(100vw-8rem)] items-center truncate px-2 text-sm text-heading">
                    {title}
                </span>
            </div>
        );
    }

    return (
        <>
            <div className="relative">
                <button
                    type="button"
                    aria-label="Switch artifact"
                    title="Switch artifact"
                    aria-expanded={open}
                    onClick={() => {
                        setOpen((value) => !value);
                    }}
                    className="flex h-8 max-w-[calc(100vw-8rem)] cursor-pointer items-center gap-1 px-2 text-sm text-heading transition-colors hover:bg-brand-soft hover:text-brand"
                >
                    <span className="truncate">{title}</span>
                    <ChevronIcon
                        type="down"
                        className="size-4 shrink-0 text-body"
                    />
                </button>
                {open && (
                    <div className="absolute left-0 top-full z-10 mt-2 max-w-[calc(100vw-8rem)] min-w-full sm:max-w-sm border border-edge-strong bg-surface shadow-float max-h-[75vh] overflow-y-auto scrollbar-none">
                        <RecentList
                            items={items}
                            currentId={currentId}
                            onSelect={() => setOpen(false)}
                        />
                    </div>
                )}
            </div>
            {open && (
                <div
                    className="fixed inset-0 z-0"
                    onClick={() => setOpen(false)}
                />
            )}
        </>
    );
}
