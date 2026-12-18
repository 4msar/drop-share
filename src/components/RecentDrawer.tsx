import { useState } from "react";
import { RecentList } from "./RecentList";
import { ChevronIcon } from "./Icons";
import { cn } from "../lib/utils";
import {
    useRecentItems,
    useRecentItemsActions,
} from "../contexts/useRecentItems";

/** A chevron pinned to the right edge that slides out recently viewed artifacts. */
export function RecentDrawer() {
    const [open, setOpen] = useState(false);
    const items = useRecentItems();
    const { clearItems, removeItem } = useRecentItemsActions();

    const handleClearRecentItems = () => {
        clearItems();
        setOpen(false);
    };

    if (items.length === 0) return null;

    return (
        <>
            <div
                aria-label="Close recent artifacts"
                onClick={() => setOpen(false)}
                className={cn(
                    "fixed inset-0 z-10 cursor-default bg-black/25 transition-opacity duration-300 ease-out",
                    open
                        ? "z-10 opacity-100 pointer-events-auto"
                        : "z-[-1] opacity-0 pointer-events-none",
                )}
            />
            <button
                type="button"
                aria-label="Recent artifacts"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                className={cn(
                    "fixed top-1/2 z-30 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-2 border border-r-0 border-edge-strong bg-surface px-1.5 py-3 text-body right-0 transition-[transform,color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:text-brand",
                    open && "-translate-x-80",
                )}
            >
                <ChevronIcon type={open ? "left" : "right"} />
                <span
                    aria-hidden="true"
                    className="font-mono text-[10px] uppercase tracking-[0.14em] [writing-mode:vertical-rl]"
                >
                    Recent
                </span>
            </button>
            <aside
                className={`fixed top-0 right-0 z-20 flex h-full w-80 flex-col will-change-transform border-l border-edge-strong bg-surface shadow-[-24px_0_48px_-24px_rgb(0_0_0/0.25)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    open ? "translate-x-0" : "translate-x-full"
                }`}
            >
                <div className="flex h-16 shrink-0 items-center justify-between border-b border-edge px-5">
                    <h2 className="font-mono text-xs uppercase tracking-[0.14em] text-heading">
                        Recent
                    </h2>
                    <button
                        type="button"
                        aria-label="Clear recent artifacts"
                        onClick={handleClearRecentItems}
                        className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.1em] hover:text-brand"
                    >
                        clear all
                    </button>
                </div>
                <RecentList
                    items={items}
                    onRemove={removeItem}
                    className="overflow-y-auto p-2 scrollbar-none"
                />
            </aside>
        </>
    );
}
