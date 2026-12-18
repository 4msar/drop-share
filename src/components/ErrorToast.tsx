import { useEffect } from "react";

export const ErrorToast = ({
    message,
    timeout = 5000,
    onClose,
}: {
    message: string;
    timeout?: number;
    onClose?: () => void;
}) => {
    useEffect(() => {
        const timer = setTimeout(() => {
            onClose?.();
        }, timeout);

        return () => clearTimeout(timer);
    }, [timeout, onClose]);

    return (
        <div
            role="alert"
            className="fixed bottom-4 right-4 z-50 border border-red-700 bg-red-600 text-white px-4 py-2.5 text-sm shadow-[0_12px_24px_-8px_rgb(0_0_0/0.3)]"
        >
            <p>{message}</p>
        </div>
    );
};
