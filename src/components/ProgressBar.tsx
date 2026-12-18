interface ProgressBarProps {
    /** Completion as a 0..1 fraction. */
    value: number;
}

export function ProgressBar({ value }: ProgressBarProps) {
    const percent = Math.round(value * 100);
    return (
        <div role="status" aria-label={`Uploading, ${percent}% complete`}>
            <div className="mb-3 h-1.5 overflow-hidden bg-edge">
                <div
                    className="h-full origin-left bg-brand transition-transform duration-150 ease-out will-change-transform"
                    style={{ transform: `scaleX(${value})` }}
                />
            </div>
            <p className="font-mono text-[13px] text-heading tabular-nums">
                Uploading… {percent}%
            </p>
        </div>
    );
}

/** A bar that fills or drains over `timeout` ms, run entirely by the compositor. */
export function ProgressBarWithTimeout({
    timeout,
    direction,
}: {
    timeout: number;
    direction: "forward" | "backward";
}) {
    const [from, to] = direction === "forward" ? [0, 1] : [1, 0];
    return (
        <div className="h-1.5 overflow-hidden bg-edge">
            <div
                className="h-full origin-left bg-brand-edge will-change-transform"
                style={
                    timeout <= 0
                        ? { transform: `scaleX(${to})` }
                        : ({
                              "--bar-from": from,
                              "--bar-to": to,
                              animation: `bar-run ${timeout}ms linear forwards`,
                          } as React.CSSProperties)
                }
            />
        </div>
    );
}
