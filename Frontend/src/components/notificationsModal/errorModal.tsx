import type { ReactNode } from "react";

export function ModalError(props: {
    title?: string;
    message: ReactNode;
    onClose: () => void;
    zIndex?: number;
    primaryLabel?: string;
}) {
    const {
        title = "Error",
        message,
        onClose,
        primaryLabel = "OK",
        zIndex
    } = props;

    return (
        <div
            className="rsm-modal-backdrop"
            style={zIndex !== undefined ? { zIndex } : undefined}
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            role="dialog"
            aria-modal="true"
        >
            <div className="rsm-modal">
                <div className="rsm-modal-header">
                    <h3>{title}</h3>
                    <button className="btn btn-del" onClick={onClose} type="button">
                        ✕
                    </button>
                </div>

                <div className="rsm-error-body">{message}</div>

                <div className="rsm-modal-footer">
                    <button className="btn btn-primary" onClick={onClose} type="button">
                        {primaryLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

