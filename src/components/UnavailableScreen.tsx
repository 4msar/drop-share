import type { ReactNode } from "react";
import { useNavigate } from "react-router";
import { Button } from "./Button";
import { ArchiveIcon } from "./Icons";

interface UnavailableScreenProps {
    title: string;
    message: string;
    /** Extra actions shown under "Go home". */
    children?: ReactNode;
}

/** Full-page "nothing here" state, shared by the viewer's load error and the catch-all route. */
export function UnavailableScreen({
    title,
    message,
    children,
}: UnavailableScreenProps) {
    const navigate = useNavigate();
    return (
        <main className="grid min-h-dvh place-items-center bg-grid p-8">
            <section
                role="alert"
                className="crop-marks flex w-full max-w-md flex-col gap-y-4 border border-edge-strong bg-surface p-8 text-center"
            >
                <div className="mx-auto grid size-12 place-items-center border border-edge-strong bg-panel text-brand">
                    <ArchiveIcon className="size-5" />
                </div>

                <h1 className="text-2xl font-medium tracking-tight text-heading">{title}</h1>
                <p className="text-pretty text-body">{message}</p>
                <Button
                    variant="primary"
                    size="sm"
                    className="mt-2 h-10"
                    onClick={() => void navigate("/")}
                >
                    Go home
                </Button>
                {children}
            </section>
        </main>
    );
}
