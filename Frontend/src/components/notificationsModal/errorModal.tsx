import type { ReactNode } from "react";

import "./notificationsModal.css";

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
        primaryLabel = "OK"
    } = props;

    return (
        <div
            className="rsm-modal-backdrop"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            role="dialog"
            aria-modal="true"
        >
            <div className="rsm-modal">
                <div className="rsm-modal-header">
                    <h3>{title}</h3>
                    <button className="btn btn-secondary" onClick={onClose} type="button">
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

