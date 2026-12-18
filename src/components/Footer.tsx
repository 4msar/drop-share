import { useThemeActions } from "../contexts/useTheme";
import { GithubIcon, HeartIcon, ThemeIcon } from "./Icons";

const LINK =
    "inline-flex items-center gap-1.5 text-body no-underline transition-colors hover:text-heading";

export const Footer = () => {
    const { toggleTheme } = useThemeActions();

    return (
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-edge bg-surface px-6 py-5 font-mono text-[11px] uppercase tracking-[0.1em] text-body sm:px-8">
            <p>Drop Share · v{__APP_VERSION__}</p>
            <div className="flex items-center gap-5">
                <a
                    className={LINK}
                    href="https://support.msar.dev"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <HeartIcon className="size-3.5" />
                    Support
                </a>
                <a
                    className={LINK}
                    href="https://github.com/4msar/drop-share"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    <GithubIcon className="size-3.5" />
                    Source
                </a>
                <button
                    type="button"
                    className={`${LINK} cursor-pointer uppercase`}
                    onClick={toggleTheme}
                >
                    <ThemeIcon className="size-3.5" />
                    Theme
                </button>
            </div>
        </footer>
    );
};
